"use client";
import { gate76 } from "./gate76";
import Trace75, { type Health75 } from "./Trace75";
import { Panel75, type Audit75 } from "./Panel75";
import { action74 } from "../miso/Miso";
import { useEffect, useState, useRef } from "react";
import { agents } from "../agents/service";
import { notify } from "./notify";
import { expectedNet } from "./commission";
import { db } from "../../Access";
import { BRANCH_NAMES, type Branch } from "../branches";
import {
  HORIZON,
  PRICING_ENGINE,
  defaults,
  validatePolicy,
  largeRoom,
  priceDraftEligible,
  unknownStockLabel,
  type Policy,
  type Run,
  type Proposal,
  type References,
} from "./autopilotModel";
import { PRICE_ROOMS, dateAdd, fromEntry } from "./priceModel";
type State = {
  policy: Policy;
  runs: Run[];
  cronConfigured: boolean;
  scheduleReady?: boolean;
  duplicate?: boolean;
};
const money = (v: number | null) =>
  v === null ? "—" : v.toLocaleString("vi-VN") + " ₫";
const fmt = (s: string) =>
  new Date(s).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    dateStyle: "short",
    timeStyle: "short",
  });
const label = (r: string) => (r === "Studio sofa" ? "Studio Sofa Bed" : r);
async function action(
  branch: Branch,
  op: string,
  policy?: Policy,
  signal?: AbortSignal,
  references?: References,
): Promise<State> {
  const token = (await db().auth.getSession()).data.session?.access_token;
  if (!token) throw Error("Phiên đăng nhập hết hạn.");
  const r = await fetch("/api/price-autopilot", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({ op, branch, policy, references }),
    signal: signal ?? AbortSignal.timeout(65000),
  });
  const x = await r.json();
  if (!r.ok) throw Error(x.error || "Không lấy được Autopilot.");
  if (!validatePolicy(x.policy) || !Array.isArray(x.runs))
    throw Error("Kết quả chưa hợp lệ.");
  return x;
}
type Live75b = {
  owner76?: string;
  stock76?: unknown[];
  close76?: string[];
  audit76?: unknown[];
  ok: boolean;
  allowed: string[];
  checkedAt: number;
  reasons: Record<string, number>;
  rows: {
    room: string;
    date: string;
    rate: number;
    capacity: number;
    booked: number;
    ota75: number;
    floor75b: number;
  }[];
};
const counts75b = (x?: Record<string, number>) =>
  Object.entries(x || {})
    .map(([why, n]) => why + " (" + n + ")")
    .join(" · ");
const clock75b = (n: number) =>
  new Date(n).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
const ext = "lmcllpbmnlgkhlanggpjcdkibiklcikm";
function sendAuto(
  actor: string,
  body: object,
  branch: Branch,
): Promise<
  Health75 &
    Audit75 & {
      note?: string;
      accepted?: boolean;
      verified?: boolean;
      unchanged?: boolean;
      count?: number;
      at?: number;
      cached?: boolean;
      remaining?: number;
      skipped?: number;
      reasons?: Record<string, number>;
      samples?: { room: string; date: string; old: number; rate: number }[];
      up?: number;
      down?: number;
    }
