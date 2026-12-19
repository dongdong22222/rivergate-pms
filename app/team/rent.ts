import type { Room, Board } from "./model";
import type { Lease } from "../Lease";
import { kinds } from "../schedule";
export type Bill = Board["books"][string][string] & {
  owner?: string;
  phone?: string;
  history?: {
    index: number;
    amount: string;
    was: string;
    date: string;
    by: string;
    stamp: string;
    reason: string;
  }[];
};
export const charges = [
  "Thuê nhà",
  "Phí quản lý",
  "Internet",
  "Điện",
  "Nước",
  "Sửa chữa",
  "Khác",
];
export const keyOf = (s: string) =>
  s
    .trim()
    .toUpperCase()
    .replace(/^([AB])0+(?=\d)/, "$1")
    .replace(/\.0+(?=\d)/, ".");
export const norm = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
export function dayIn(m: string, day: string | undefined) {
  if (!day) return "";
  const last = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate();
  return m + "-" + String(Math.min(last, +day)).padStart(2, "0");
}
export function applies(r: Room, m: string) {
  return (
    r.kind === "internal" &&
    (r.active || r.maintenance) &&
    (!r.lease?.start || r.lease.start.slice(0, 7) <= m) &&
    (!r.lease?.end || r.lease.end.slice(0, 7) >= m)
  );
}
export function makeBill(r: Room): Bill {
  const l = r.lease;
  return {
    amounts: [
      String(r.monthlyRent || ""),
      l?.management || "",
      l?.internet || "",
      "",
      "",
      "",
      "",
    ],
    paid: charges.map(() => ""),
    due: l?.due || "",
    note: "",
    owner: l?.owner || "",
    phone: l?.phone || "",
  };
}
export const billing = (r: Room, b: Bill): Bill => ({
  ...b,
  owner: b.owner ?? r.lease?.owner ?? "",
  phone: b.phone ?? r.lease?.phone ?? "",
});
export const ownerKey = (r: Room, b: Bill) =>
  b.owner?.trim()
    ? b.owner.trim().replace(/\s+/g, " ").toLowerCase() +
      "|" +
      (b.phone || "").replace(/\D/g, "")
    : "?" + r.id;
export const status = (r: Room) =>
  r.maintenance ? "Bảo trì" : r.active ? "Kinh doanh" : "Đã trả nhà";
export const validDate = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
export const validDay = (v: string) =>
  v === "" || /^([1-9]|[12]\d|3[01])$/.test(v);
export const amountOK = (v: string) =>
  typeof v === "string" && /^\d{0,12}$/.test(v);
export const leaseKeys = [
  "owner",
  "phone",
  "start",
  "end",
  "due",
  "deposit",
  "returned",
  "management",
  "internet",
  "block",
  "floor",
] as const;
export function problem(r: Room) {
  if (!/^[AB]\d{1,3}\.\d{1,3}$/.test(r.code) || !kinds.includes(r.type))
    return "Kiểm tra mã và loại căn.";
  if (typeof r.monthlyRent !== "number" || !amountOK(String(r.monthlyRent)))
    return "Tiền thuê phải là số nguyên từ 0 đến 999.999.999.999.";
  if (
    typeof r.note !== "string" ||
    r.note.length > 1000 ||
    typeof r.active !== "boolean" ||
    typeof r.maintenance !== "boolean" ||
    (r.maintenance && r.active)
  )
    return "Trạng thái hoặc ghi chú không hợp lệ.";
  const l = r.lease || {};
  for (const k of Object.keys(l) as (keyof Lease)[])
    if (
      !leaseKeys.includes(k) ||
      typeof l[k] !== "string" ||
      (l[k] || "").length > 180
    )
      return "Kiểm tra thông tin hợp đồng.";
  if (
    (l.start && !validDate(l.start)) ||
    (l.end && !validDate(l.end)) ||
    (l.start && l.end && l.start > l.end)
  )
    return "Kiểm tra ngày bắt đầu và kết thúc.";
  if (!validDay(l.due ?? "") || (r.monthlyRent > 0 && !l.due))
    return "Nhập ngày trả tiền thuê từ 1 đến 31.";
  for (const v of [l.management, l.internet, l.deposit, l.returned])
    if (!amountOK(v ?? "")) return "Các khoản tiền phải là số nguyên không âm.";
  if (Number(l.returned || 0) > Number(l.deposit || 0))
    return "Cọc nhận lại vượt cọc đã giao.";
  return "";
}
export const columns = [
  "Mã căn",
  "Chủ nhà",
  "Điện thoại",
  "Tiền thuê",
  "Ngày trả",
  "Phí quản lý",
  "Internet",
  "Cọc đã giao",
  "Cọc nhận lại",
  "Bắt đầu",
  "Kết thúc",
];
function readDate(v: string) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(v);
  return m
    ? m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0")
    : v;
}
export function fromExcel(text: string, rooms: Room[]) {
  const errors: string[] = [],
    edits: Room[] = [],
    used = new Set<string>();
  text.split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim()) return;
    const a = raw.split("\t").map((c) => c.trim()),
      key = keyOf(a[0]);
    if (i === 0 && norm(a[0]) === "ma can") {
      if (a.some((key, j) => key && norm(key) !== norm(columns[j] || "")))
        errors.push("Tiêu đề cột chưa đúng thứ tự mẫu.");
      return;
    }
    const fail = (s: string) => {
      errors.push("Dòng " + (i + 1) + " · " + a[0] + " · " + s);
    };
    const old = rooms.find(
      (r) => r.kind === "internal" && keyOf(r.code) === key,
    );
    if (!old) return fail("Mã căn nội bộ chưa có.");
    if (used.has(key)) return fail("Mã bị lặp.");
    used.add(key);
    if (a.length > 11 && a.slice(11).some(Boolean)) return fail("Thừa cột.");
    if (!a.slice(1).some(Boolean)) return;
    const l = { ...old.lease };
    const r = {
      ...old,
      maintenance: !!old.maintenance,
      lease: l,
      note: old.note || "",
    };
    if (a[1]) l.owner = a[1];
    if (a[2]) l.phone = a[2].replace(/^'/, "");
    if (a[4]) l.due = a[4].replace(/^0+(?=\d)/, "");
    if (a[9]) l.start = readDate(a[9]);
    if (a[10]) l.end = readDate(a[10]);
    for (const [i, k] of [
      [3, "rent"],
      [5, "management"],
      [6, "internet"],
      [7, "deposit"],
      [8, "returned"],
    ] as const) {
      if (!a[i]) continue;
      if (!/^(?:\d+|\d{1,3}(?:[. ]\d{3})+)$/.test(a[i]))
        return fail("Kiểm tra " + columns[i] + ".");
      const v = a[i].replace(/[. ]/g, "");
      if (k === "rent") r.monthlyRent = Number(v);
      else l[k] = v;
    }
    const msg = problem(r);
    if (msg) return fail(msg);
    if (
      r.monthlyRent !== old.monthlyRent ||
      leaseKeys.some((k) => (old.lease?.[k] || "") !== (l[k] || ""))
    )
      edits.push(r);
  });
  return { errors, edits };
}
