import type {Board} from "./model";
import {orderBranch,roomBranch,type Branch} from "./branches";
import {marked} from "./trashModel";
import {calculate,balances,cost,profit,occupancy,type Period} from "./insights";
import {approved,vnDay} from "./ledger";
import {add} from "../schedule";
import {ota,received} from "./smart/payment";
export const businessNames={all:"Tất cả chi nhánh",rem:"REM Rivergate",refined:"Refined Saigon",benthanh:"Bến Thành Hideaway",hikari:"Hikari Bùi Viện",vinhome:"Vinhomes Central Park",phanthiet:"Novaworld Phan Thiết"} as const;
export type BusinessKey=keyof typeof businessNames;
export const externalKeys=["benthanh","hikari","vinhome","phanthiet"] as const;
export type ExternalKey=typeof externalKeys[number];
export const isLocal=(k:BusinessKey):k is "all"|Branch=>k==="all"||k==="rem"||k==="refined";
export type BusinessPeriod="day"|"week"|"month";
export function dates(today:string,period:BusinessPeriod):Period{return {start:period==="day"?today:period==="week"?add(today,-6):today.slice(0,7)+"-01",end:add(today,1)}}
export function cleanBoard(b:Board):Board{
 const bad=new Set(b.orders.filter(marked).map(o=>o.id));
 return {...b,orders:b.orders.filter(o=>!bad.has(o.id)),receipts:b.receipts.filter(r=>!bad.has(r.order)),payments:b.payments.filter(r=>!bad.has(r.order))};
}
function selectedBoard(b:Board,branch:"all"|Branch):Board{
 if(branch==="all")return b;
 const orders=b.orders.filter(o=>orderBranch(o,b.rooms)===branch);
 const known=new Set(orders.map(o=>o.id));
 const rooms=b.rooms.filter(r=>r.kind!=="internal"||roomBranch(r)===branch);
 const internal=new Set(rooms.filter(r=>r.kind==="internal").map(r=>r.id));
 return {...b,orders,rooms,receipts:b.receipts.filter(r=>known.has(r.order)),payments:b.payments.filter(p=>p.order?known.has(p.order):internal.has(p.roomId))};
}
export function businessMetrics(board:Board,branch:"all"|Branch,p:Period){
 const clean=cleanBoard(board),b=selectedBoard(clean,branch),r=calculate(b,p,false),balance=balances(b);
 // Physical stays and revenue owners can differ; use the full order board for unique room-night occupancy.
 const roomIds=new Set(clean.rooms.filter(r=>r.kind==="internal"&&(branch==="all"||roomBranch(r)===branch)).map(r=>r.id));
 const physical=calculate({...clean,rooms:clean.rooms.filter(r=>roomIds.has(r.id)),payments:[]},p,false);
 const roomRows=physical.rooms.filter(r=>roomIds.has(r.id));
 const roomNights=new Set<string>();
 for(const o of clean.orders)if(o.status==="Đã check-in"||o.status==="Đã check-out")for(const s of o.stays)if(roomIds.has(s.room))for(let d=s.start>p.start?s.start:p.start;d<s.end&&d<p.end;d=add(d,1))roomNights.add(s.room+"|"+d);
 const capacity=roomRows.reduce((n,r)=>n+r.available,0),occ=capacity?100*roomNights.size/capacity:null;
 const byDay=new Map<string,number>();
 for(const x of b.receipts)if(approved(x)&&x.method!=="OTA thu hộ"){
  const d=vnDay(x.stamp);if(d>=p.start&&d<p.end)byDay.set(d,(byDay.get(d)||0)+x.amount);
 }
 const cash=[...byDay.values()].reduce((a,v)=>a+v,0);
 const receiptFees=b.receipts.filter(x=>approved(x)&&vnDay(x.stamp)>=p.start&&vnDay(x.stamp)<p.end).reduce((n,x)=>n+(x.fee||0),0);
 const created=b.orders.flatMap(o=>{const t=o.noburi?.createdAt;if(!t||!Number.isFinite(Date.parse(t)))return [];const day=vnDay(t);return day>=p.start&&day<p.end?[{o,t}]:[]}).sort((a,b)=>Date.parse(b.t)-Date.parse(a.t));
 const otaDueGross=b.orders.filter(o=>o.status!=="Đã hủy"&&ota(o)&&!received(o)).reduce((n,o)=>n+o.gross,0);
 const knownCreated=b.orders.filter(o=>o.noburi?.createdAt&&Number.isFinite(Date.parse(o.noburi.createdAt))).length;
 return {otaDueGross,gross:r.total.gross,cost:cost(r.total),profit:profit(r.total),cash,receiptFees,occ,capacity,booked:roomNights.size,collect:balance.collect,hostDue:balance.pay,missing:r.missing,provisional:r.provisional,orders:r.orders,created,knownCreated,allOrders:b.orders.length,channels:r.sources,days:[...r.days].map(([day,m])=>({day,gross:m.gross,cash:byDay.get(day)||0})),pending:b.orders.filter(o=>o.status!=="Đã hủy"&&o.stays.some(s=>!s.room)).length};
}