> {
  return new Promise((resolve, reject) => {
    if (window.location.origin !== "https://rivergate-pms.vercel.app") {
      reject(Error("Mở REM chính thức để tự gửi."));
      return;
    }
    const rt = (globalThis as any).chrome?.runtime;
    if (!rt?.sendMessage) {
      reject(Error("Cần tiện ích REM Giá OTA V2.1."));
      return;
    }
    const timer = setTimeout(
      () => reject(Error("Chưa rõ kết quả tự gửi. Kiểm tra Noburi.")),
      85000,
    );
    try {
      rt.sendMessage(
        branch === "rem" ? "agmpbhbckennmlibeganfdfoccdpaini" : ext,
        {
          v: branch === "rem" ? 41 : 32,
          cmd: branch === "rem" ? "remAutoRates" : "autoRates",
          actor,
          branch,
          ...body,
        },
        (r: any) => {
          clearTimeout(timer);
          if (rt.lastError || !r)
            reject(Error("Chưa kết nối tiện ích giá đúng chi nhánh."));
          else resolve(r);
        },
      );
    } catch {
      clearTimeout(timer);
      reject(Error("Chưa kết nối tiện ích."));
    }
  });
}
export default function Autopilot({
  branch,
  today,
  actor,
  onApply,
  draftRefs,
}: {
  branch: Branch;
  today: string;
  actor: string;
  onApply: (rows: Proposal[]) => void;
  draftRefs: References;
}) {
  const [live75, Y75] = useState<{
    id: string;
    server: string;
    remote: string;
  }>();
  const [summary76, set76] = useState("");
  const [refresh75, R75] = useState(0);
  const lastPoll75 = useRef({ id: "", at: 0 });
  const [receipt75, setReceipt75] = useState("");
  const [autoStatus, setAutoStatus] = useState("");
  const [data, setData] = useState<State | null>(null),
    [policy, setPolicy] = useState<Policy>(defaults),
    [busy, setBusy] = useState("load"),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [expanded, setExpanded] = useState(false),
    [span, setSpan] = useState(10),
    [offset, setOffset] = useState(0),
    [filter, setFilter] = useState<"all" | "large" | "small">("all");
  useEffect(() => {
    const ac = new AbortController();
    action(branch, "status", undefined, ac.signal)
      .then((v) => {
        if (!ac.signal.aborted) {
          setData(v);
          setPolicy(validatePolicy(v.policy)!);
        }
      })
      .catch((e) => {
        if (!ac.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!ac.signal.aborted) setBusy("");
      });
    return () => ac.abort();
  }, [branch]);
  async function submit(op: "status" | "save" | "run") {
    if (busy) return;
    setBusy(op);
    setError("");
    setNotice("");
    try {
      const v = await action(
        branch,
        op,
        op === "save" ? policy : undefined,
        undefined,
        op === "run" ? draftRefs : undefined,
      );
      setData(v);
      setPolicy(validatePolicy(v.policy)!);
      if (op === "save")
        setNotice("Đã lưu cấu hình riêng của " + BRANCH_NAMES[branch] + ".");
      if (op === "run") {
        const latest = v.runs.find((r) => r.status === "done");
        const n = latest?.proposals.filter((r) => r.price !== null).length ?? 0;
        setNotice(
          v.duplicate
            ? "Đã có lần chạy thủ công trong 5 phút này. Hiển thị kết quả gần nhất."
            : n
              ? "Đã tạo " + n + " giá đề xuất. Chưa gửi OTA."
              : "Đã phân tích nhưng chưa đủ dữ liệu giá hoặc đã đủ sức chứa; không gửi OTA.",
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chưa hoàn thành.");
    } finally {
      setBusy("");
    }
  }
  const last = data?.runs[0],
    run = data?.runs.find((x) => x.status === "done");
  const rows =
    run?.proposals.filter(
      (p) => p.date >= today && p.date < dateAdd(today, HORIZON),
    ) || [];
  const valid = rows.filter((x) => x.price !== null);
  const visibleRooms = PRICE_ROOMS.filter(
    (r) =>
      filter === "all" || (filter === "large" ? largeRoom(r) : !largeRoom(r)),
  );
  const visibleRows = rows.filter((x) => visibleRooms.includes(x.room));
  const safe = visibleRows.filter(
    (x) => x.price !== null && priceDraftEligible(x.room, x.demand),
  );
  const host = valid.filter(
    (x) => x.demand.capacity === 0 && largeRoom(x.room),
  ).length;
  const priceOnly = safe.filter((x) => x.demand.capacity === 0).length;
  const days = Array.from(
    { length: Math.min(span, HORIZON - offset) },
    (_, i) => dateAdd(today, offset + i),
  );
  const rangeFmt = (d: string) => d.slice(8) + "/" + d.slice(5, 7);
  const lastCron = data?.runs.find(
    (r) => r.trigger === "cron" && r.status === "done",
  );
  const partial = !!run && rows.length < PRICE_ROOMS.length * HORIZON;
  const dirty =
    !!data &&
    JSON.stringify(policy) !== JSON.stringify(validatePolicy(data.policy));
  // The server schedules all pricing work independently. Refresh this display only while visible.
  useEffect(() => {
    if (busy || dirty || !data?.policy.enabled) return;
    let ac: AbortController | null = null;
    const timer = setInterval(() => {
      if (
        ac ||
        (!data?.policy.autoSend && document.visibilityState !== "visible")
      )
        return;
      ac = new AbortController();
      const signal = ac.signal;
      action(branch, "status", undefined, signal)
        .then((v) => {
          if (!signal.aborted) {
            setData(v);
            setPolicy(validatePolicy(v.policy)!);
          }
        })
        .catch(() => {})
        .finally(() => {
          ac = null;
        });
    }, 60000);
    return () => {
      clearInterval(timer);
      ac?.abort();
    };
  }, [branch, busy, dirty, data?.policy.enabled, data?.policy.autoSend]);
  // Monitor the Refined authenticated page, not proof of an OTA connection.
  useEffect(() => {
    if (!data) return;
    const enabled = !!data.policy.enabled && !!data.policy.autoSend;
    const beat = () => {
      void notify(branch, enabled, true);
    };
    beat();
    const timer = setInterval(beat, 60000);
    return () => clearInterval(timer);
  }, [branch, data?.policy.enabled, data?.policy.autoSend]);
  useEffect(() => {
    if (branch !== "rem") return;
    const key = "rem75b:" + actor;
    try {
      setReceipt75(localStorage.getItem(key) || "");
    } catch {}
    let stopped = false,
      pending = false;
    function signal(error: boolean, urgent = false) {
      try {
        const id = key + ":issue",
          now = Date.now();
        if (!error) {
          localStorage.removeItem(id);
          return;
        }
        const start = Number(localStorage.getItem(id)) || now;
        if (start === now) localStorage.setItem(id, String(now));
        if (urgent || now - start >= 600000)
          void notify("rem", true, true, [
            {
              id:
                "rem75b:" +
                (urgent ? "check" : "delay") +
                ":" +
                Math.floor(now / 3600000),
              kind: "error",
            },
          ]);
      } catch {}
    }
    if (!data?.policy.autoSend || !data.policy.enabled) {
      setAutoStatus("Đang tắt");
      signal(false);
      return;
    }
    if (busy || dirty) {
      setAutoStatus("Chờ hoàn tất thao tác hoặc lưu cấu hình.");
      return;
    }
    const saved = validatePolicy(data.policy);
    if (
      !saved ||
      !run?.finished_at ||
      run.policy?._ap31?.engine !== PRICING_ENGINE ||
      JSON.stringify(saved) !== JSON.stringify(validatePolicy(run.policy))
    ) {
      setAutoStatus("Chờ kế hoạch mới theo cấu hình đã lưu.");
      signal(true);
      return;
    }
    const id = run.id,
      finished = Date.parse(run.finished_at);
    const tick = async () => {
      if (stopped || pending) return;
      pending = true;
      try {
        await navigator.locks.request(
          "rem72-price-rem",
          { ifAvailable: true },
          async (lock) => {
            if (stopped) return;
            if (!lock) {
              setAutoStatus(
                "Một tab REM khác đang kiểm tra. Giữ một tab cho mỗi chi nhánh.",
              );
              return;
            }
            if (
              lastPoll75.current.id === id &&
              Date.now() - lastPoll75.current.at < 45000
            )
              return;
            lastPoll75.current = { id, at: Date.now() };
            const v = await gate76<Live75b>(actor, id, true);
            if (stopped) {
              lastPoll75.current.at = 0;
              return;
            }
            if (
              !v.ok ||
              !Array.isArray(v.rows) ||
              !Number.isSafeInteger(v.checkedAt)
            )
              throw Error("Cần cập nhật máy chủ V7.5C.");
            Y75({ id, server: v.rows.length + " ô qua máy chủ", remote: "" });
            const info =
              " · PMS " +
              clock75b(v.checkedAt) +
              " · " +
              v.rows.length +
              "/120 ô qua kiểm tra máy chủ. " +
              counts75b(v.reasons);
            const summary = [
              v.owner76,
              v.close76?.length
                ? "Đề nghị đóng bán · " + v.close76.join(", ")
                : "",
            ]
              .filter(Boolean)
              .join(" · ");
            const stock = async () => {
              if (stopped || !v.stock76?.length) return;
              try {
                const health = await sendAuto(
                  actor,
                  { cmd: "status75c" },
                  "rem",
                );
                if (stopped) return;
                if (health.ver !== "1.9.5") {
                  set76(
                    summary + " · Cần tiện ích 1.9.5 để kiểm tra tồn riêng",
                  );
                  return;
                }
                if (!health.stockEnabled) {
                  set76(
                    [
                      summary,
                      health.stockNote ||
                        "Giảm tồn tắt, cần xác minh mẫu Noburi",
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  );
                  return;
                }
                if (health.uncertain || !health.enabled || !health.write)
                  return;
                const fresh = await gate76<Live75b>(actor, id);
                if (stopped || !fresh.ok || !fresh.stock76?.length) return;
                const out = await sendAuto(
                  actor,
                  {
                    cmd: "remStock76",
                    runId: id,
                    finished,
                    checkedAt: fresh.checkedAt,
                    rows: fresh.stock76,
                  },
                  "rem",
                );
                if (!stopped)
                  set76(
                    [summary, out.note || "Đã kiểm tra tồn"]
                      .filter(Boolean)
                      .join(" · "),
                  );
              } catch {
                if (!stopped)
                  set76(summary + " · Chưa xác minh lượt kiểm tra tồn");
              }
            };
            set76(summary);
            if (!v.rows.length) {
              await stock();
              setAutoStatus("Không có ô đủ điều kiện" + info);
              signal(
                Object.keys(v.reasons).some(
                  (x) => x !== "Đủ hoặc vượt sức chứa",
                ),
              );
              return;
            }
            const floors = Object.fromEntries(
              Object.entries(saved.floors).map(([k, n]) => [
                k,
                Math.ceil(Number(n) / 0.6),
              ]),
            );
            action74("Đang kiểm tra giá REM");
            const x = await sendAuto(
              actor,
              {
                protocol75c: true,
                protocol76: true,
                runId: id,
                finished,
                checkedAt: v.checkedAt,
                rows: v.rows,
                down: saved.down,
                up: saved.up,
                floors,
              },
              "rem",
            );
            Y75({
              id,
              server: v.rows.length + " ô qua máy chủ",
              remote: x.note
                ? ""
                : (x.count || 0) +
                  (x.remaining || 0) +
                  " ô có thay đổi đủ điều kiện",
            });
            R75((v) => v + 1);
            const ok = !!(x.verified && x.count && !x.cached);
            if (ok) {
              const msg =
                clock75b(x.at || Date.now()) +
                " · Noburi đã khớp " +
                x.count +
                " ô · tăng " +
                x.up +
                " · giảm " +
                x.down +
                ". Chờ OTA xử lý.";
              try {
                localStorage.setItem(key, msg);
              } catch {}
              setReceipt75(msg);
              void notify("rem", true, true, [
                {
                  id: id + ":" + x.at,
                  kind: "price",
                  count: x.count,
                  up: x.up,
                  down: x.down,
                  samples: x.samples,
                },
              ]);
            }
            const urgent = x.note === "check" || x.note === "uncertain";
            const why = counts75b(x.reasons);
            signal(
              !!x.note ||
                (!ok &&
                  Object.keys(x.reasons || {}).some(
                    (k) =>
                      !["Đã khớp", "Chênh dưới 1%", "Vượt biên độ"].includes(k),
                  )),
              urgent,
            );
            if (stopped && !ok) return;
            const notes: Record<string, string> = {
              consent: "Chưa cho phép đọc trong tiện ích.",
              actor: "Kiểm tra tài khoản Admin trong tiện ích.",
              locked: "Kiểm tra quyền ghi và hạn kế hoạch.",
              format: "Kiểm tra phiên bản tiện ích và dữ liệu giá.",
              mapping: "Chưa khớp liên kết Noburi.",
              rate: "Noburi giới hạn lượt gọi. Sẽ thử lại.",
              check: "Đã dừng. Kiểm tra kết quả trên Noburi.",
              uncertain: "Chưa rõ kết quả. Đã dừng gửi.",
              autoApprove: "Cần cấp quyền REM trong tiện ích.",
              busy: "Tiện ích bận, tự thử lại.",
              login: "Cần đăng nhập lại Noburi.",
              changed: "Dữ liệu vừa đổi, sẽ kiểm tra lại.",
              network: "Chưa kết nối Noburi.",
            };
            const status = x.note
              ? notes[x.note] || x.note
              : ok
                ? "Đã xác minh " + x.count + " ô"
                : "Lượt này chưa gửi";
            action74(status);
            setAutoStatus(
              status +
                " · Bỏ qua tại tiện ích " +
                (x.skipped ?? 0) +
                " · Chờ lượt sau " +
                (x.remaining ?? 0) +
                ". " +
                why +
                info,
            );
            if (!x.note && !stopped) await stock();
          },
        );
      } catch (err) {
        if (!stopped) {
          Y75(undefined);
          signal(!(err instanceof Error && err.message.includes("tạm dừng")));
          setAutoStatus(
            err instanceof Error ? err.message : "Chưa kết nối REM.",
          );
        }
      } finally {
        pending = false;
      }
    };
    const first = setTimeout(tick, 1500);
    const timer = setInterval(tick, 65000);
    return () => {
      stopped = true;
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [branch, actor, busy, dirty, data?.policy, run]);
  const isRefined = branch === "refined";
  // Only publish current, compatible and fresh plans while the authenticated Refined pricing view is open.
  useEffect(() => {
    if (
      !isRefined ||
      busy ||
      dirty ||
      !data?.policy.enabled ||
      !data.policy.autoSend ||
      !run?.finished_at ||
      run.policy?._ap31?.engine !== PRICING_ENGINE
    )
      return;
    const saved = validatePolicy(data.policy),
      used = validatePolicy(run.policy);
    if (!saved || JSON.stringify(saved) !== JSON.stringify(used)) {
      setAutoStatus("Chờ kế hoạch theo cấu hình mới.");
      return;
    }
    const plan = run.proposals.flatMap((p) => {
      const floor = saved.floors[p.room],
        item = p.price !== null && fromEntry("refined", "expedia", p.price);
      return floor &&
        item &&
        p.price !== null &&
        p.price >= floor &&
        p.basis !== "AI tìm giá công khai" &&
        p.date >= today &&
        p.date < dateAdd(today, HORIZON) &&
        priceDraftEligible(p.room, p.demand) &&
        p.demand.capacity > 0 &&
        p.demand.assigned + p.demand.pending < p.demand.capacity
        ? [
            {
              room: p.room,
              date: p.date,
              public73: p.price,
              rate: item.base,
              capacity: p.demand.capacity,
              ota75: p.demand.ota75,
              issue75: p.demand.issue75,
              booked: p.demand.assigned + p.demand.pending,
            },
          ]
        : [];
    });
    if (!plan.length) {
      setAutoStatus("Không có ô đủ giá sàn và điều kiện tự gửi.");
      return;
    }
    const floors = Object.fromEntries(
      Object.entries(saved.floors).flatMap(([r, v]) => {
        const d = fromEntry("refined", "expedia", v);
        return d ? [[r, d.base]] : [];
      }),
    );
    let stopped = false,
      inFlight = false;
    const tick = async () => {
      if (
        stopped ||
        inFlight ||
        Date.now() - Date.parse(run.finished_at!) > 3600000
      )
        return;
      inFlight = true;
      try {
        let allowed: string[] = [];
        try {
          const checked = await agents<{ ok: boolean; allowed: string[] }>({
            op: "gate",
            version: 753,
            branch,
            id: run.id,
          });
          if (checked.ok && Array.isArray(checked.allowed)) {
            allowed = checked.allowed;
            if (!stopped)
              Y75({
                id: run.id,
                server: allowed.length + " ô qua máy chủ",
                remote: "",
              });
          }
        } catch (e) {
          if (!stopped) Y75(undefined);
          if (!stopped)
            setAutoStatus(
              e instanceof Error ? e.message : "Chưa xác minh trạng thái V7.2.",
            );
          return;
        }
        if (stopped) return;
        const safePlan = plan
          .filter((x) =>
            allowed.includes(JSON.stringify([x.room, x.date, x.public73])),
          )
          .map(({ public73, ...x }) => x);
        if (!safePlan.length) {
          setAutoStatus("Không có ô được máy chủ xác nhận đủ điều kiện.");
          return;
        }
        const r = await navigator.locks.request(
          "rem72-price-" + branch,
          { ifAvailable: true },
          async (lock) => {
            if (!lock || stopped) return null;
            action74("Đang kiểm tra gửi giá");
            return sendAuto(
              actor,
              {
                runId: run.id,
                finished: Date.parse(run.finished_at!),
                rows: safePlan,
                floors,
                down: saved.down,
                up: saved.up,
              },
              branch,
            );
          },
        );
        if (!r) return;
        if (r.verified && r.count && !r.cached)
          setReceipt75(clock75b(r.at || Date.now()) + " · " + r.count + " ô");
        action74(
          r.verified && r.count
            ? "Noburi khớp " + r.count + " ô giá"
            : r.unchanged
              ? "Giá giữ nguyên"
              : r.note
                ? "Giá chưa gửi · xem Autopilot"
                : "Chờ xác minh giá",
        );
        if (stopped) return;
        if (r.verified && r.count && !r.cached)
          void notify(branch, true, true, [
            {
              id: run.id,
              kind: "price",
              count: r.count,
            },
          ]);
        else if (r.note && r.note !== "autoApprove")
          void notify(branch, true, true, [
            { id: run.id + ":error", kind: "error" },
          ]);
        setAutoStatus(
          r.note === "autoApprove"
            ? "Bật tự gửi đúng chi nhánh trong tiện ích Chrome."
            : r.note === "check" || r.note === "uncertain"
              ? "Tự gửi đã dừng: cần kiểm tra giá tại Noburi."
              : r.note
                ? "Chưa gửi: " + r.note
                : r.verified
                  ? "Đã gửi " +
                    r.count +
                    " ô; giá gốc đọc lại khớp. Chờ OTA." +
                    (r.remaining
                      ? " Còn " + r.remaining + " ô chờ lượt kế tiếp."
                      : "")
                  : r.unchanged
                    ? "Không có thay đổi đủ điều kiện; bỏ qua " +
                      r.skipped +
                      " ô."
                    : "Đã tiếp nhận; kiểm tra Noburi.",
        );
      } catch (e) {
        if (!stopped) {
          void notify(branch, true, true, [
            { id: run.id + ":error", kind: "error" },
          ]);
          setAutoStatus(e instanceof Error ? e.message : "Chưa kết nối.");
        }
      } finally {
        inFlight = false;
      }
    };
    void tick();
    const timer = setInterval(tick, 60000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [branch, actor, today, busy, dirty, data?.policy, run, isRefined]);
  const lastStatus =
    last?.status === "running"
      ? Date.now() - Date.parse(last.started_at) > 120000
        ? "Chưa hoàn tất · chờ khung tiếp theo"
        : "Đang tính"
      : last?.status === "done"
        ? "Hoàn thành"
        : last
          ? "Lỗi"
          : "Chưa chạy";
  return (
    <section className="p26-panel ap30" aria-label="Revenue Autopilot">
      <div className="ap30-head">
        <div>
          <div className="ap30-eyebrow">REVENUE AUTOPILOT</div>
          <h2>AI quản lý giá 30 ngày</h2>
          <p>
            {rangeFmt(today)} – {rangeFmt(dateAdd(today, HORIZON - 1))} ·{" "}
            {BRANCH_NAMES[branch]} · tự lưu kế hoạch giá trên máy chủ
          </p>
        </div>
        <div className="ap30-actions">
          <span className="ap30-lock">
            {data?.policy.autoSend
              ? "Đã bật trong cấu hình giá"
              : "Tự gửi đang tắt"}
          </span>
          <button disabled={!!busy} onClick={() => submit("status")}>
            {busy === "status" ? "Đang tải…" : "↻ Làm mới"}
          </button>
          <button
            className="p26-primary"
            disabled={!!busy || !data || dirty}
            onClick={() => submit("run")}
          >
            {busy === "run" ? "Đang phân tích…" : "Tạo đề xuất ngay"}
          </button>
        </div>
      </div>
      <div className="ap30-kpis">
        <div>
          <small>Lịch tự động</small>
          <strong>
            {data?.policy.enabled
              ? data.cronConfigured
                ? data.scheduleReady
                  ? "Đã cài lịch 5 phút"
                  : "Cần cài lịch 5 phút"
                : "Thiếu khóa lịch"
              : data
                ? "Tạm dừng"
                : "—"}
          </strong>
          <span>
            {lastCron
              ? "Tự chạy " + fmt(lastCron.started_at)
              : "Kiểm tra thay đổi mỗi 5 phút"}
          </span>
        </div>
        <div>
          <small>Kế hoạch 30 ngày có giá</small>
          <strong>
            {run ? valid.length + "/" + PRICE_ROOMS.length * HORIZON : "—"}
          </strong>
          <span>
            {host
              ? host + " ô 2PN/3PN chỉ lập giá"
              : "Số ô đề xuất, xem kết quả gửi bên dưới"}
          </span>
        </div>
        <div>
          <small>Tra thị trường AI</small>
          <strong>{data?.policy.market ? "1 lần/ngày" : "Tắt"}</strong>
          <span>Dùng chung hai chi nhánh · có phí API</span>
        </div>
        <div>
          <small>Lần chạy gần nhất</small>
          <strong>{lastStatus}</strong>
          <span>{last ? fmt(last.started_at) : "Chưa có nhật ký"}</span>
        </div>
      </div>
      {data && (
        <Trace75
          live={live75}
          branch={branch}
          key={branch}
          policy={data.policy}
          status={autoStatus}
          receipt={receipt75}
          id={run?.id}
          refresh={refresh75}
          actor={actor}
          summary76={branch === "rem" ? summary76 : ""}
          probe={(body) => sendAuto(actor, body, branch)}
        />
      )}
      {branch === "rem" && run && (
        <Panel75
          key={run.id}
          approve={async (row) => {
            const p = run.proposals.find(
              (x) => x.room === row.room && x.date === row.date,
            );
            const saved = validatePolicy(data?.policy);
            if (
              !p?.price ||
              !saved ||
              dirty ||
              !saved.autoSend ||
              !saved.enabled ||
              !run.finished_at ||
              !row.rate ||
              row.rate !== Math.ceil(p.price / 0.6) ||
              !saved.floors[p.room] ||
              !row.map75 ||
              Date.now() - row.at > 120000
            )
              throw Error("Kiểm tra cấu hình tự gửi và đối chiếu lại.");
            const price = p.price;
            return navigator.locks.request(
              "rem72-price-rem",
              { ifAvailable: true },
              async (lock) => {
                if (!lock) throw Error("Đang gửi giá, hãy đối chiếu lại.");
                const gate = await agents<Live75b>({
                  op: "gate",
                  version: 753,
                  id: run.id,
                  branch: "rem",
                });
                if (
                  !gate.ok ||
                  !gate.rows?.some(
                    (y) =>
                      y.room === p.room &&
                      y.date === p.date &&
                      y.rate === row.rate &&
                      y.booked === p.demand.assigned + p.demand.pending &&
                      y.capacity === p.demand.capacity &&
                      y.ota75 === p.demand.ota75 &&
                      y.floor75b === Math.ceil((p.floor75b || 0) / 0.6),
                  ) ||
                  !gate.allowed.includes(
                    JSON.stringify([p.room, p.date, price]),
                  )
                )
                  throw Error("Máy chủ chưa cho phép ô này.");
                const result = await sendAuto(
                  actor,
                  {
                    protocol75c: true,
                    checkedAt: gate.checkedAt,
                    runId: run.id,
                    finished: Date.parse(run.finished_at!),
                    approval75b: {
                      date: p.date,
                      room: p.room,
                      rate: row.rate,
                      base: row.base,
                      map75: row.map75,
                      at: row.at,
                    },
                    down: saved.down,
                    up: saved.up,
                    floors: {
                      [p.room]: Math.ceil(saved.floors[p.room]! / 0.6),
                    },
                    rows: [
                      {
                        room: p.room,
                        date: p.date,
                        floor75b: Math.ceil((p.floor75b || 0) / 0.6),
                        capacity: p.demand.capacity,
                        booked: p.demand.assigned + p.demand.pending,
                        ota75: p.demand.ota75,
                        issue75: p.demand.issue75,
                        rate: row.rate,
                      },
                    ],
                  },
                  "rem",
                );
                R75((v) => v + 1);
                if (result.verified && result.count === 1) {
                  void notify("rem", true, true, [
                    {
                      id:
                        run.id +
                        ":approved:" +
                        p.room.replace(/ /g, "_") +
                        ":" +
                        p.date,
                      kind: "price",
                      count: 1,
                    },
                  ]);
                  return (
                    "Đã đọc lại khớp giá Noburi · " +
                    p.room +
                    " · " +
                    p.date +
                    ". Chờ OTA."
                  );
                }
                return (
                  "Chưa xác minh gửi giá. Kiểm tra Noburi. " +
                  (result.note || "")
                );
              },
            );
          }}
          check={async () => {
            const age = Date.now() - Date.parse(run.finished_at || "");
            if (
              run.policy?._ap31?.engine !== PRICING_ENGINE ||
              !Number.isFinite(age) ||
              age < 0 ||
              age > 3600000
            )
              throw Error("Chờ kế hoạch V7.5 mới hoặc tạo đề xuất mới.");
            if (dirty || !data) throw Error("Hãy lưu cấu hình trước.");
            const policy = data.policy;
            const fresh = await gate76<Live75b>(actor, run.id);
            if (!fresh.ok || !fresh.audit76)
              throw Error("Thiếu bảng đối chiếu V7.6");
            return sendAuto(
              actor,
              {
                cmd: "audit75",
                down: policy.down,
                up: policy.up,
                floors: Object.fromEntries(
                  Object.entries(policy.floors).map(([k, v]) => [
                    k,
                    Math.ceil(Number(v) / 0.6),
                  ]),
                ),
                rows: fresh.audit76,
              },
              branch,
            );
          }}
        />
      )}
      {error && (
        <div role="alert" className="p26-message p26-warn">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="p26-message p26-success">
          {notice}
        </div>
      )}
      <div className="ap30-settings">
        <div className="ap30-settinghead">
          <div>
            <h3>Quy tắc vận hành</h3>
            <p>
              Giới hạn tính trên giá tham chiếu gốc, không giảm cộng dồn mỗi lần
              chạy.
            </p>
          </div>
          <button onClick={() => setExpanded((v) => !v)}>
            {expanded ? "Thu gọn" : "Cấu hình"}
          </button>
        </div>
        {expanded && (
          <>
            <div className="ap30-form">
              <label className="ap30-switch">
                <input
                  type="checkbox"
                  checked={policy.enabled}
                  disabled={!data || !!busy}
                  onChange={(e) =>
                    setPolicy({ ...policy, enabled: e.target.checked })
                  }
                />
                <span>
                  <b>Tự cập nhật kế hoạch giá</b>
                  <small>
                    Kiểm tra đơn/đổi lịch mỗi 5 phút, không cần mở REM. Chỉ gửi
                    nếu bật chế độ tự gửi của chi nhánh.
                  </small>
                </span>
              </label>
              <label className="ap30-switch">
                <input
                  type="checkbox"
                  checked={policy.market}
                  disabled={!data || !!busy}
                  onChange={(e) =>
                    setPolicy({ ...policy, market: e.target.checked })
                  }
                />
                <span>
                  <b>Tự tra giá thị trường bằng AI</b>
                  <small>
                    1 lần/ngày toàn hệ thống, tìm giá có nguồn trong 30 ngày,
                    không bịa giá.
                  </small>
                </span>
              </label>
              {
                <label className="ap30-switch">
                  <input
                    type="checkbox"
                    checked={!!policy.autoSend}
                    disabled={!data || !!busy}
                    onChange={(e) =>
                      setPolicy({ ...policy, autoSend: e.target.checked })
                    }
                  />
                  <span>
                    <b>Tự gửi giá chi nhánh qua Chrome</b>
                    <small>
                      Chỉ ô có giá sàn, tham chiếu nội bộ, tồn Noburi còn và mức
                      thay đổi trong giới hạn. Giữ màn hình này mở và bật tự gửi
                      trong tiện ích.
                    </small>
                  </span>
                </label>
              }
              {
                <label className="ap30-switch">
                  <input
                    type="checkbox"
                    checked={!!policy.sellout}
                    disabled={!data || !!busy}
                    onChange={(e) =>
                      setPolicy({ ...policy, sellout: e.target.checked })
                    }
                  />
                  <span>
                    <b>Auto Sell-Out · xả phòng hôm nay</b>
                    <small>
                      10h–22h, giảm dần từ mốc ổn định, theo công suất; giữ giá
                      sàn và giới hạn giảm bên dưới. Không mở bán.
                    </small>
                  </span>
                </label>
              }
              {branch === "rem" && (
                <div>
                  <button
                    type="button"
                    className="p26-button"
                    onClick={() => setPolicy({ ...policy, down: 25, up: 30 })}
                  >
                    Chọn linh hoạt −25% / +30%
                  </button>
                  <small>
                    {" "}
                    Bấm lưu để áp dụng. Sàn thay đổi theo ngày, luôn giữ mức tối
                    thiểu bên dưới. Ngày cao điểm giảm tối đa 5% từ mốc. Còn một
                    căn hoặc công suất từ 85% giữ ít nhất giá tham chiếu.
                  </small>
                </div>
              )}
              <label className="p26-field">
                Giảm tối đa (%)
                <input
                  type="number"
                  min="0"
                  max={30}
                  value={policy.down}
                  disabled={!!busy}
                  onChange={(e) =>
                    setPolicy({
                      ...policy,
                      down: Math.max(
                        0,
                        Math.min(30, Math.trunc(+e.target.value) || 0),
                      ),
                    })
                  }
                />
              </label>
              <label className="p26-field">
                Tăng tối đa (%)
                <input
                  type="number"
                  min="0"
                  max={30}
                  value={policy.up}
                  disabled={!!busy}
                  onChange={(e) =>
                    setPolicy({
                      ...policy,
                      up: Math.max(
                        0,
                        Math.min(30, Math.trunc(+e.target.value) || 0),
                      ),
                    })
                  }
                />
              </label>
            </div>
            <div className="ap30-settinghead" style={{ marginTop: 16 }}>
              <div>
                <h3>Giá tham chiếu dự phòng (khách thấy / đêm)</h3>
                <p>
                  Khi thiếu dữ liệu, lần tạo đề xuất sẽ lưu một lần giá trung vị
                  theo hạng từ bản nháp hiện có nếu chưa đặt. Không lấy giá đề
                  xuất mới làm giá gốc.
                </p>
              </div>
            </div>
            <div className="ap30-floors">
              {PRICE_ROOMS.map((r) => (
                <label className="p26-field" key={r}>
                  Tham chiếu {label(r)} (₫)
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder={
                      draftRefs[r]
                        ? "Bản nháp: " + draftRefs[r]?.toLocaleString("vi-VN")
                        : "Tự dùng đơn PMS"
                    }
                    value={policy.references[r]?.toLocaleString("vi-VN") || ""}
                    disabled={!!busy}
                    onChange={(e) => {
                      const n = Number(
                          e.target.value.replace(/[^0-9]/g, "").slice(0, 8),
                        ),
                        references = { ...policy.references };
                      if (n) references[r] = n;
                      else delete references[r];
                      setPolicy({ ...policy, references });
                    }}
                  />
                </label>
              ))}
            </div>
            <div className="ap30-settinghead" style={{ marginTop: 16 }}>
              <div>
                <h3>Giá sàn Public (giá khách Expedia / đêm)</h3>
                <p>Nhập riêng từng hạng. Không tự gửi khi chưa có sàn.</p>
              </div>
            </div>
            <div className="ap30-floors">
              {PRICE_ROOMS.map((r) => (
                <label className="p26-field" key={r}>
                  Giá sàn {label(r)} (₫)
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="Chưa đặt"
                    value={policy.floors[r]?.toLocaleString("vi-VN") || ""}
                    disabled={!!busy}
                    onChange={(e) => {
                      const n = Number(
                          e.target.value.replace(/[^0-9]/g, "").slice(0, 8),
                        ),
                        floors = { ...policy.floors };
                      if (n) floors[r] = n;
                      else delete floors[r];
                      setPolicy({ ...policy, floors });
                    }}
                  />
                </label>
              ))}
            </div>
            <div className="p26-bulkfoot">
              <span>
                Giá sàn tùy chọn cho đề xuất. Tự gửi bỏ qua hạng chưa có giá sàn
                và ô hết tồn hoặc đóng bán.
              </span>
              <button
                className="p26-primary"
                disabled={!data || !!busy || !dirty || !validatePolicy(policy)}
                onClick={() => submit("save")}
              >
                {busy === "save" ? "Đang lưu…" : "Lưu cấu hình"}
              </button>
            </div>
          </>
        )}
      </div>
      {run ? (
        <>
          <div className="ap30-settinghead">
            <div>
              <h3>Kế hoạch giá tự động · 30 ngày</h3>
              <p>
                {fmt(run.started_at)} ·{" "}
                {run.market?.status ||
                  "Dùng giá PMS và tham chiếu; không tra web."}
              </p>
            </div>
            <button
              className="p26-primary"
              disabled={!safe.length || !!busy}
              onClick={() => {
                onApply(safe);
              }}
            >
              Chép {safe.length} giá vào bản nháp
            </button>
          </div>
          {partial && (
            <div className="p26-message p26-warn">
              Kết quả cũ chưa đủ 30 ngày. Tạo đề xuất ngay hoặc đợi lịch tự động
              làm mới.
            </div>
          )}
          <div className="ap31-range">
            <div
              className="ap31-types"
              role="group"
              aria-label="Lọc hạng đề xuất"
            >
              {(
                [
                  ["all", "Tất cả hạng"],
                  ["large", "2PN & 3PN"],
                  ["small", "Studio & Sofa Bed"],
                ] as const
              ).map(([v, t]) => (
                <button
                  key={v}
                  aria-pressed={filter === v}
                  onClick={() => setFilter(v)}
                >
                  {t}
                </button>
              ))}
            </div>
            <span>
              {safe.length} giá có thể chép
              {priceOnly ? " · " + priceOnly + " ô chỉ lập giá" : ""}. Chép sẽ
              thay giá bản nháp ở các ô này.
            </span>
          </div>
          <div className="ap31-range">
            <span>
              <strong>
                {rangeFmt(days[0])} – {rangeFmt(days[days.length - 1])}
              </strong>{" "}
              · {visibleRows.length}/{visibleRooms.length * HORIZON} ô đã tính
            </span>
            <div>
              <button
                aria-label="Khoảng giá trước"
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - span))}
              >
                ←
              </button>
              {[10, 30].map((n) => (
                <button
                  key={n}
                  aria-pressed={span === n}
                  onClick={() => {
                    setSpan(n);
                    setOffset(0);
                  }}
                >
                  {n} ngày
                </button>
              ))}
              <button
                aria-label="Khoảng giá sau"
                disabled={offset + span >= HORIZON}
                onClick={() =>
                  setOffset((o) => Math.min(HORIZON - 1, o + span))
                }
              >
                →
              </button>
            </div>
          </div>
          <div className="ap30-grid">
            <table
              style={{ minWidth: Math.max(1040, 125 + days.length * 140) }}
            >
              <thead>
                <tr>
                  <th>Hạng căn</th>
                  {days.map((d) => (
                    <th key={d}>
                      {d.slice(8)}/{d.slice(5, 7)}
                      {rows.find((p) => p.date === d)?.season && (
                        <small
                          style={{
                            display: "block",
                            color: "#9e651d",
                            marginTop: 4,
                          }}
                        >
                          {rows.find((p) => p.date === d)?.season?.name}
                        </small>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleRooms.map((r) => (
                  <tr key={r}>
                    <th>{label(r)}</th>
                    {days.map((d) => {
                      const x = rows.find((p) => p.room === r && p.date === d);
                      return (
                        <td
                          key={d}
                          className={
                            x?.price != null
                              ? x.demand.capacity
                                ? "ap30-has"
                                : "ap30-host"
                              : ""
                          }
                          title={x?.reason}
                        >
                          <small>
                            {x?.demand.capacity
                              ? x.demand.assigned +
                                x.demand.pending +
                                "/" +
                                x.demand.capacity +
                                " xếp/chờ"
                              : x
                                ? unknownStockLabel(branch, r)
                                : "—"}
                          </small>
                          <b>{money(x?.price ?? null)}</b>
                          {x?.price != null && (
                            <small>Nhận ~ {money(expectedNet(x.price))}</small>
                          )}
                          {x?.price != null && x.base != null && (
                            <small
                              className={
                                x.price > x.base
                                  ? "ap31-up"
                                  : x.price < x.base
                                    ? "ap31-down"
                                    : ""
                              }
                            >
                              {x.price >= x.base ? "+" : ""}
                              {Math.round((x.price / x.base - 1) * 100)}% so với
                              tham chiếu
                            </small>
                          )}
                          <small>
                            {x?.price != null ? x.basis : "Không đề xuất"}
                          </small>
                          {x?.event && (
                            <a
                              href={x.event.url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Sự kiện: {x.event.name}
                            </a>
                          )}
                          {x?.quote && (
                            <a
                              href={x.quote.url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Nguồn AI
                            </a>
                          )}
                          {x?.reason && (
                            <small className="ap30-reason">{x.reason}</small>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ap30-note">
            Thực nhận ước tính = giá khách × 80% (hoa hồng 20%, chưa trừ chi phí
            khác); không cộng phí lặp lại vào giá public. Kế hoạch tự lưu trên
            máy chủ; không tự ghi đè bản nháp thủ công; chế độ tự gửi cần Chrome
            và giá sàn. Nguồn: Gross PMS, giá tham chiếu đã lưu hoặc giá AI có
            nguồn; không phải giá OTA hiện hành. Thiếu giá thị trường vẫn tính
            từ dữ liệu nội bộ nếu có. Công suất chỉ tính nội bộ và đơn chờ;
            2PN/3PN chưa rõ tồn vẫn có thể chép giá vào bản nháp, không mở bán
            hay thay đổi tồn. Không đảm bảo đầy phòng hoặc mức lợi nhuận.
          </p>
        </>
      ) : (
        <div className="ap30-empty">
          {busy
            ? "Đang tải dữ liệu…"
            : "Chưa có kết quả. Bấm Tạo đề xuất ngay để chạy lần đầu, không cần nhập bảng giá."}
        </div>
      )}
      {!!data?.runs.length && (
        <details className="ap30-log">
          <summary>Nhật ký chạy gần đây</summary>
          {data.runs.map((r) => (
            <div key={r.id}>
              <span>
                {fmt(r.started_at)} ·{" "}
                {r.trigger === "cron" ? "Tự động" : "Thủ công"}
              </span>
              <b>
                {r.status === "done"
                  ? "Hoàn thành"
                  : r.status === "error"
                    ? "Lỗi"
                    : "Đang/chưa hoàn tất"}
              </b>
              <span>{r.message}</span>
            </div>
          ))}
        </details>
      )}
    </section>
  );
}
