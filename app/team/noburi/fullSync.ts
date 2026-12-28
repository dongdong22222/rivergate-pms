import type { Board } from "../model";
import { normCode, roomBranch, orderBranch, type Branch } from "../branches";
import { validate, active, type Order, type Unit } from "../../schedule";
import { records } from "../stay/record";
import { trail, protectPayment } from "../smart/payment";
import { date, type Remote, type Snapshot } from "./syncModel";
export type FullRemote = Remote & {
  name: string;
  channel: string;
  code: string;
  gross: number;
  otaCollect: boolean;
  importBlocked: boolean;
};
export type FullSnapshot = Omit<Snapshot, "items"> & {
  items: FullRemote[];
  branch?: Branch;
};
export type Decision = {
  key: string;
  kind: "move" | "import" | "cancel" | "review" | "same";
  id: string;
  name: string;
  local: string;
  remote: string;
  reason: string;
  next?: Order;
};
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const types: Record<string, string> = {
  "chờ xếp - studio": "Studio",
  "chờ xếp - studio sofabed": "Studio sofa",
  "chờ xếp - studio sofa": "Studio sofa",
  "chờ xếp - 2pn": "2PN",
  "chờ xếp - 3pn": "3PN",
};
const norm = (v: string) =>
  v.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
const fold = (v: string) =>
  norm(v)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
const localLabel = (o: Order, rooms: Unit[]) =>
  o.stays
    .map(
      (s) =>
        (rooms.find((x) => x.id === s.room)?.code || "Chờ xếp") +
        " · " +
        s.start +
        " → " +
        s.end,
    )
    .join("; ");
export function isSnapshot(x: unknown): x is FullSnapshot {
  if (!x || typeof x !== "object") return false;
  const s = x as FullSnapshot;
  if (
    !Array.isArray(s.items) ||
    !s.items.length ||
    s.items.length > 2000 ||
    !Number.isSafeInteger(s.at) ||
    s.at > Date.now() + 30000 ||
    Date.now() - s.at > 300000 ||
    !Number.isSafeInteger(s.pages) ||
    s.pages < 1 ||
    s.pages > 120
  )
    return false;
  const ids = new Set<number>(),
    keys = new Set<string>();
  for (const r of s.items) {
    if (
      !r ||
      !Number.isSafeInteger(r.id) ||
      r.id < 1 ||
      typeof r.key !== "string" ||
      !uuid.test(r.key) ||
      ids.has(r.id) ||
      keys.has(r.key) ||
      typeof r.room !== "string" ||
      r.room.length > 90 ||
      typeof r.start !== "string" ||
      typeof r.end !== "string" ||
      typeof r.status !== "string" ||
      r.status.length > 24 ||
      typeof r.protected !== "boolean" ||
      typeof r.importBlocked !== "boolean" ||
      typeof r.name !== "string" ||
      r.name.length > 160 ||
      typeof r.channel !== "string" ||
      r.channel.length > 40 ||
      typeof r.code !== "string" ||
      r.code.length > 40
    )
      return false;
    ids.add(r.id);
    keys.add(r.key);
  }
  return true;
}
const hasFinance = (b: Board, o: Order) =>
  !!(
    o.paid ||
    b.receipts.some((x) => x.order === o.id) ||
    b.payments.some((x) => x.order === o.id) ||
    b.hostPays.some((x) => x.parts.some((y) => y.orderId === o.id)) ||
    trail(o).length ||
    records(o).length ||
    o.stays.some((s) => s.cost || s.sent)
  );
const editable = (b: Board, o: Order, today: string, branch: Branch) =>
  orderBranch(o, b.rooms) === branch &&
  !o.locked &&
  !o.printed &&
  ["Đã xác nhận", "Chưa xác nhận", "Cần xử lý"].includes(o.status) &&
  o.stays.length === 1 &&
  o.stays[0].start >= today &&
  !o.stays[0].cost &&
  !o.stays[0].sent &&
  !records(o).length &&
  !o.stays.some(
    (s) => b.rooms.find((x) => x.id === s.room)?.kind === "external",
  );
const channel = (s: string) =>
  ["booking", "booking.com"].includes(norm(s))
    ? "Booking"
    : norm(s) === "expedia"
      ? "Expedia"
      : "";
