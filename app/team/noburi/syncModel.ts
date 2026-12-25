import type {Order,Unit} from "../../schedule";
import {validate} from "../../schedule";
import {normCode,roomBranch,orderBranch} from "../branches";
export type Remote={id:number;key:string;room:string;start:string;end:string;status:string;protected:boolean};
export type Snapshot={items:Remote[];excluded:number;other:number;pages:number;at:number};
export const date=(s:string)=>/^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const pendingRoom=/^chờ xếp\s*-/i;
export function compare(o:Order,r:Remote,orders:Order[],rooms:Unit[],today:string){
 const s=o.stays[0], local=rooms.find(x=>x.id===s?.room);
 const target=rooms.filter(x=>x.kind==="internal"&&roomBranch(x)==="refined"&&normCode(x.code)===normCode(r.room));
 const unassigned=pendingRoom.test(r.room);
 const same=!!s&&o.stays.length===1&&s.start===r.start&&s.end===r.end&&((unassigned&&!s.room)||(target.length===1&&s.room===target[0].id));
 const result={same,local:local?.code||"Chờ xếp",reason:"",next:null as Order|null};
 const fail=(reason:string)=>({...result,reason});
 if(r.status!=="ACTIVE")return fail("Nguồn không hoạt động; không tự hủy.");
 if(same)return result;
 if(o.localAssignment)return fail("Giữ căn do REM xếp; kiểm tra khác biệt nguồn.");
 if(orderBranch(o,rooms)!=="refined"||o.noburi?.id!==r.id||o.noburi?.key!==r.key)return fail("Chưa khớp cả hai ID.");
 if(o.locked||!["Đã xác nhận","Chưa xác nhận","Cần xử lý"].includes(o.status)||!s||o.stays.length!==1||s.cost||s.sent||r.protected||local?.kind==="external")return fail("Đơn đang được bảo vệ, chặng Host hoặc nhiều chặng.");
 if(!date(r.start)||!date(r.end)||r.start<today||s.start<today||r.end<=r.start||Date.parse(r.end)-Date.parse(r.start)>730*86400000)return fail("Ngày không hợp lệ hoặc đã qua.");
 if(unassigned)return fail("Noburi chưa xếp căn; giữ lịch REM, không tự gỡ căn.");
 if(target.length!==1||!target[0].active||target[0].maintenance)return fail("Mã căn ngoài 7 căn / trùng mã / ngừng hoạt động.");
 // Keep room master unchanged. Stay type follows actual target to satisfy PMS invariant.
 const next={...o,stays:[{...s,room:target[0].id,type:target[0].type,start:r.start,end:r.end}]};
 const err=validate(orders.map(x=>x.id===o.id?next:x),rooms);
 if(err)return fail(err);
 return {...result,next};
}
export function linked(orders:Order[],r:Remote){
 const matches=orders.filter(o=>o.noburi?.id===r.id||o.noburi?.key===r.key);
 return matches.length===1&&matches[0].noburi?.id===r.id&&matches[0].noburi?.key===r.key?matches[0]:null;
}
