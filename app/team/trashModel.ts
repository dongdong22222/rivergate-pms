import type { Board } from "./model";
import type { Order } from "../schedule";
import { orderBranch, crossOrder, type Branch } from "./branches";
import { closeFor, vnDay } from "./ledger";
import { trail } from "./smart/payment";
import { records } from "./stay/record";
export type TrashMark={by:string;userId:string;at:string;reason:string;branch:Branch;confirmStay?:true;confirmFinance?:true};
export type TrashOrder=Order & {testTrash?:TrashMark;otaCode?:unknown};
export type TrashRow={id:string;name:string;branch:Branch;source:string;status:string;gross:number;paid:number;dates:string;rooms:string;receiptCount:number;paymentCount:number;finance:boolean;stayHistory:number;stayTest:boolean;hostCost:number;reason:string;mark?:TrashMark};
export type Row={kind:string;k:string;body:unknown};
export const marked=(o:TrashOrder)=>!!o.testTrash;
// Do not infer a test booking from the price or guest name. An Admin must explicitly select it.
export function blocked(b:Board,o:TrashOrder):string{
 if(o.noburi||o.otaCode||/\bOTA\s+CODE\s*:/i.test(o.note||""))return "Đơn liên kết OTA được bảo vệ.";
 if(crossOrder(o,b.rooms))return "Đơn giao chi nhánh cần đối chiếu riêng.";
 if(o.stays.some(s=>s.sent)||b.hostPays.some(x=>x.parts.some(p=>p.orderId===o.id||o.stays.some(s=>s.id===p.stayId))))return "Có tiền hoặc phiếu Host đã phát sinh; cần đối chiếu riêng.";
 const rows=[...b.receipts,...b.payments].filter(r=>r.order===o.id);
 try{
  const dates=[...rows.map(r=>vnDay(r.stamp)),...trail(o).map(r=>vnDay(r.at))];
  if(dates.some(d=>closeFor(b.closings,d)?.kind==="close"))return "Có giao dịch ngày đã chốt quỹ; cần mở lại và đối chiếu trước.";
 }catch{return "Ngày giao dịch không hợp lệ."}
 return "";
}
export function summary(b:Board,o:TrashOrder):TrashRow{
 const receipts=b.receipts.filter(r=>r.order===o.id),payments=b.payments.filter(r=>r.order===o.id);
 const stayHistory=records(o).length,stayTest=!!stayHistory||["Đã check-in","Đã check-out"].includes(o.status),hostCost=o.stays.reduce((sum,s)=>sum+s.cost,0);
 return {id:o.id,name:o.name,branch:o.testTrash?.branch||orderBranch(o,b.rooms),source:o.source,status:o.status,gross:o.gross,paid:o.paid,
 dates:o.stays.map(s=>s.start+" → "+s.end).join("; "),rooms:o.stays.map(s=>b.rooms.find(r=>r.id===s.room)?.code||"Chờ xếp").join(", "),
 receiptCount:receipts.length,paymentCount:payments.length,finance:!!(o.paid||receipts.length||payments.length||trail(o).length||hostCost),stayHistory,stayTest,hostCost,reason:blocked(b,o),mark:o.testTrash};
}
export function original(o:TrashOrder):Order{const {testTrash,...rest}=o;return rest}
