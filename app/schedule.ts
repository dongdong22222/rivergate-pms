export const kinds = ["Studio", "Studio sofa", "2PN", "3PN"];
export type Unit = {
  id: string;
  code: string;
  kind: string;
  hostId: string;
  type: string;
  active: boolean;
  maintenance?: boolean;
};
export type Stay = {
  id: string;
  line: number;
  type: string;
  start: string;
  end: string;
  room: string;
  cost: number;
  sent: number;
};
export type Order = {
  branch?: "rem" | "refined";
  /** Server-managed marker: local room assignment takes precedence over source sync. */
  localAssignment?: true;
  /** Client-side occupancy projection only; never saved. */
  sharedHostBlock?: "rem" | "refined";
  branchProjection?: true;
  collectBy?: "hotel" | "ota";
  noburi?: { id: number; key: string; code: string; channel: string; signature: string; auto?: boolean; createdAt?: string };
  id: string;
  name: string;
  phone: string;
  guests: number;
  source: string;
  gross: number;
  paid: number;
  arrival: string;
  note: string;
  printed: boolean;
  locked: boolean;
  status: string;
  stays: Stay[];
};
export const uid = () => crypto.randomUUID();
export const add = (d: string, n: number) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
export const nights = (a: string, b: string) =>
  (Date.parse(b) - Date.parse(a)) / 86400000;
export const overlap = (a: Stay, b: Stay) => a.start < b.end && b.start < a.end;
export const active = (b: Order) => b.status !== "Đã hủy";
export const empty = (s: Stay) => ({ ...s, room: "", cost: 0, sent: 0 });
export function validate(list: Order[], rooms: Unit[]) {
  const occupied: Stay[] = [];
  for (const b of list.filter(active)) {
    if (
      !b.name.trim() ||
      !b.source.trim() ||
      !Number.isSafeInteger(b.guests) ||
      (b.guests < 1 && !(b.guests === 0 && b.noburi))
    )
      return "Kiểm tra tên khách, nguồn và số khách.";
    if (b.noburi && !b.guests && (b.status === "Đã check-in" || b.status === "Đã check-out"))
      return "Mở đơn và nhập số khách trước khi nhận hoặc trả căn.";
    if (b.paid > b.gross) return "Đã thu vượt tổng Gross.";
    for (const s of b.stays) {
      if (!s.start || !s.end || !(nights(s.start, s.end) > 0))
        return "Ngày đi phải sau ngày đến.";
      if (
        [b.gross, b.paid, s.cost, s.sent].some(
          (n) => !Number.isSafeInteger(n) || n < 0,
        ) ||
        s.sent > s.cost
      )
        return "Kiểm tra số tiền và khoản đã trả Host.";
      const r = rooms.find((x) => x.id === s.room);
      if (s.room && (!r || (r.type !== s.type && (r.kind !== "internal" || !kinds.includes(s.type) || !kinds.includes(r.type))))) return "Căn không tồn tại hoặc hạng căn không hợp lệ.";
      if (r?.kind === "external" && (!r.hostId || !s.cost))
        return "Chọn căn có Host và nhập tổng giá thuê chặng.";
      if (r?.kind !== "external" && (s.cost || s.sent))
        return "Chỉ căn Host mới có giá thuê ngoài.";
      if (s.room && occupied.some((t) => t.room === s.room && overlap(t, s)))
        return "Trùng lịch. Hãy chọn căn khác.";
      if (s.room) occupied.push(s);
      const line = b.stays
        .filter((t) => t.line === s.line)
        .sort((a, c) => a.start.localeCompare(c.start));
      const i = line.indexOf(s);
      if (i && line[i - 1].end !== s.start)
        return "Các chặng cùng căn phải nối tiếp nhau.";
    }
  }
  return "";
}
export function stock(list: Order[], rooms: Unit[], day: string) {
  return kinds.map(
    (type) =>
      rooms.filter(
        (r) =>
          r.active &&
          !r.maintenance &&
          r.kind === "internal" &&
          r.type === type,
      ).length -
      list
        .filter(active)
        .flatMap((b) => b.stays)
        .filter(
          (s) =>
            (!s.room ? s.type === type : true) &&
            s.start <= day &&
            day < s.end &&
            (!s.room ||
              rooms.some(
                (r) =>
                  r.id === s.room && r.type === type &&
                  r.kind === "internal" &&
                  r.active &&
                  !r.maintenance,
              )),
        ).length,
  );
}
