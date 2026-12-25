import type { Order, Unit } from "../schedule";
import type { Income, Payment, Closing } from "./ledger";
import type { Books } from "../Monthly";
import type { Lease } from "../Lease";
import type { Bank, Receive } from "./qr/transfer";
export type Room = Unit & {
  ownerBank?: Bank | null;
  lease?: Lease;
  monthlyRent: number;
  property: string;
  note: string;
};
export type Host = { id: string; name: string; phone: string; note: string };
export type Board = {
  orderHighWater?: number;
  salesChannels?: import("./salesChannels").SalesChannel[];
  rooms: Room[];
  hosts: Host[];
  hostPays: HostPay[];
  orders: Order[];
  receipts: Income[];
  payments: Payment[];
  closings: Closing[];
  accounts: string[];
  qrAccounts?: Receive[];
  books: Books;
};
export const labels = {
  booking: "Tạo và sửa đơn",
  price: "Sửa giá bán",
  assign: "Xếp căn",
  status: "Check-in/out",
  host: "Thêm Host, căn đối tác và nhập giá thuê",
  settle: "Xem nợ và trả Host",
  collect: "Lập phiếu thu và chi",
  approve: "Duyệt thu chi và chốt ngày",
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
  today: string;
  closed: boolean;
  testTrash?: import("./trashModel").TrashRow[];
};

export type HostAllocation = {
  stayId: string;
  orderId: string;
  code: string;
  start: string;
  end: string;
  amount: number;
};
export type HostPay = {
  id: string;
  hostId: string;
  hostName: string;
  rev: number;
  stamp: string;
  day: string;
  by: string;
  userId: string;
  method: string;
  note: string;
  amount: number;
  parts: HostAllocation[];
  voided?: { by: string; userId: string; stamp: string; reason: string };
};
