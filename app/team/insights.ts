import { dueGuest } from "./smart/payment";
import type { Board, Member, Room } from "./model";
import { add, nights, type Order } from "../schedule";
import { approved, vnDay, waiting } from "./ledger";
import { applies, makeBill, charges } from "./rent";

export function mayReport(me: Member) {
  return (
    me.enabled &&
    (me.role === "admin" ||
      (me.role === "accountant" &&
        ["expenses", "approve", "settle"].every((k) =>
          me.permissions.includes(k),
        )))
  );
}
export type Interval = "Ngày" | "Tháng" | "Năm";
export type Period = { start: string; end: string };
export const later = (a: string, b: string) => (a > b ? a : b);
export const earlier = (a: string, b: string) => (a < b ? a : b);

export function shift(start: string, unit: Interval, n: number) {
  if (unit === "Ngày") return add(start, n);
  const month = Number(start.slice(5, 7)) - 1 + (unit === "Tháng" ? n : 0);
  const year = Number(start.slice(0, 4)) + (unit === "Năm" ? n : 0);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
}
export function range(
  value: string,
  unit: Interval,
  today: string,
  forecast: boolean,
) {
  const start =
    unit === "Ngày"
      ? value
      : unit === "Tháng"
        ? value.slice(0, 7) + "-01"
        : value.slice(0, 4) + "-01-01";
  const finish = shift(start, unit, 1);
  const end = forecast ? finish : later(start, earlier(add(today, 1), finish));
  const before = shift(start, unit, -1);
  let stop = start;
  if (end < finish) {
    const last = add(end, -1);
    if (unit === "Năm") {
      const m = before.slice(0, 4) + last.slice(4, 7);
      stop = earlier(
        shift(m + "-01", "Tháng", 1),
        add(m + "-01", +last.slice(8)),
      );
    } else stop = earlier(start, add(before, nights(start, end)));
  }
  return { current: { start, end }, prior: { start: before, end: stop } };
}
export type Metrics = {
  gross: number;
  host: number;
  monthly: number;
  other: number;
  sold: number;
  internal: number;
  available: number;
};
function zero(): Metrics {
  return {
    gross: 0,
    host: 0,
    monthly: 0,
    other: 0,
    sold: 0,
    internal: 0,
    available: 0,
  };
}
export const cost = (v: Metrics) => v.host + v.monthly + v.other;
export const profit = (v: Metrics) => v.gross - cost(v);
export const ratio = (n: number, d: number) => (d ? (100 * n) / d : null);
export const occupancy = (v: Metrics) => ratio(v.internal, v.available);
export type RoomRow = Metrics & {
  id: string;
  name: string;
  kind: string;
  type: string;
  estimated: number;
  missing: number;
  orders: Set<string>;
};
export type Source = {
  name: string;
  gross: number;
  sold: number;
  orders: Set<string>;
};
export type Detail = {
  code: string;
  room: string;
  source: string;
  start: string;
  end: string;
  gross: number;
  sold: number;
  host: number;
  status: string;
};
function roomRow(id: string, r?: Room): RoomRow {
  return {
    ...zero(),
    id,
    name: r?.code || (id ? "Chi chung" : "Chờ xếp"),
    kind: r?.kind || (id ? "shared" : "unassigned"),
    type: r?.type || "",
    estimated: 0,
    missing: 0,
    orders: new Set(),
  };
}
// Distribute whole đồng over all room-nights. Allocate the remainder once, even across periods.
function portion(v: number, count: number, index: number) {
  return Math.floor(v / count) + (index < v % count ? 1 : 0);
}
const occupied = (o: Order) =>
  o.status === "Đã check-in" || o.status === "Đã check-out";
