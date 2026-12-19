import { active, nights, type Stay, type Order } from "../schedule";
import type { Board, Host, Room, HostPay } from "./model";
export type HostLine = {
  stay: Stay;
  order: Order;
  host: Host;
  unit: Room;
  gross: number;
  due: number;
  legacy: number;
};
export const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
export function hostLedger(board: Board) {
  const rooms = new Map(
    board.rooms.filter((r) => r.kind === "external").map((r) => [r.id, r]),
  );
  const people = new Map(board.hosts.map((h) => [h.id, h]));
  const payments = [...board.hostPays].sort((a, b) => b.rev - a.rev);
  const trace = new Map<string, number>();
  for (const pay of payments)
    if (!pay.voided)
      for (const p of pay.parts)
        trace.set(p.stayId, (trace.get(p.stayId) || 0) + p.amount);
  const lines: HostLine[] = [];
  for (const order of board.orders) {
    if (!active(order) || !order.stays.some((s) => rooms.has(s.room))) continue;
    // Match the dashboard's integer allocation, including nights in internal rooms.
    const stays = [...order.stays].sort(
      (a, b) => cmp(a.start, b.start) || a.line - b.line || cmp(a.id, b.id),
    );
    const total = stays.reduce((sum, s) => sum + nights(s.start, s.end), 0);
    if (total <= 0) continue;
    let extra = order.gross % total;
    for (const stay of stays) {
      const count = nights(stay.start, stay.end),
        bonus = Math.min(count, extra);
      extra -= bonus;
      const unit = rooms.get(stay.room),
        host = unit && people.get(unit.hostId);
      if (!unit || !host) continue;
      lines.push({
        order,
        stay,
        unit,
        host,
        gross: Math.floor(order.gross / total) * count + bonus,
        due: stay.cost - stay.sent,
        legacy: stay.sent - (trace.get(stay.id) || 0),
      });
    }
  }
  lines.sort(
    (a, b) =>
      cmp(a.stay.start, b.stay.start) ||
      cmp(a.order.id, b.order.id) ||
      cmp(a.stay.id, b.stay.id),
  );
  return {
    payments,
    lines,
    units: [...rooms.values()].sort((a, b) =>
      a.code.localeCompare(b.code, "vi", { numeric: true }),
    ),
    partners: [...board.hosts].sort((a, b) =>
      a.name.localeCompare(b.name, "vi"),
    ),
  };
}
export function sums(lines: HostLine[]) {
  const out = { cost: 0, sent: 0, due: 0, margin: 0, gross: 0, open: 0 };
  for (const x of lines) {
    out.cost += x.stay.cost;
    out.sent += x.stay.sent;
    out.due += x.due;
    out.gross += x.gross;
    out.margin += x.gross - x.stay.cost;
    if (x.due > 0) out.open++;
  }
  return out;
}
export function distribute(lines: HostLine[], value: number) {
  const parts = new Map<string, number>();
  for (const x of lines) {
    const n = Math.min(value, x.due);
    parts.set(x.stay.id, n);
    value -= n;
  }
  return parts;
}
export const payCode = (p: HostPay) => "HT" + String(p.rev).padStart(5, "0");
