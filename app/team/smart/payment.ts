import type { Order } from "../../schedule";
export type Channel = "hotel" | "ota";
export type Entry = { received: boolean; by: string; at: string; rev: number };
export type Managed = Order & { collectBy?: Channel; otaTrail?: Entry[] };
export function sourceKey(name: string) {
  const n = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  if (
    /^(expedia|epedia|exp|epx)(com|group|collect|hotelcollect|otacollect)?[0-9]*$/.test(
      n,
    )
  )
    return "Expedia";
  if (/^agoda(com|collect)?[0-9]*$/.test(n)) return "Agoda";
  if (/^airbnb(com|collect)?[0-9]*$/.test(n)) return "Airbnb";
  return "";
}
export function forNew(source: string): Channel | undefined {
  const k = sourceKey(source);
  return k === "Expedia" ? undefined : k ? "ota" : "hotel";
}
export function mode(o: Managed) {
  return o.collectBy;
}
export function ota(o: Managed) {
  return o.collectBy === "ota";
}
export function trail(o: Managed) {
  return o.otaTrail || [];
}
export function received(o: Managed) {
  return !!trail(o).at(-1)?.received;
}
export function dueGuest(o: Managed) {
  return ota(o) ? 0 : Math.max(0, o.gross - o.paid);
}
export function payLabel(o: Managed, waiting = 0) {
  if (ota(o)) return "OTA thu · Không thu khách";
  const available = dueGuest(o) - waiting;
  const label =
    available > 0
      ? "Còn " + available.toLocaleString("vi-VN") + "đ"
      : waiting > 0
        ? "Chờ duyệt"
        : "Đã đủ";
  return (
    (o.collectBy === "hotel" && sourceKey(o.source) === "Expedia"
      ? "Hotel Collect · "
      : "") + label
  );
}
export function protectPayment(
  o: Managed,
  prev: Managed | undefined,
  edit: boolean,
  pending: number,
) {
  // Never trust an incoming settlement record or migrate historical cash implicitly.
  delete o.otaTrail;
  if (prev?.otaTrail) o.otaTrail = prev.otaTrail;
  if (prev && !prev.collectBy) {
    if (o.collectBy !== undefined) return "Đơn cũ giữ nguyên cách thu.";
    return "";
  }
  const fallback = forNew(o.source);
  if (prev && o.source === prev.source && o.collectBy === undefined)
    o.collectBy = prev.collectBy;
  if (o.collectBy === undefined && !prev) o.collectBy = fallback;
  if (
    !o.collectBy ||
    !["hotel", "ota"].includes(o.collectBy) ||
    (sourceKey(o.source) !== "Expedia" && o.collectBy !== fallback)
  )
    return "Kiểm tra nguồn và chọn đúng bên thu tiền.";
  if (prev) {
    const change = prev.collectBy !== o.collectBy || prev.source !== o.source;
    if (change && (!edit || prev.paid > 0 || pending > 0 || received(prev)))
      return "Không thể đổi bên thu khi đã có tiền, có phiếu chờ hoặc thiếu quyền.";
    if (received(prev) && (prev.gross !== o.gross || o.status === "Đã hủy"))
      return "Kế toán cần bỏ dấu nhận OTA trước khi sửa giá hoặc hủy đơn.";
  }
  if (ota(o) && (o.paid || pending))
    return "Kiểm tra khoản đã thu của khách trước khi đổi sang OTA.";
  return "";
}