const shared = "__common__";
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
export function calculate(
  board: Board,
  period: Period,
  forecast: boolean,
  estimate = true,
) {
  const { start, end } = period;
  const days = new Map<string, Metrics>();
  const months = new Set<string>();
  for (let day = start; day < end; day = add(day, 1)) {
    days.set(day, zero());
    months.add(day.slice(0, 7));
  }
  const roomById = new Map(board.rooms.map((r) => [r.id, r]));
  const rooms = new Map<string, RoomRow>();
  const row = (id: string) => {
    if (!rooms.has(id)) rooms.set(id, roomRow(id, roomById.get(id)));
    return rooms.get(id)!;
  };
  const origins = new Map<string, Source>();
  const details: Detail[] = [];
  const orderIds = new Set<string>(),
    skipped = new Set<string>();
  const booked = new Map<string, Set<string>>();
  const breakdown = charges.map(() => 0);
  let provisional = 0,
    missing = 0,
    unassigned = 0,
    review = 0;
  for (const order of board.orders) {
    if (
      start >= end ||
      order.status === "Đã hủy" ||
      !order.stays.some((s) => s.start < end && s.end > start)
    )
      continue;
    if (!occupied(order) && !(forecast && order.status === "Đã xác nhận")) {
      skipped.add(order.id);
      continue;
    }
    const stays = [...order.stays].sort(
      (a, b) =>
        compare(a.start, b.start) || a.line - b.line || compare(a.id, b.id),
    );
    const length = stays.reduce((n, s) => n + nights(s.start, s.end), 0);
    if (length <= 0) continue;
    let offset = 0;
    for (const s of stays) {
      const count = nights(s.start, s.end),
        from = later(start, s.start),
        to = earlier(end, s.end);
      const base = offset;
      offset += count;
      if (from >= to) continue;
      const r = row(s.room);
      const name = order.source.trim() || "Khác",
        key = name.toLowerCase();
      if (!origins.has(key))
        origins.set(key, { name, gross: 0, sold: 0, orders: new Set() });
      const source = origins.get(key)!;
      source.orders.add(order.id);
      orderIds.add(order.id);
      r.orders.add(order.id);
      const detail = {
        code: order.id,
        source: name,
        room: r.name,
        start: from,
        end: to,
        gross: 0,
        host: 0,
        sold: nights(from, to),
        status: order.status,
      };
      let index = nights(s.start, from);
      for (let d = from; d < to; d = add(d, 1), index++) {
        const day = days.get(d)!;
        const gross = portion(order.gross, length, base + index),
          host = portion(s.cost, count, index);
        for (const item of [day, r, source]) {
          item.gross += gross;
          item.sold++;
        }
        day.host += host;
        r.host += host;
        detail.gross += gross;
        detail.host += host;
        if (r.kind === "internal") {
          if (!booked.has(r.id)) booked.set(r.id, new Set());
          booked.get(r.id)!.add(d);
          day.internal++;
          r.internal++;
        } else if (!s.room) unassigned++;
      }
      details.push(detail);
    }
  }
  for (const room of board.rooms) {
    if (room.kind !== "internal") continue;
    for (const month of months) {
      const posted = board.books[month]?.[room.id];
      const startOfMonth = month + "-01",
        next = shift(startOfMonth, "Tháng", 1),
        count = nights(startOfMonth, next);
      const from = later(start, startOfMonth),
        to = earlier(end, next);
      const eligible = applies(room, month);
      const bill = posted || (estimate && eligible ? makeBill(room) : null);
      const used = booked.get(room.id);
      if (!bill && !used && !eligible) continue;
      const r = row(room.id);
      if (!posted && eligible) {
        r.estimated++;
        provisional++;
      }
      if (
        (bill ||
          eligible ||
          (used && [...used].some((d) => d >= from && d < to))) &&
        !Number(bill?.amounts[0])
      ) {
        r.missing++;
        missing++;
      }
      for (let d = from; d < to; d = add(d, 1)) {
        const day = days.get(d)!;
        if (
          used?.has(d) ||
          (room.active &&
            !room.maintenance &&
            (!room.lease?.start || d >= room.lease.start) &&
            (!room.lease?.end || d <= room.lease.end))
        ) {
          day.available++;
          r.available++;
        }
        if (!bill) continue;
        const index = +d.slice(8) - 1;
        bill.amounts.forEach((amount, i) => {
          const n = portion(Number(amount || 0), count, index);
          r.monthly += n;
          day.monthly += n;
          breakdown[i] += n;
        });
      }
    }
  }
  for (const p of board.payments) {
    const day = days.get(vnDay(p.stamp));
    if (!day) continue;
    if (waiting(p)) review++;
    if (!approved(p)) continue;
    day.other += p.amount;
    row(p.roomId && roomById.has(p.roomId) ? p.roomId : shared).other +=
      p.amount;
  }
  const total = zero();
  for (const m of days.values()) accumulate(total, m);
  return {
    total,
    days,
    breakdown,
    provisional,
    missing,
    unassigned,
    review,
    skipped: skipped.size,
    orders: orderIds.size,
    rooms: [...rooms.values()].sort(
      (a, b) =>
        profit(b) - profit(a) ||
        a.name.localeCompare(b.name, "vi", { numeric: true }),
    ),
    sources: [...origins.values()].sort((a, b) => b.gross - a.gross),
    details: details.sort(
      (a, b) => compare(a.start, b.start) || compare(a.code, b.code),
    ),
  };
}
export type Result = ReturnType<typeof calculate>;
function accumulate(a: Metrics, b: Metrics) {
  for (const k of Object.keys(a) as (keyof Metrics)[]) a[k] += b[k];
}
export function series(data: Result, unit: Interval) {
  const buckets = new Map<string, Metrics>();
  for (const [date, value] of data.days) {
    const label =
      unit === "Năm"
        ? "T" + date.slice(5, 7)
        : unit === "Tháng"
          ? date.slice(8)
          : date.slice(8) + "/" + date.slice(5, 7);
    if (!buckets.has(label)) buckets.set(label, zero());
    accumulate(buckets.get(label)!, value);
  }
  return [...buckets.entries()];
}
// Current balance for each order or Host stay. Do not sum the same booking once per room.
export function balances(board: Board) {
  const rooms = new Map(board.rooms.map((r) => [r.id, r]));
  const hosts = new Map(board.hosts.map((h) => [h.id, h.name]));
  const guests: { code: string; source: string; amount: number }[] = [],
    partners: { code: string; name: string; room: string; amount: number }[] =
      [];
  for (const o of board.orders) {
    if (o.status === "Đã hủy") continue;
    if (dueGuest(o) > 0)
      guests.push({ code: o.id, source: o.source, amount: o.gross - o.paid });
    for (const s of o.stays)
      if (s.cost > s.sent) {
        const r = rooms.get(s.room);
        partners.push({
          code: o.id,
          name: hosts.get(r?.hostId || "") || "Chưa rõ Host",
          room: r?.code || "—",
          amount: s.cost - s.sent,
        });
      }
  }
  return {
    guests,
    partners,
    collect: guests.reduce((n, x) => n + x.amount, 0),
    pay: partners.reduce((n, x) => n + x.amount, 0),
  };
}
