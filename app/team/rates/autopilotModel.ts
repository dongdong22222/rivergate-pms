import type {Board} from "../model";
import {orderBranch,roomBranch,type Branch} from "../branches";
import {active,nights} from "../../schedule";
import {PRICE_ROOMS,amountOK,dateAdd,dateOK,priceKey,fromEntry,suggestedAmount,weekend,type PriceRoom,type Demand} from "./priceModel";
export type Policy={enabled:boolean;market:boolean;down:number;up:number;floors:Partial<Record<PriceRoom,number>>};
export const defaults:Policy={enabled:false,market:false,down:15,up:15,floors:{}};
export type Quote={room:PriceRoom;date:string;price:number;url:string;listing:string};
export type Market={status:string;quotes:Quote[]};
export type Proposal={id:string;room:PriceRoom;date:string;demand:Demand;base:number|null;price:number|null;pct:number|null;basis:string;sample:number;reason:string;quote?:Quote};
export type Run={id:string;branch:Branch;slot:string;started_at:string;finished_at:string|null;status:string;message:string;proposals:Proposal[];market:Market|null};
export function validatePolicy(v:unknown):Policy|null{
 if(!v||typeof v!=="object")return null;
 const x=v as Policy;
 if(typeof x.enabled!=="boolean"||typeof x.market!=="boolean"||!Number.isInteger(x.down)||x.down<0||x.down>30||!Number.isInteger(x.up)||x.up<0||x.up>30||!x.floors||typeof x.floors!=="object"||Array.isArray(x.floors))return null;
 const floors:Policy["floors"]={};
 for(const [r,n] of Object.entries(x.floors)){if(!PRICE_ROOMS.includes(r as PriceRoom)||!amountOK(n))return null;floors[r as PriceRoom]=n}
 return {enabled:x.enabled,market:x.market,down:x.down,up:x.up,floors};
}
export function occupancy(b:Board,branch:Branch,r:PriceRoom,d:string):Demand{
 const ids=new Set(b.rooms.filter(u=>u.active&&!u.maintenance&&u.kind==="internal"&&u.type===r&&roomBranch(u)===branch).map(u=>u.id));
 const assigned=new Set<string>();let pending=0,outside=0;
 for(const o of b.orders.filter(active)){
  const owner=orderBranch(o,b.rooms);
  for(const s of o.stays){
   if(s.type!==r||s.start>d||s.end<=d)continue;
   if(ids.has(s.room))assigned.add(s.room);
   else if(owner===branch){if(!s.room)pending++;else if(b.rooms.some(u=>u.id===s.room&&u.kind==="external"))outside++}
  }
 }
 return {capacity:ids.size,assigned:assigned.size,pending,outside};
}
export function historical(b:Board,branch:Branch,r:PriceRoom,today:string){
 const values:number[]=[];
 for(const o of b.orders){
  if(o.status!=="Đã check-out"||o.stays.length!==1||orderBranch(o,b.rooms)!==branch||!amountOK(o.gross))continue;
  const s=o.stays[0],n=nights(s.start,s.end);
  if(s.type!==r||!dateOK(s.start)||!dateOK(s.end)||s.end>today||s.end<dateAdd(today,-90)||!Number.isInteger(n)||n<=0)continue;
  // Gross recorded in PMS is only a historical reference, not a verified OTA customer rate.
  const p=Math.round(o.gross/n);if(p>=10000&&amountOK(p))values.push(p);
 }
 values.sort((a,b)=>a-b);
 return {count:values.length,median:values.length>=3?Math.round((values[Math.floor((values.length-1)/2)]+values[Math.ceil((values.length-1)/2)])/2):null};
}
export function generate(b:Board,branch:Branch,today:string,p:Policy,market:Market|null):Proposal[]{
 return PRICE_ROOMS.flatMap(room=>{
  const h=historical(b,branch,room,today);
  return Array.from({length:7},(_,i)=>{
   const date=dateAdd(today,i),demand=occupancy(b,branch,room,date);
   const quotes=market?.quotes.filter(q=>q.room===room&&q.date===date).sort((a,b)=>a.price-b.price)||[];
   const quote=quotes[Math.floor(quotes.length/2)];
   const base=h.median??quote?.price??null;
   const basis=h.median!==null?"Gross lịch sử":quote?"AI tìm giá công khai":"Thiếu dữ liệu";
   let pct=0,reason="",price:number|null=null;
   const booked=demand.assigned+demand.pending;
   const ratio=demand.capacity?booked/demand.capacity:null;
   if(!demand.capacity)reason="Chưa có tồn nội bộ; xác nhận nguồn Host và chi phí trước khi bán.";
   else if(booked>=demand.capacity)reason="Đã xếp/chờ đủ sức chứa nội bộ; không tạo giá bán mới.";
   else if(!base)reason="Cần ít nhất 3 đơn hoàn tất có Gross hoặc giá thị trường cùng ngày/hạng.";
   else {
    if(ratio!==null&&ratio<.3)pct=i<=1?-15:i<=3?-10:-5;
    else if(ratio!==null&&ratio<.6)pct=i<=2?-10:-5;
    else if(ratio!==null&&ratio>=.85)pct=15;
    else if(ratio!==null&&ratio>=.7)pct=5;
    if(weekend(date)&&i>1)pct+=5;
    if(quote&&h.median!==null&&quote.price<base*.9)pct-=5;
    if(quote&&h.median!==null&&quote.price>base*1.1)pct+=5;
    pct=Math.max(-p.down,Math.min(p.up,pct));
    price=suggestedAmount({id:priceKey(branch,room,date),room,date,price:base,demand,market:quote?.price??null,floor:p.floors[room]??null},pct,p.down,p.up);
    if(price!==null&&!fromEntry(branch,branch==="refined"?"expedia":"planned",price))price=null;
    reason=price===null?"Giá sàn hoặc quy đổi vượt giới hạn; bỏ qua.":pct<0?"Còn căn, ưu tiên tăng khả năng đặt.":pct>0?"Nhu cầu/giá tham chiếu cao hơn, giữ biên doanh thu.":"Giữ mức tham chiếu.";
   }
   // Host price may be suggested for review only; no automatic transfer.
   if(!demand.capacity&&base){
    const candidate=suggestedAmount({id:priceKey(branch,room,date),room,date,price:base,demand,market:quote?.price??null,floor:p.floors[room]??null},0,p.down,p.up);
    if(candidate!==null&&fromEntry(branch,branch==="refined"?"expedia":"planned",candidate))price=candidate;
   }
   return {id:priceKey(branch,room,date),room,date,demand,base,price,pct:price===null?null:pct,basis,sample:h.count,reason,...(quote?{quote}:{})};
  });
 });
}
