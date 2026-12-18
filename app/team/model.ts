import type { Order, Unit } from "../schedule";
import type { Receipt } from "../Cash";
import type { Books } from "../Monthly";
import type { Lease } from "../Lease";
export type Room = Unit & {
  lease?: Lease;
  monthlyRent: number;
  property: string;
  note: string;
};
export type Host = { id: string; name: string; phone: string; note: string };
export type Board = {
  rooms: Room[];
  hosts: Host[];
  orders: Order[];
  receipts: Receipt[];
  accounts: string[];
  books: Books;
};
export const labels = {
  booking: "Tạo và sửa đơn",
  price: "Sửa giá bán",
  assign: "Xếp căn",
  status: "Check-in/out",
  host: "Thêm Host, căn đối tác và nhập giá thuê",
  settle: "Xem nợ và trả Host",
  collect: "Thu tiền",
  approve: "Duyệt phiếu",
  expenses: "Chi phí và hợp đồng",
  audit: "Nhật ký",
};
export const roles = {
  admin: "Admin",
  staff: "Lễ tân",
  ota: "OTA",
  accountant: "Kế toán",
};
export const defaults = {
  admin: Object.keys(labels),
  staff: ["booking", "price", "assign", "status", "host", "collect"],
  ota: ["booking", "assign"],
  accountant: ["collect", "approve", "settle", "expenses", "audit"],
};
export type Member = {
  user_id: string;
  display_name: string;
  role: keyof typeof roles;
  permissions: string[];
  enabled: boolean;
};
export type State = {
  rev: number;
  me: Member;
  board: Board;
  members: Member[];
  logs: { rev: number; actor: string; action: string; at: string }[];
  snapshot: number;
};
