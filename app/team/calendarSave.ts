import type {State} from "./model";
import type {Order} from "../schedule";

// A revision may change for unrelated bookings, accounting or OTA imports.
// Never replay an edit on top of a changed/deleted order or a different user/day.
export function checkCalendarRetry(base:State, latest:State, changes:Order[]) {
  if (latest.today !== base.today || JSON.stringify(latest.me) !== JSON.stringify(base.me))
    return "Ngày hoặc quyền truy cập đã đổi. Kiểm tra lại trước khi lưu.";
  const original = new Map(base.board.orders.map(o=>[o.id,o]));
  const current = new Map(latest.board.orders.map(o=>[o.id,o]));
  if (changes.some(o=>JSON.stringify(original.get(o.id))!==JSON.stringify(current.get(o.id))))
    return "Đơn này vừa được thay đổi ở nơi khác. Kiểm tra bản mới trước khi xếp lại.";
  return "";
}
