import { type Order, type Stay, uid } from "../../schedule";
export const branch = "Refined Saigon Rivergate";
type Rec = Record<string, unknown>;
const obj = (x: unknown): x is Rec =>
  !!x && typeof x === "object" && !Array.isArray(x);
const clean = (x: unknown) =>
  typeof x === "string" ? x.normalize("NFC").trim().replace(/\s+/g, " ") : "";
const norm = (x: unknown) => clean(x).toLowerCase();
const day = (x: string) =>
  /^20\d\d-\d\d-\d\d$/.test(x) &&
  Number.isFinite(Date.parse(x)) &&
  new Date(x).toISOString().slice(0, 10) === x;
const plain = (x: unknown) => (typeof x === "string" ? x.trim() : "");
const validAmount = (x: unknown) =>
  typeof x === "number" &&
  Number.isSafeInteger(x) &&
  x > 0 &&
  x <= 999999999999;
const rooms = new Map([
  ["chờ xếp - studio", "Studio"],
  ["chờ xếp - studio sofabed", "Studio sofa"],
  ["chờ xếp - studio sofa", "Studio sofa"],
  ["chờ xếp - 2pn", "2PN"],
  ["chờ xếp - 3pn", "3PN"],
]);
export interface Item {
  branch: string;
  channel: string;
  id: number;
  bookingKey: string;
  code: string;
  room: string;
  checkIn: string;
  checkOut: string;
  customerName: string;
  contact: string;
  totalPrice: number;
  otaCollect: boolean | null;
  status: string;
  hold: boolean;
  createdAt?: string;
}
export type Batch = {
  items: Item[];
  deluxe: number;
  other: number;
  invalid: number;
  page: number;
  pages: number;
  total: number;
  size: number;
  prepared?: boolean;
  sourceIds?: string[];
};
export function extract(raw: unknown): Batch {
  if (!obj(raw) || !Array.isArray(raw.bookings) || raw.bookings.length > 5000)
    throw Error("Cần tệp đơn Noburi có danh sách bookings.");
  const meta = obj(raw.pagination) ? raw.pagination : {};
  const n = (x: unknown) =>
    typeof x === "number" && Number.isSafeInteger(x) && x > 0 ? x : 0;
  const batch: Batch = {
    items: [],
    deluxe: 0,
    other: 0,
    invalid: 0,
    page: n(meta.page),
    pages: n(meta.totalPages),
    total: n(meta.total),
    size: raw.bookings.length,
  };
  for (const r of raw.bookings) {
    if (!obj(r) || norm(r.branch) !== norm(branch)) {
      batch.other++;
      continue;
    }
    const room = clean(r.room);
    if (/deluxe/i.test(room)) {
      batch.deluxe++;
      continue;
    }
    const source = norm(r.channel);
    const channel =
      source === "expedia"
        ? "Expedia"
        : ["booking", "booking.com"].includes(source)
          ? "Booking"
          : "";
    if (!channel) {
      batch.other++;
      continue;
    }
    const bookingKey = clean(r.bookingKey).toLowerCase();
    if (
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(bookingKey) ||
      !n(r.id)
    ) {
      batch.invalid++;
      continue;
    }
    const code =
      plain(r.notes).match(
        /^OTA Code:\s*([a-z0-9_-]{4,40})(?:\.|\s|$)/i,
      )?.[1] || clean(r.code);
    const phone = clean(r.contact);
    const blocked = !!(
      r.hold ||
      r.actualCheckIn ||
      r.actualCheckOut ||
      r.deposit ||
      r.paidAmount ||
      r.sepayPaidAmount ||
      r.pancakeOrderId ||
      r.splitDetails ||
      r.isLocked ||
      r.hostOverbook ||
      r.totalOverbook ||
      r.companyCollected === "Done" ||
      (r.paymentLogs &&
        (!Array.isArray(r.paymentLogs) || r.paymentLogs.length)) ||
      (r.collectionStatus &&
        r.collectionStatus !== (r.otaCollect ? "OTA_PENDING" : "PENDING")) ||
      (r.currency && r.currency !== "VND")
    );
    batch.items.push({
      branch,
      id: n(r.id),
      bookingKey,
      channel,
      code: /^[a-z0-9_-]{4,40}$/i.test(code) ? code.toUpperCase() : "",
      customerName: clean(r.customerName).slice(0, 160),
      room: room.slice(0, 90),
      checkIn: plain(r.checkIn).slice(0, 20),
      checkOut: plain(r.checkOut).slice(0, 20),
      status: r.deletedAt ? "DELETED" : clean(r.status).slice(0, 24),
      totalPrice: validAmount(r.totalPrice) ? Number(r.totalPrice) : 0,
      otaCollect: typeof r.otaCollect === "boolean" ? r.otaCollect : null,
      contact: /^\+?[0-9(). -]{7,24}$/.test(phone) ? phone : "",
      hold: blocked,
      createdAt:plain(r.createdAt).slice(0,40),
    });
  }
  return batch;
}
export function pasted(text: string) {
  if (text.length > 12_000_000) throw Error("Tệp quá lớn. Hãy đọc từng trang.");
  const body = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    throw Error(
      "Chưa đọc được tệp. Hãy chọn tệp JSON hoặc Markdown chứa đúng dữ liệu booking.",
    );
  }
  const b = extract(raw);
  if (b.items.length > 2000)
    throw Error("Quá 2.000 dòng. Hãy nhập từng tệp theo trang.");
  // A prefiltered export can carry counters for display only. Never merge records from its header.
  const origin = obj(raw) && obj(raw.filteredFrom) ? raw.filteredFrom : null;
  if (
    origin &&
    origin.branch === branch &&
    !b.pages &&
    b.items.length === b.size
  ) {
    const num = (x: unknown) =>
      typeof x === "number" && Number.isSafeInteger(x) && x >= 0 && x <= 5000
        ? x
        : -1;
    const [page, pages, size, deluxe, other, invalid] = [
      origin.page,
      origin.pages,
      origin.size,
      origin.deluxe,
      origin.other,
      origin.invalid,
    ].map(num);
    if (
      page > 0 &&
      pages >= page &&
      Math.min(deluxe, other, invalid) >= 0 &&
      size === b.size + deluxe + other + invalid
    )
      return {
        ...b,
        page,
        pages,
        size,
        deluxe,
        other,
        invalid,
        prepared: true,
      };
  }
  return b;
}
function sig(r: Item) {
  return JSON.stringify([
    r.room,
    r.checkIn,
    r.checkOut,
    r.totalPrice,
    r.otaCollect,
    r.status,
    r.customerName,
    r.code,
    r.channel,
    r.hold,
  ]);
}
function overlap(o: Order, r: Item) {
  return o.stays.some((s) => s.start < r.checkOut && r.checkIn < s.end);
}
const fold = (x: string) =>
  norm(x)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^\p{L}\p{N}]/gu, "");
