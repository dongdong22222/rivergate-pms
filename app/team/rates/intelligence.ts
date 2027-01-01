// Deterministic revenue intelligence. Reads PMS only, no AI call and no customer data leaves this module.
import type {Board} from "../model";
import {orderBranch,roomBranch,type Branch} from "../branches";
import {nights,type Order} from "../../schedule";
import {dateAdd,dateOK,amountOK,weekend,type PriceRoom,PRICE_ROOMS} from "./priceModel";
const confirmed=(o:Order)=>["Đã xác nhận","Đã check-in","Đã check-out"].includes(o.status);
const dayMs=86400000;
const created=(o:Order)=>Date.parse(o.noburi?.createdAt||"");
export function bookingPulse(b:Board,branch:Branch,room:PriceRoom,date:string,now:number){
 const orders=b.orders.filter(o=>confirmed(o)&&orderBranch(o,b.rooms)===branch&&o.stays.some(s=>s.type===room&&s.start<=date&&date<s.end));
 const known=orders.map(created).filter(t=>Number.isFinite(t)&&t<=now);
 return {total:orders.length,known:known.length,h24:known.filter(t=>t>=now-dayMs).length,d3:known.filter(t=>t>=now-3*dayMs).length,d7:known.filter(t=>t>=now-7*dayMs).length};
}
export function pickupPoints(pulse:ReturnType<typeof bookingPulse>,lead:number,ratio:number|null){
 // No acceleration using unknown inventory, sparse timestamps, or far-away dates.
 return ratio!==null&&ratio>=.6&&ratio<1&&lead>=0&&lead<=14&&pulse.total>0&&pulse.known/pulse.total>=.7&&pulse.h24>=2?5:0;
}
type Night={date:string;price:number;created:number};
function history(b:Board,branch:Branch,room:PriceRoom,today:string):Night[]{
 const from=dateAdd(today,-56), result:Night[]=[];
 for(const o of b.orders){
  if(o.status!=="Đã check-out"||orderBranch(o,b.rooms)!==branch||o.stays.length!==1||!amountOK(o.gross))continue;
  const s=o.stays[0],r=b.rooms.find(r=>r.id===s.room);
  if(s.type!==room||r?.kind!=="internal"||roomBranch(r)!==branch||!dateOK(s.start)||!dateOK(s.end)||s.end>today||s.end<=from)continue;
  const n=nights(s.start,s.end),price=Math.round(o.gross/n);
  if(!Number.isInteger(n)||n<=0||price<100000||price>20000000)continue;
  for(let d=s.start<from?from:s.start;d<s.end;d=dateAdd(d,1))result.push({date:d,price,created:created(o)});
 }
 return result;
}
const median=(v:number[])=>{const s=[...v].sort((a,b)=>a-b);return s.length?Math.round((s[Math.floor((s.length-1)/2)]+s[Math.floor(s.length/2)])/2):null};
export function learn(b:Board,branch:Branch,room:PriceRoom,today:string){
 const rows=history(b,branch,room,today),known=rows.filter(r=>Number.isFinite(r.created)&&r.created<Date.parse(r.date+"T23:59:59+07:00"));
 const occupiedDates=new Set(rows.map(r=>r.date)).size;
 return {rows,known,summary:{nights:rows.length,known:known.length,dates:occupiedDates,weekday:median(rows.filter(r=>!weekend(r.date)).map(r=>r.price)),weekend:median(rows.filter(r=>weekend(r.date)).map(r=>r.price))}};
}
export function forecast(b:Board,branch:Branch,today:string,now:number){
 const byRoom=PRICE_ROOMS.map(room=>{
  const h=learn(b,branch,room,today);
  const ids=new Set(b.rooms.filter(r=>r.kind==="internal"&&r.active&&!r.maintenance&&r.type===room&&roomBranch(r)===branch).map(r=>r.id));
  const days=Array.from({length:30},(_,lead)=>{
   const date=dateAdd(today,lead),assigned=new Set<string>();let pending=0,bookedGross=0,excluded=0;
   for(const o of b.orders){
    if(!confirmed(o))continue;
    for(const s of o.stays){
     if((!s.room&&s.type!==room)||s.start>date||s.end<=date)continue;
     const internal=ids.has(s.room),waiting=!s.room&&orderBranch(o,b.rooms)===branch;
     if(!internal&&!waiting)continue;
     if(internal)assigned.add(s.room);else pending++;
     if(o.stays.length===1&&amountOK(o.gross)&&nights(s.start,s.end)>0)bookedGross+=Math.round(o.gross/nights(s.start,s.end));
     else excluded++;
    }
   }
   const capacity=ids.size,booked=assigned.size+pending,free=Math.max(0,capacity-booked);
   // Comparable weekday/weekend observations across all 56 days, including zero occupied days.
   const comparable=Array.from({length:56},(_,i)=>dateAdd(today,-i-1)).filter(d=>weekend(d)===weekend(date));
   const comparableSet=new Set(comparable),sample=h.known.filter(r=>comparableSet.has(r.date));
   const price=weekend(date)?h.summary.weekend:h.summary.weekday;
   const supported=capacity>0&&h.summary.dates>=14&&h.rows.length>=20&&h.known.length>=.7*h.rows.length&&sample.length>=12&&price!==null;
   // Approximate historical nights booked after the same lead-day boundary, capped by availability.
   const late=sample.filter(r=>r.created>=Date.parse(dateAdd(r.date,-lead)+"T00:00:00+07:00")).length;
   const extra=supported?Math.min(free,late/comparable.length):null;
   const projected=extra===null?null:Math.min(capacity,booked+extra);
   return {date,capacity,assigned:assigned.size,pending,bookedGross,excluded,projected,extraGross:extra===null||price===null?null:Math.round(extra*price),pickup:bookingPulse(b,branch,room,date,now)};
  });
  return {room,history:h.summary,days};
 });
 const days=Array.from({length:30},(_,i)=>{
  const rows=byRoom.map(r=>r.days[i]),capacity=rows.reduce((n,r)=>n+r.capacity,0),booked=rows.reduce((n,r)=>n+r.assigned+r.pending,0);
  const covered=rows.filter(r=>r.capacity>0&&r.projected!==null).reduce((n,r)=>n+r.capacity,0);
  const sum=rows.reduce((n,r)=>n+(r.projected??0),0);
  return {date:dateAdd(today,i),capacity,booked,covered,forecast:capacity>0&&covered===capacity?Math.round(sum*100/capacity):null,bookedPct:capacity?Math.round(booked*100/capacity):null,bookedGross:rows.reduce((n,r)=>n+r.bookedGross,0),excluded:rows.reduce((n,r)=>n+r.excluded,0),extraGross:capacity>0&&covered===capacity?rows.reduce((n,r)=>n+(r.extraGross??0),0):null};
 });
 return {branch,today,days,rooms:byRoom.map(r=>({room:r.room,...r.history})),bookedGross:days.reduce((n,d)=>n+d.bookedGross,0),excluded:days.reduce((n,d)=>n+d.excluded,0),scenarioGross:days.every(d=>d.extraGross!==null)&&!days.some(d=>d.excluded)?days.reduce((n,d)=>n+d.bookedGross+(d.extraGross??0),0):null};
}
