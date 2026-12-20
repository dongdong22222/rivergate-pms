import { dueGuest } from "./smart/payment";
import { active, kinds, type Stay, type Order, type Unit } from "../schedule";
import type { Board } from "./model";

export type Job =
  "in" | "out" | "wait" | "print" | "due" | "host" | "free" | "used" | "move";
export type Target = { day: string; room?: string; order?: string };
export type WorkItem = {
  order: Order;
  stays: Stay[];
  amount: number;
  pending: number;
};
export const names: Record<Job, string> = {
  in: "Khách đến",
  out: "Khách đi",
  wait: "Chờ xếp",
  print: "Chưa in",
  due: "Còn thu",
  host: "Nợ Host",
  free: "Căn trống",
  used: "Công suất",
  move: "Chuyển căn",
};
const compare = (a: string, b: string) => (a === b ? 0 : a < b ? -1 : 1);
const natural = new Intl.Collator("vi", { numeric: true });
export function operations(
  board: Board,
  day: string,
  pending: Map<string, number>,
  settle: boolean,
) {
  const units = new Map(board.rooms.map((r) => [r.id, r]));
  const partners = new Map(board.hosts.map((h) => [h.id, h.name]));
  const pool = board.rooms
    .filter((r) => r.active && !r.maintenance && r.kind === "internal")
    .sort((a, b) => natural.compare(a.code, b.code));
  const assigned = new Map<string, WorkItem>();
  const jobs: Record<Job, WorkItem[]> = {
    in: [],
    out: [],
    wait: [],
    print: [],
    due: [],
    host: [],
    free: [],
    used: [],
    move: [],
  };
  const demand = new Map<string, number>();
  let balance = 0,
    awaiting = 0,
    owed = 0;
  for (const b of board.orders) {
    if (!active(b)) continue;
    const debtStays = settle ? b.stays.filter((s) => s.cost > s.sent) : [];
    const debt = debtStays.reduce((sum, s) => sum + s.cost - s.sent, 0);
    if (debt > 0) {
      owed += debt;
      jobs.host.push({ order: b, stays: debtStays, amount: debt, pending: 0 });
    }
    if (!b.stays.some((s) => s.start <= day && day <= s.end)) continue;
    // A room swap between consecutive stays of one line is not a new arrival.
    const before = new Set<number>(),
      after = new Set<number>();
    for (const s of b.stays) {
      if (s.end === day) before.add(s.line);
      if (s.start === day) after.add(s.line);
    }
    const incoming: Stay[] = [],
      outgoing: Stay[] = [],
      missing: Stay[] = [],
      changes: Stay[] = [],
      touching: Stay[] = [];
    const item = {
      order: b,
      amount: dueGuest(b),
      pending: pending.get(b.id) || 0,
    };
    for (const s of b.stays) {
      if (s.start > day || s.end < day) continue;
      touching.push(s);
      if (s.start === day) {
        if (before.has(s.line)) changes.push(s);
        else incoming.push(s);
      }
      if (s.end === day && !after.has(s.line)) outgoing.push(s);
      if (s.end === day) continue;
      if (!s.room) {
        missing.push(s);
        demand.set(s.type, (demand.get(s.type) || 0) + 1);
      } else if (units.get(s.room)?.kind === "internal")
        assigned.set(s.room, { ...item, stays: [s] });
    }
    if (incoming.length) {
      jobs.in.push({ ...item, stays: incoming });
      if (!b.printed) jobs.print.push({ ...item, stays: incoming });
    }
    if (outgoing.length) jobs.out.push({ ...item, stays: outgoing });
    if (changes.length) jobs.move.push({ ...item, stays: changes });
    if (missing.length) jobs.wait.push({ ...item, stays: missing });
    if (item.amount) {
      jobs.due.push({ ...item, stays: touching });
      balance += item.amount;
      awaiting += item.pending;
    }
  }
  const byTime = (a: WorkItem, b: WorkItem) =>
    compare(a.order.arrival || "99", b.order.arrival || "99") ||
    natural.compare(a.order.id, b.order.id);
  for (const k of ["in", "out", "wait", "print", "move"] as const)
    jobs[k].sort(byTime);
  jobs.due.sort((a, b) => b.amount - a.amount || byTime(a, b));
  jobs.host.sort((a, b) => b.amount - a.amount || byTime(a, b));
  const free: Unit[] = [];
  for (const unit of pool) {
    const item = assigned.get(unit.id);
    if (!item) free.push(unit);
    else jobs.used.push(item);
  }
  const mix = kinds.map((kind) => {
    const capacity = pool.filter((r) => r.type === kind).length;
    const open = free.filter((r) => r.type === kind).length,
      waiting = demand.get(kind) || 0;
    return {
      kind,
      capacity,
      occupied: capacity - open,
      open,
      waiting,
      left: open - waiting,
    };
  });
  const sellable = mix.reduce((s, m) => s + Math.max(m.left, 0), 0);
  const shortage = mix.reduce((s, m) => s + Math.max(-m.left, 0), 0);
  const count = pool.length,
    used = count - free.length;
  const percent = count
    ? ((used * 100) / count).toLocaleString("vi-VN", {
        maximumFractionDigits: 1,
      }) + "%"
    : "—";
  return {
    day,
    units,
    partners,
    jobs,
    free,
    mix,
    count,
    used,
    percent,
    sellable,
    shortage,
    balance,
    awaiting,
    owed,
    settle,
  };
}
export type Snapshot = ReturnType<typeof operations>;
