import {orderBranch,roomBranch,type Branch} from "../branches";
import type {Board} from "../model";
import {calculate,cost,profit,occupancy as financeOccupancy} from "../insights";
import {generate,occupancy,type Policy,type Market} from "../rates/autopilotModel";
import {dateAdd,fromEntry,PRICE_ROOMS,suggestedAmount,type PriceRoom} from "../rates/priceModel";
import {expectedNet} from "../rates/commission";
import {active} from "../../schedule";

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
 const candidates=board.orders.filter(o=>active(o)&&orderBranch(o,board.rooms)===branch&&o.stays.some(s=>s.type===room&&s.start<=date&&date<s.end));
 const known=candidates.flatMap(o=>{
  const t=Date.parse(o.noburi?.createdAt||"");
  return Number.isFinite(t)&&t<=now?[t]:[];
 });
 return {total:candidates.length,known:known.length,h24:known.filter(t=>t>=now-86400000).length,d3:known.filter(t=>t>=now-3*86400000).length,d7:known.filter(t=>t>=now-7*86400000).length};
}
export function previewGrid(board:Board,branch:Branch,today:string,p:Policy,m:Market|null,now:number){
 return generate(board,branch,today,p,m).map(row=>{
  const d=row.demand,pk=pickup(board,branch,row.room,row.date,now),lead=Math.round((Date.parse(row.date)-Date.parse(today))/86400000);
  const coverage=pk.total?pk.known/pk.total:0;
  const safe=d.capacity>0&&d.assigned+d.pending<d.capacity;
  let candidate:number|null=safe?row.price:null,extra=0,signal="";
  if(!safe)signal=d.capacity?"Đủ sức chứa nội bộ; không đề xuất ghi giá.":"Chưa xác minh tồn/Host; không đề xuất ghi giá.";
  else if(candidate!==null&&row.base!==null&&row.pct!==null&&coverage>=.7&&pk.h24>=2&&lead<=14){
   // One bounded extra demand step against the stable base, never compounded.
   // Preserve existing floor and conversion policy. This is a dry-run only.
   const pct=Math.min(p.up,row.pct+5);
   const proposed=suggestedAmount({id:row.id,room:row.room,date:row.date,price:row.base,demand:d,market:row.quote?.price??null,floor:p.floors[row.room]??null},pct,p.down,p.up);
   if(proposed!==null&&proposed>=candidate&&fromEntry(branch,branch==="refined"?"expedia":"planned",proposed)){
    extra=pct-row.pct;candidate=proposed;signal=extra?"Tín hiệu: ít nhất 2 đơn còn hiệu lực mới trong 24h; nâng tối đa 5 điểm % trong biên cấu hình.":"Đã chạm biên giá.";
   }
  }else if(coverage<.7)signal="Thiếu thời điểm tạo đơn; không dùng tốc độ nhận booking để tăng giá.";
  return {id:row.id,room:row.room,date:row.date,capacity:d.capacity,assigned:d.assigned,pending:d.pending,base:row.base,current:row.price,candidate,extra,pickup:pk,basis:row.basis,reason:row.reason,signal,market:row.quote?.price??null,receipt:branch==="refined"&&candidate!==null?expectedNet(candidate):null};
 });
}
