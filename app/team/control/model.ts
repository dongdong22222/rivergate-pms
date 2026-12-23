import {orderBranch,roomBranch,type Branch} from "../branches";
import type {Board} from "../model";
import {calculate,cost,profit,occupancy as financeOccupancy} from "../insights";
import {generate,occupancy,type Policy,type Market} from "../rates/autopilotModel";
import {dateAdd,PRICE_ROOMS,type PriceRoom} from "../rates/priceModel";
import {expectedNet} from "../rates/commission";
import {bookingPulse} from "../rates/intelligence";

export function branchMetrics(board:Board,day:string){
 const start=day.slice(0,7)+"-01",end=dateAdd(day,1);
 const overall=calculate(board,{start,end},false);
 // Month-to-date incurred revenue from the existing finance engine.
 // Branch attribution is by booking owner; shared costs stay in overall profit.
 const branches=(["rem","refined"] as const).map(branch=>{
  const orders=board.orders.filter(o=>orderBranch(o,board.rooms)===branch);
  const sub=calculate({...board,orders},{start,end},false);
  const days=Array.from({length:7},(_,i)=>{
   const date=dateAdd(day,i);
   const sum=PRICE_ROOMS.reduce((v,r)=>{
    const d=occupancy(board,branch,r,date);return {capacity:v.capacity+d.capacity,assigned:v.assigned+d.assigned,pending:v.pending+d.pending};
   },{capacity:0,assigned:0,pending:0});
   return {date,...sum,available:Math.max(0,sum.capacity-sum.assigned),ratio:sum.capacity?Math.round(sum.assigned*100/sum.capacity):null};
  });
  return {branch,gross:sub.total.gross,orders:sub.orders,internal:board.rooms.filter(r=>r.kind==="internal"&&r.active&&!r.maintenance&&roomBranch(r)===branch).length,days};
 });
 return {start,end,overall:{gross:overall.total.gross,cost:cost(overall.total),profit:profit(overall.total),occupancy:financeOccupancy(overall.total),orders:overall.orders,missing:overall.missing,provisional:overall.provisional},branches};
}
export function pickup(board:Board,branch:Branch,room:PriceRoom,date:string,now:number){
 return bookingPulse(board,branch,room,date,now);
}
export function previewGrid(board:Board,branch:Branch,today:string,p:Policy,m:Market|null,now:number){
 return generate(board,branch,today,p,m,now).map(row=>{
  const d=row.demand,pk=pickup(board,branch,row.room,row.date,now);
  const coverage=pk.total?pk.known/pk.total:0;
  const safe=d.capacity>0&&d.assigned+d.pending<d.capacity;
  const candidate:number|null=safe?row.price:null;let extra=Number(row.reason.match(/booking 24h: \+(\d+) điểm/)?.[1]??0),signal="";
  if(!safe){extra=0;signal=d.capacity?"Đủ sức chứa nội bộ; không đề xuất ghi giá.":"Chưa xác minh tồn/Host; không đề xuất ghi giá.";}
  else if(coverage<.7)signal="Thiếu thời điểm tạo đơn; không dùng tốc độ nhận booking để tăng giá.";
  else signal=row.reason;
  return {id:row.id,room:row.room,date:row.date,capacity:d.capacity,assigned:d.assigned,pending:d.pending,base:row.base,current:row.price,candidate,extra,pickup:pk,basis:row.basis,reason:row.reason,signal,market:row.quote?.price??null,receipt:branch==="refined"&&candidate!==null?expectedNet(candidate):null};
 });
}
