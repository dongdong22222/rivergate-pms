import {
  roles,
  branches,
  type RoleId,
  type BranchKey,
  type Manager,
  type ControlStatus,
  buildPlan,
  type Task,
} from "./model";
import type { Board } from "../model";
import { businessNames } from "../businessMetrics";
import { combine52, validateFeed52 } from "../control/revenue52";
import { propertyKeys } from "../rates/multi/model";
import { comparePlans, type Recent } from "./decisions";
import { inspect73 } from "../noburi/dispatch73";
export type Settings = {
  pause_rem?:boolean; pause_refined?:boolean;
  assign_rem?: boolean;
  assign_refined?: boolean;
  upgrade_rem?: boolean;
  version: number;
  enabled: boolean;
  hold: boolean;
  alerts: boolean;
  ai: number;
  roles: RoleId[];
  targets: Partial<Record<BranchKey, number>>;
};
export function valid(s: Settings) {
  return (
    !!s &&
    [s.assign_rem, s.assign_refined, s.upgrade_rem].every(
      (v) => v === undefined || typeof v === "boolean",
    ) &&
    Number.isSafeInteger(s.version) &&
    s.version > 0 &&
    [s.enabled, s.hold, s.alerts].every((x) => typeof x === "boolean") &&
    Number.isInteger(s.ai) &&
    s.ai >= 0 &&
    s.ai <= 3 &&
    Array.isArray(s.roles) &&
    s.roles.length === new Set(s.roles).size &&
    s.roles.every((k) => roles.some((r) => r.id === k)) &&
    (!s.enabled || s.roles.length > 0) &&
    !!s.targets &&
    typeof s.targets === "object" &&
    !Array.isArray(s.targets) &&
    Object.entries(s.targets).every(
      ([k, v]) =>
        ["rem", "refined"].includes(k) &&
        Number.isSafeInteger(v) &&
        v > 0 &&
        v <= 1e12,
    )
  );
}
export type Feed = { branch: string; payload: unknown };
export type History = Record<"rem" | "refined", Recent[]>;
export type Result = {
  day: string;
  rev: string;
  warnings: string[];
  tasks: Task[];
  stats: Record<string, string>;
  blocks: string[];
  advice: string;
  checked: RoleId[];
};
export function analyze(
  board: Board,
  rev: string,
  day: string,
  now: number,
  cfg: Settings,
  server: ControlStatus,
  feeds: Feed[],
  history: History,
  quotes: number,
  warnings: string[],
): Result {
  const mgr: Manager = {
    at: new Date(now).toISOString(),
    today: day,
    branches: [],
  };
  const blocks = new Set<string>(),
    more: Task[] = [];
  function add(
    branch: BranchKey,
    agent: RoleId,
    code: string,
    level: Task["level"],
    title: string,
    detail: string,
    action = "Giá OTA",
  ) {
    if (cfg.roles.includes(agent))
      more.push({
        id: branch + ":" + agent + ":" + code,
        branch,
        agent,
        level,
        title,
        detail,
        action,
      });
  }
  for (const k of propertyKeys) {
    if (k === "phanthiet" || k === "vinhome") continue;
    const f = validateFeed52(feeds.find((x) => x.branch === k)?.payload, now);
    if (
      !f ||
      f.kind !== "calendar" ||
      f.branch !== k ||
      f.today !== day ||
      now - f.at > 1500000
    ) {
      if (k !== "rem") {
        blocks.add(k);
        warnings.push(businessNames[k] + " thiếu lịch PMS mới");
      }
      continue;
    }
    const rows = combine52(k, day, f, null, now)
      .cells.filter((x) => x.date === day)
      .map((c) => {
        const ready = !!c.pms && c.write && c.closed === false && !!c.available;
        if (c.pms && c.pms.booked > c.pms.total) {
          blocks.add(k);
          add(
            k,
            "operations",
            c.roomId,
            "urgent",
            "Vượt sức chứa · " + c.room,
            "Đối chiếu PMS và tồn kênh trước khi xử lý.",
            "Trung tâm điều hành",
          );
        }
        if (c.pms?.free && !ready)
          add(
            k,
            "ota",
            c.roomId,
            "review",
            "Kiểm tra kênh · " + c.room,
            "Còn chỗ trên PMS nhưng kênh đóng, thiếu tồn hoặc chưa được phép ghi.",
          );
        return {
          room: c.room,
          unit: c.unit,
          free: c.pms?.free ?? null,
          price: c.price,
          stage: 0,
          action: "",
          note: "",
        };
      });
    if (!rows.length || rows.every((x) => x.free === null)) {
      blocks.add(k);
      warnings.push(businessNames[k] + " thiếu số liệu tồn");
    }
    mgr.branches.push({
      branch: k,
      name: businessNames[k],
      status: "",
      verified: null,
      rows,
    });
  }
  const plan = buildPlan(
    board,
    day,
    now,
    server,
    mgr,
    false,
    cfg.roles,
    cfg.targets,
  );
  const issues = inspect73(board, day);
  if (issues.size)
    warnings.push(
      "Đối chiếu " +
        issues.size +
        " đơn trước khi xếp · " +
        [...issues]
          .slice(0, 12)
          .map(([id, msg]) => id + " " + msg)
          .join(", "),
    );
  for (const s of plan.summaries) {
    const k = s.branch;
    if (s.overlap) blocks.add(k);
    const beat = server.heartbeats?.find((x) => x.source === k);
    if (
      beat?.expected &&
      (beat.offline ||
        !beat.health ||
        !Number.isFinite(Date.parse(beat.seen_at)) ||
        now - Date.parse(beat.seen_at) > 900000)
    ) {
      blocks.add(k);
      warnings.push(s.name + " mất tín hiệu");
    }
    if (k !== "rem" && k !== "refined") continue;
    const list = comparePlans(k, history[k], day, now);
    if (server.policies?.[k]?.enabled && !list.length) {
      blocks.add(k);
      warnings.push(s.name + " chưa có kế hoạch mới");
      add(
        k,
        "ota",
        "plan",
        "review",
        "Kiểm tra lịch Autopilot",
        "Chưa thấy kế hoạch đúng ngày trong 60 phút.",
      );
    }
    for (const d of list) {
      if (
        (d.floor && d.price && d.price < d.floor) ||
        d.action === "Kiểm tra vượt sức chứa"
      ) {
        add(
          k,
          "revenue",
          "floor" + d.room,
          "urgent",
          d.room + " · " + d.action,
          "Giữ giá hạng này ngày " +
            day +
            ". Các ngày và hạng khác kiểm tra riêng.",
        );
      } else if (d.free && d.change !== null && d.change < 0)
        add(
          k,
          "sales",
          "lost" + d.room,
          "review",
          "Kiểm tra chỗ vừa trống · " + d.room,
          "Giảm " +
            Math.abs(d.change) +
            " căn đã xếp/chờ. Đối chiếu hủy hoặc chuyển căn trước khi bán lại.",
        );
      else if (d.free && !d.floor)
        add(
          k,
          "revenue",
          "missing" + d.room,
          "review",
          "Thiếu giá sàn · " + d.room,
          "Chưa cho phép tự gửi hạng này.",
        );
    }
    if (!quotes)
      add(
        k,
        "market",
        "source",
        "review",
        "Chưa có báo giá thị trường hôm nay",
        "Kiểm tra nguồn thị trường dùng chung. Không suy ra giá đối thủ.",
      );
  }
  const rank = { urgent: 0, review: 1, info: 2 };
  const tasks = [
    ...more,
    ...plan.tasks.filter(
      (t) =>
        t.agent !== "market" &&
        !(t.agent === "ota" && ["vinhome", "phanthiet"].includes(t.branch)),
    ),
  ].sort((a, b) => rank[a.level] - rank[b.level]);
  const stats: Record<string, string> = {};
  for (const r of roles)
    if (cfg.roles.includes(r.id))
      stats[r.id] =
        r.id === "director"
          ? tasks.length +
            " việc · " +
            tasks.filter((t) => t.level === "urgent").length +
            " khẩn"
          : r.id === "market"
            ? quotes + " báo giá trong bộ nhớ hôm nay"
            : tasks.filter((t) => t.agent === r.id).length + " việc";
  return {
    day,
    rev,
    warnings,
    stats,
    tasks,
    checked: cfg.roles,
    blocks: [...blocks],
    advice: "",
  };
}