export function decisions(
  b: Board,
  s: FullSnapshot,
  today: string,
  branch: Branch = "refined",
): Decision[] {
  const out: Decision[] = [];
  let seq = b.orders.reduce(
    (n, o) => Math.max(n, Number(o.id.match(/^RG(\d+)$/)?.[1] || 0)),
    Math.max(b.orders.length, b.orderHighWater || 0),
  );
  for (const r of s.items) {
    const matches = b.orders.filter(
      (o) => o.noburi?.id === r.id || o.noburi?.key === r.key,
    );
    const o =
      matches.length === 1 &&
      matches[0].noburi?.id === r.id &&
      matches[0].noburi?.key === r.key
        ? matches[0]
        : undefined;
    if (r.end <= today && (!o || o.stays.every((t) => t.end <= today)))
      continue;
    const d: Decision = {
      key: "r:" + r.key,
      kind: "review",
      id: o?.id || String(r.id),
      name: o?.name || r.name,
      local: o ? localLabel(o, b.rooms) : "Chưa có",
      remote: r.room + " · " + r.start + " → " + r.end,
      reason: "",
    };
    const review = (reason: string) => out.push({ ...d, reason });
    if (o && !o.branch) {
      review("Đơn cũ thiếu chủ. Đối chiếu trước khi đồng bộ.");
      continue;
    }
    if (o && orderBranch(o, b.rooms) !== branch) {
      review("ID đơn thuộc chi nhánh khác; không ghi.");
      continue;
    }
    if (matches.length && !o) {
      review("Mã đơn không duy nhất hoặc ID thay đổi.");
      continue;
    }
    if (r.status !== "ACTIVE") {
      if (o && active(o))
        review("Nguồn đã hủy hoặc không hoạt động; kiểm tra riêng.");
      continue;
    }
    if (
      !date(r.start) ||
      !date(r.end) ||
      r.start >= r.end ||
      Date.parse(r.end) - Date.parse(r.start) > 730 * 86400000
    ) {
      review("Ngày nguồn không hợp lệ.");
      continue;
    }
    const targets = b.rooms.filter(
      (x) =>
        x.kind === "internal" &&
        roomBranch(x) === branch &&
        normCode(x.code) === normCode(r.room),
    );
    const queued = types[norm(r.room)];
    const target =
      targets.length === 1 && targets[0].active && !targets[0].maintenance
        ? targets[0]
        : undefined;
    if (!target && !queued) {
      review("Mã căn/hạng chờ ngoài phạm vi đã xác minh.");
      continue;
    }
    const room = target?.id || "",
      type = target?.type || queued;
    if (o) {
      const st = o.stays[0];
      if (
        active(o) &&
        o.stays.length === 1 &&
        st.room === room &&
        st.start === r.start &&
        st.end === r.end
      ) {
        out.push({ ...d, kind: "same", reason: "Khớp" });
        continue;
      }
      // A source queue is not an instruction to undo an actual REM assignment.
      if (
        active(o) &&
        o.stays.length === 1 &&
        st.room &&
        queued &&
        st.type === queued &&
        st.start === r.start &&
        st.end === r.end
      ) {
        out.push({
          ...d,
          kind: "same",
          reason: "Giữ căn đã xếp tại REM; Noburi còn chờ xếp.",
        });
        continue;
      }
      if (o.localAssignment || (st?.room && queued)) {
        review(
          "Lịch đã xếp tại REM. Giữ nguyên căn; kiểm tra thay đổi ngày/hạng/căn từ Noburi.",
        );
        continue;
      }
      if (
        !editable(b, o, today, branch) ||
        r.protected ||
        r.start < today ||
        hasFinance(b, o)
      ) {
        review("Đơn đã nhận khách, khóa, có tài chính, Host hoặc nhiều chặng.");
        continue;
      }
      const next = {
        ...o,
        stays: [{ ...st, room, type, start: r.start, end: r.end }],
      };
      out.push({
        ...d,
        kind: "move",
        reason: "Cập nhật căn/ngày theo Noburi",
        next,
      });
      continue;
    }
    if (r.start < today || r.protected || r.importBlocked) {
      review("Đơn đã bắt đầu hoặc có dữ liệu tài chính nguồn.");
      continue;
    }
    const ch = channel(r.channel);
    if (
      !ch ||
      !r.name.trim() ||
      !Number.isSafeInteger(r.gross) ||
      r.gross <= 0 ||
      r.gross > 999999999999 ||
      typeof r.otaCollect !== "boolean" ||
      !/^[A-Z0-9_-]{4,40}$/.test(r.code) ||
      (ch === "Booking" && r.otaCollect)
    ) {
      review("Thiếu giá, mã OTA, nguồn hoặc cách thu đã xác minh.");
      continue;
    }
    if (
      s.items.some(
        (x) =>
          x.key !== r.key &&
          x.status === "ACTIVE" &&
          x.code === r.code &&
          channel(x.channel) === ch,
      ) ||
      b.orders.some(
        (p) =>
          (p.noburi?.code === r.code && p.noburi?.channel === ch) ||
          (active(p) &&
            ((p.note || "").includes(r.code) ||
              (fold(p.name) === fold(r.name) &&
                p.stays.some((t) => t.start < r.end && r.start < t.end)))),
      )
    ) {
      review("Có đơn cùng mã hoặc tên/ngày; tránh nhập trùng.");
      continue;
    }
    const next: Order = {
      id: "RG" + String(++seq).padStart(5, "0"),
      name: r.name.trim(),
      phone: "",
      guests: 0,
      source: ch,
      gross: r.gross,
      paid: 0,
      collectBy: r.otaCollect ? "ota" : "hotel",
      arrival: "",
      note: "OTA " + r.code,
      printed: false,
      locked: false,
      status: "Đã xác nhận",
      branch,
      stays: [
        {
          id: "preview:" + r.key,
          line: 1,
          room,
          type,
          start: r.start,
          end: r.end,
          cost: 0,
          sent: 0,
        },
      ],
      noburi: {
        id: r.id,
        key: r.key,
        code: r.code,
        channel: ch,
        signature: JSON.stringify([
          r.room,
          r.start,
          r.end,
          r.gross,
          r.otaCollect,
          r.status,
          r.name,
          r.code,
          ch,
          false,
        ]),
      },
    };
    if (protectPayment(next, undefined, true, 0)) {
      review("Cách thu chưa tương thích.");
      continue;
    }
    out.push({
      ...d,
      kind: "import",
      reason: "Nhập mới · chưa thu tiền, số khách cần xác nhận",
      next,
    });
  }
  for (const o of b.orders) {
    if (
      !active(o) ||
      orderBranch(o, b.rooms) !== branch ||
      o.noburi ||
      !o.stays.some((t) => t.end > today)
    )
      continue;
    const can =
      branch === "refined" &&
      editable(b, o, today, branch) &&
      !hasFinance(b, o);
    out.push({
      key: "l:" + o.id,
      kind: can ? "cancel" : "review",
      id: o.id,
      name: o.name,
      local: localLabel(o, b.rooms),
      remote: "Không liên kết",
      reason: can
        ? "Chỉ chọn nếu bạn xác nhận đây là đơn test. Hủy có lưu lịch sử, không xóa vĩnh viễn."
        : "Đơn nội bộ được bảo vệ.",
      next: can ? { ...o, status: "Đã hủy" } : undefined,
    });
  }
  return out;
}
// Simultaneous changes allow swaps while validating the complete board; no partial commit.
export function applySelection(
  b: Board,
  rows: Decision[],
  keys: string[],
  auto = false,
  autoImport = false,
) {
  const picked = rows.filter(
    (x) =>
      keys.includes(x.key) &&
      x.next &&
      (!auto || x.kind === "move" || (autoImport && x.kind === "import")),
  );
  if (picked.length !== keys.length || new Set(keys).size !== keys.length)
    return {
      error: "Lựa chọn đã thay đổi, đọc lại lịch.",
      changes: [] as Order[],
    };
  const changes = picked.map((x) => x.next!);
  const byId = new Map(changes.map((x) => [x.id, x]));
  const combined = [
    ...b.orders.map((x) => byId.get(x.id) || x),
    ...changes.filter((x) => !b.orders.some((o) => o.id === x.id)),
  ];
  return { error: validate(combined, b.rooms), changes };
}

export function matching73(b: Board, o: Order, s: FullSnapshot) {
  const a = o.noburi,
    t = o.stays[0];
  if (!a || !a.code || !a.key || !a.id || hasFinance(b, o)) return false;
  const r = s.items.find((x) => x.id === a.id && x.key === a.key);
  return (
    !!r &&
    r.status === "ACTIVE" &&
    !r.protected &&
    !r.importBlocked &&
    types[norm(r.room)] === t.type &&
    r.start === t.start &&
    r.end === t.end &&
    r.gross === o.gross &&
    r.gross > 0 &&
    r.otaCollect === (o.collectBy === "ota") &&
    r.code === a.code &&
    channel(r.channel) === a.channel &&
    !!channel(r.channel) &&
    norm(r.name) === norm(o.name) &&
    !!norm(r.name) &&
    !s.items.some(
      (x) =>
        x.id !== r.id &&
        x.status === "ACTIVE" &&
        x.code === r.code &&
        channel(x.channel) === a.channel,
    ) &&
    !b.orders.some(
      (x) =>
        x.id !== o.id &&
        active(x) &&
        norm(x.name) === norm(o.name) &&
        x.stays.some((y) => y.start < t.end && t.start < y.end),
    )
  );
}