const identity = (r: Item) => r.channel + "|" + r.code;
type Flag = "new" | "review" | "known" | "changed" | "skip";
export function inspect(rows: Item[], orders: Order[], today: string) {
  const byId = new Map<number, Order>(),
    byKey = new Map<string, Order>(),
    byCode = new Map<string, Order>();
  for (const o of orders)
    if (o.noburi) {
      byId.set(o.noburi.id, o);
      byKey.set(o.noburi.key, o);
      byCode.set(o.noburi.channel + "|" + o.noburi.code, o);
    }
  const counts = new Map<string, number>();
  const keys = (r: Item) => [
    "i" + r.id,
    "k" + r.bookingKey,
    "c" + identity(r),
    "g" + JSON.stringify([fold(r.customerName), r.checkIn, r.checkOut]),
  ];
  for (const r of rows)
    for (const k of keys(r)) counts.set(k, (counts.get(k) || 0) + 1);
  return rows.map((r) => {
    const type = rooms.get(norm(r.room)) || "";
    const result = (flag: Flag, reason: string) => ({ r, type, flag, reason });
    const old =
      byKey.get(r.bookingKey) || byId.get(r.id) || byCode.get(identity(r));
    if (old) {
      if (
        old.noburi?.signature === sig(r) &&
        old.noburi.key === r.bookingKey &&
        old.noburi.id === r.id
      )
        return result("known", "Đã nhập · " + old.id);
      return result(
        "changed",
        old.id +
          " · " +
          (["CANCELED", "CANCELLED", "DELETED"].includes(r.status)
            ? "Nguồn đã hủy hoặc xóa"
            : "Nguồn thay đổi") +
          " · Kiểm tra lịch",
      );
    }
    if (r.status !== "ACTIVE")
      return result("skip", "Đơn hủy, xóa hoặc không hoạt động");
    if (!type) return result("skip", "Đã xếp căn hoặc chưa khớp hạng");
    if (
      !day(r.checkIn) ||
      !day(r.checkOut) ||
      r.checkOut <= r.checkIn ||
      r.checkOut <= today ||
      Date.parse(r.checkOut) - Date.parse(r.checkIn) > 730 * 86400000
    )
      return result("skip", "Đã qua ngày đi hoặc ngày không hợp lệ");
    if (r.hold)
      return result("skip", "Có thanh toán, khóa hoặc cần xử lý riêng");
    if (
      !r.code ||
      !r.customerName ||
      !validAmount(r.totalPrice) ||
      r.otaCollect === null ||
      (r.channel === "Booking" && r.otaCollect)
    )
      return result("skip", "Cần đối chiếu thông tin gốc");
    const ks = keys(r);
    if (ks.slice(0, 3).some((k) => (counts.get(k) || 0) > 1))
      return result("skip", "Trùng mã hoặc đơn nhiều phòng. Kiểm tra riêng.");
    const manual = orders.find((o) => o.note?.includes(r.code) && !o.noburi);
    if (manual) return result("skip", "Mã có trong ghi chú " + manual.id);
    const likely = orders.find(
      (o) =>
        o.status !== "Đã hủy" &&
        overlap(o, r) &&
        ((!!fold(r.customerName) && fold(o.name) === fold(r.customerName)) ||
          (r.contact && fold(o.phone) === fold(r.contact))),
    );
    const warnings: string[] = [];
    if (likely) warnings.push("Giống " + likely.id);
    if ((counts.get(ks[3]) || 0) > 1)
      warnings.push("Cùng khách và ngày, khác mã");
    if (r.channel === "Expedia" && !r.otaCollect)
      warnings.push("Kiểm tra Gross tại quầy");
    if (r.checkIn < today) warnings.push("Đã qua ngày đến");
    return warnings.length
      ? result("review", warnings.join(" · "))
      : result("new", "Sẵn sàng");
  });
}
export type Choice = {
  key: string;
  guests: number;
  gross: number;
  reviewed: boolean;
};
export function makeOrders(
  input: unknown,
  selected: unknown,
  orders: Order[],
  today: string,
  reserved=0,
) {
  if (
    !Array.isArray(input) ||
    input.length > 2000 ||
    !Array.isArray(selected) ||
    !selected.length ||
    selected.length > 100
  )
    throw Error("Mỗi lần chọn từ 1 đến 100 đơn.");
  const parsed = extract({ bookings: input });
  if (parsed.items.length !== input.length)
    throw Error("Có dòng ngoài phạm vi. Hãy đọc lại.");
  const list = inspect(parsed.items, orders, today);
  const chosen = new Set<string>(),
    out: Order[] = [];
  let seq = orders.reduce(
    (n, o) => Math.max(n, Number(o.id.match(/^RG(\d+)$/)?.[1]) || 0),
    Math.max(orders.length,reserved),
  );
  for (const c of selected) {
    if (!obj(c) || typeof c.key !== "string" || chosen.has(c.key))
      throw Error("Kiểm tra lựa chọn trùng.");
    chosen.add(c.key);
    const found = list.find((x) => x.r.bookingKey === c.key);
    if (
      !found ||
      !(
        found.flag === "new" ||
        (found.flag === "review" && c.reviewed === true)
      )
    )
      throw Error("Có đơn trùng hoặc cần kiểm tra lại.");
    const { r, type } = found;
    const guests = Number(c.guests);
    if (
      !Number.isSafeInteger(guests) ||
      guests < 0 ||
      guests > 999 ||
      c.guests !== guests ||
      !validAmount(c.gross)
    )
      throw Error("Kiểm tra số khách và giá Gross.");
    if (c.gross !== r.totalPrice && c.reviewed !== true)
      throw Error("Xác nhận giá đã sửa.");
    const stay: Stay = {
      id: uid(),
      room: "",
      line: 1,
      type,
      start: r.checkIn,
      end: r.checkOut,
      cost: 0,
      sent: 0,
    };
    out.push({
      id: "RG" + String(++seq).padStart(5, "0"),
      name: r.customerName,
      phone: r.contact,
      guests,
      source: r.channel,
      collectBy: r.otaCollect ? "ota" : "hotel",
      paid: 0,
      gross: Number(c.gross),
      printed: false,
      locked: false,
      arrival: "",
      status: "Đã xác nhận",
      note: "OTA " + r.code,
      stays: [stay],
      noburi: {
        id: r.id,
        key: r.bookingKey,
        code: r.code,
        channel: r.channel,
        signature: sig(r),
      },
    });
  }
  return out;
}
