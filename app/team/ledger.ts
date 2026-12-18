import type { Receipt } from "../Cash";
export type Income = Receipt & {
  collectorId?: string;
  ref?: string;
  hasImage?: boolean;
  reviewerId?: string;
};
export const categories = [
  "Vật tư",
  "Đi lại",
  "Sửa chữa phát sinh",
  "Dịch vụ khách",
  "Ứng chi vận hành",
  "Khác",
];
export const methods = [
  "Tiền mặt VND",
  "Chuyển khoản",
  "POS",
  "Tiền mặt USD",
  "OTA thu hộ",
  "Khác",
];
export type Payment = Income & {
  payee: string;
  category: string;
  roomId: string;
};
export type Entry = {
  out: boolean;
  r: Income;
  who: string;
  label: string;
  room: string;
};
export type Line = {
  key: string;
  usd: boolean;
  incoming: number;
  outgoing: number;
  expected: number;
  count: number;
};
export type Closing = {
  id: string;
  day: string;
  stamp: string;
  by: string;
  userId: string;
  note: string;
  kind: "close" | "reopen";
  rev: number;
  lines: (Line & { actual: number })[];
};
const vn = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
export const vnDay = (stamp?: string) =>
  vn.format(stamp ? new Date(stamp) : new Date());
export const dateLabel = (day: string) => day.split("-").reverse().join("/");
export const vnd = (x: number) => x.toLocaleString("vi-VN") + " đ";
export const unit = (n: number, usd: boolean) =>
  usd
    ? (n / 100).toLocaleString("vi-VN", { minimumFractionDigits: 2 }) + " USD"
    : vnd(n);
export const gross = (r: Income) => r.amount + (r.fee || 0);
export const channel = (r: Income) =>
  r.method === "Chuyển khoản" ? "CK · " + (r.account || "Chưa rõ") : r.method;
export const closeFor = (events: Closing[], d: string) =>
  events.filter((e) => e.day === d).sort((a, b) => b.rev - a.rev)[0];
export const approved = (r: Income) => r.status === "Đã duyệt";
export const waiting = (r: Income) => r.status === "Chờ duyệt";
export function journal(receipts: Income[], payments: Payment[], d: string) {
  const ins = receipts.filter((r) => vnDay(r.stamp) === d),
    outs = payments.filter((r) => vnDay(r.stamp) === d);
  const totals = new Map<string, Line>();
  let incoming = 0,
    outgoing = 0,
    ota = 0,
    fees = 0,
    base = 0,
    other = 0,
    pending = 0,
    rejected = 0;
  for (const [isExpense, list] of [
    [false, ins],
    [true, outs],
  ] as const) {
    for (const r of list) {
      if (waiting(r)) {
        pending++;
        continue;
      }
      if (!approved(r)) {
        rejected++;
        continue;
      }
      if (!isExpense) base += r.amount;
      if (r.method === "OTA thu hộ") {
        ota += r.amount;
        continue;
      }
      if (r.method === "Khác") {
        other += r.amount;
        continue;
      }
      const key = channel(r),
        usd = r.method === "Tiền mặt USD";
      const line = totals.get(key) ?? {
        key,
        usd,
        count: 0,
        incoming: 0,
        outgoing: 0,
        expected: 0,
      };
      const amount = usd ? Math.round((r.usd || 0) * 100) : gross(r);
      if (isExpense) {
        outgoing += r.amount;
        line.outgoing += amount;
      } else {
        incoming += gross(r);
        fees += r.fee || 0;
        line.incoming += amount;
      }
      line.expected = line.incoming - line.outgoing;
      line.count++;
      totals.set(key, line);
    }
  }
  return {
    ins,
    outs,
    lines: Array.from(totals.values()).sort((a, b) =>
      a.key < b.key ? -1 : a.key > b.key ? 1 : 0,
    ),
    incoming,
    outgoing,
    ota,
    other,
    fees,
    base,
    pending,
    rejected,
  };
}

export const pending = (rows: Income[], id: string) =>
  rows.reduce((n, r) => n + (r.order === id && waiting(r) ? r.amount : 0), 0);
