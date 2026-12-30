import type { Board } from "../model";
import { active } from "../../schedule";
import { roomBranch, normCode, type Branch } from "../branches";
import { isSnapshot, type FullSnapshot } from "./fullSync";

const clean = (s: string) =>
  String(s || "")
    .normalize("NFC")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
const channel = (s: string) => clean(s).replace(/^booking\.com$/, "booking");
const code = (s: string) => clean(s).toUpperCase();
const queued: Record<string, string> = {
  "chờ xếp - studio": "Studio",
  "chờ xếp - studio sofabed": "Studio sofa",
  "chờ xếp - studio sofa": "Studio sofa",
  "chờ xếp - 2pn": "2PN",
  "chờ xếp - 3pn": "3PN",
};
export function owners75a(
  b: Board,
  rem: FullSnapshot,
  ref: FullSnapshot,
  today: string,
) {
  if (
    !isSnapshot(rem) ||
    !isSnapshot(ref) ||
    rem.branch !== "rem" ||
    ref.branch !== "refined"
  )
    throw Error("Cần đọc lại cả hai lịch Noburi trong 5 phút.");
  const all = [rem, ref].flatMap((s) =>
    s.items.map((r) => ({ r, branch: s.branch as Branch })),
  );
  return b.orders
    .filter(
      (o) =>
        active(o) &&
        o.noburi &&
        !o.branch &&
        o.stays.some((s) => s.end > today),
    )
    .map((o) => {
      const a = o.noburi!,
        t = o.stays[0];
      const hits = all.filter(
        ({ r }) =>
          r.key === a.key ||
          r.id === a.id ||
          (!!a.code &&
            code(r.code) === code(a.code) &&
            channel(r.channel) === channel(a.channel)),
      );
      const item = {
        id: o.id,
        code: a.code,
        start: t.start,
        end: t.end,
        type: t.type,
      };
      const blocked = (reason: string) => ({ ...item, branch: null, reason });
      if (hits.length !== 1)
        return blocked(
          hits.length
            ? "Trùng định danh, cần kiểm tra"
            : "Không thấy đơn ở hai lịch",
        );
      const { r, branch } = hits[0];
      if (
        !a.key ||
        !a.code ||
        !a.id ||
        r.key !== a.key ||
        r.id !== a.id ||
        code(a.code) !== code(r.code) ||
        !a.channel ||
        channel(a.channel) !== channel(r.channel)
      )
        return blocked("Chưa khớp ID, khóa, kênh và mã OTA");
      if (
        b.orders.some(
          (x) =>
            x.id !== o.id &&
            active(x) &&
            x.noburi &&
            (x.noburi.key === a.key ||
              x.noburi.id === a.id ||
              (code(x.noburi.code) === code(a.code) &&
                channel(x.noburi.channel) === channel(a.channel))),
        )
      )
        return blocked("Trùng đơn trong PMS");
      if (
        o.stays.length !== 1 ||
        r.status !== "ACTIVE" ||
        o.locked ||
        r.protected ||
        r.importBlocked ||
        o.paid ||
        t.cost ||
        t.sent ||
        b.receipts.some((x) => x.order === o.id) ||
        b.payments.some((x) => x.order === o.id) ||
        b.hostPays.some((x) => x.parts.some((y) => y.orderId === o.id))
      )
        return blocked("Kiểm tra lưu trú, khóa hoặc tài chính");
      if (
        r.start !== t.start ||
        r.end !== t.end ||
        !clean(r.name) ||
        clean(r.name) !== clean(o.name) ||
        r.gross !== o.gross ||
        !(r.gross > 0) ||
        r.otaCollect !== (o.collectBy === "ota")
      )
        return blocked("Khác ngày, khách hoặc tiền");
      const unit = b.rooms.find((u) => u.id === t.room);
      if (
        t.room &&
        (!unit ||
          unit.kind !== "internal" ||
          roomBranch(unit) !== branch ||
          unit.type !== t.type)
      )
        return blocked("Căn khác chủ hoặc hạng");
      if (
        queued[clean(r.room)] !== t.type &&
        !(unit && normCode(unit.code) === normCode(r.room))
      )
        return blocked("Cần so lại hạng hoặc mã căn");
      return { ...item, branch, reason: "Khớp duy nhất" };
    });
}
