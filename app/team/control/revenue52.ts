import {properties,propertyKeys,type PropertyKey} from "../rates/multi/model";
import {readPms,type PmsInventory} from "../rates/multi/occupancy";
import {dateAdd,dateOK,weekend} from "../rates/priceModel";
export const rev52Table="rem_revenue_v52_feed";
export const refRooms=[
 {id:"4f11f945-29d4-4dd4-8a0a-ad255c38fbc4",name:"Studio"},
 {id:"c7adb39a-31dc-4a1f-88e9-cdacfe5f3c8b",name:"Studio sofa"},
 {id:"4623002e-7600-435c-b7d2-e628bd93a7ef",name:"2PN"},
 {id:"edb259a0-5c2b-442e-86ac-6a1766466402",name:"3PN"}];
export type Branch52=PropertyKey|"refined";
export type Calendar52={branch:PropertyKey;kind:"calendar";at:number;today:string;cells:{roomId:string;date:string;base:number|null;available:number|null;stop:boolean|null;pms:PmsInventory|null;write:boolean}[]};
type Day={date:string;bookings:number;known:number;h24:number;d7:number;gross:number|null};
type History={nights:number;known:number;completed:number;dates:number;weekday:number|null;weekend:number|null};
export type Bookings52={branch:Branch52;kind:"bookings";at:number;today:string;pages:number;total:number;seen:number;excluded:number;uncertain:number;uncertainFuture:number;historyStart:string|null;rooms:{roomId:string;days:Day[];history:History;late:(number|null)[]}[]};
export type Feed52=Calendar52|Bookings52;
const count=(v:unknown,max=1000000):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=max;
const nullable=(v:unknown,max:number)=>v===null||count(v,max);
const boolNull=(v:unknown)=>v===null||typeof v==="boolean";
const obj=(v:unknown):v is Record<string,any>=>!!v&&typeof v==="object"&&!Array.isArray(v);
export function validateFeed52(x:unknown,now=Date.now()):Feed52|null{
 if(!obj(x)||!count(x.at,Number.MAX_SAFE_INTEGER)||x.at>now+60000||now-x.at>48*3600000||!dateOK(x.today)||x.today!==new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Ho_Chi_Minh",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(x.at)))return null;
 const branch=x.branch as Branch52,kind=x.kind,validBranch=propertyKeys.includes(branch as PropertyKey);
 if(!validBranch&&branch!=="refined")return null;
 const spec=branch==="refined"?refRooms:properties[branch].rooms;
 const dates=Array.from({length:30},(_,i)=>dateAdd(x.today,i)),dateSet=new Set(dates);
 if(kind==="calendar"&&validBranch){
  if(!Array.isArray(x.cells)||x.cells.length!==spec.length*30)return null;
  const keys=new Set<string>(),cells:Calendar52["cells"]=[];
  for(const c of x.cells){
   if(!obj(c)||!spec.some(r=>r.id===c.roomId)||!dateSet.has(c.date)||keys.has(c.roomId+"|"+c.date)||!nullable(c.base,100000000)||!nullable(c.available,10000)||!boolNull(c.stop)||typeof c.write!=="boolean")return null;
   const p=c.pms===null?null:readPms(c.pms);if(c.pms!==null&&!p)return null;
   keys.add(c.roomId+"|"+c.date);
   cells.push({roomId:c.roomId,date:c.date,base:c.base,available:c.available,stop:c.stop,pms:branch==="benthanh"||branch==="hikari"||branch==="rem"?p:null,write:c.write});
  }
  return {branch:branch as PropertyKey,kind,at:x.at,today:x.today,cells};
 }
 if(kind!=="bookings"||!count(x.pages,120)||!x.pages||!count(x.total,6000)||!x.total||x.pages!==Math.ceil(x.total/50)||!count(x.seen,x.total)||!x.seen||!count(x.excluded,x.seen)||!count(x.uncertain,x.seen-x.excluded)||!count(x.uncertainFuture,x.uncertain)||!(x.historyStart===null||dateOK(x.historyStart))||!Array.isArray(x.rooms)||x.rooms.length!==spec.length)return null;
 const ids=new Set<string>(),rooms:Bookings52["rooms"]=[];
 for(const r of x.rooms){
  if(!obj(r)||!spec.some(v=>v.id===r.roomId)||ids.has(r.roomId)||!Array.isArray(r.days)||r.days.length!==30||!Array.isArray(r.late)||r.late.length!==30||!obj(r.history))return null;
  const h=r.history;
  if(!count(h.nights,336000)||!count(h.known,h.nights)||!count(h.completed,h.nights)||!count(h.dates,56)||!nullable(h.weekday,1000000000)||!nullable(h.weekend,1000000000))return null;
  const days:Day[]=[];
  for(let i=0;i<30;i++){
   const d=r.days[i];
   if(!obj(d)||d.date!==dates[i]||!count(d.bookings,x.seen)||!count(d.known,d.bookings)||!count(d.h24,d.known)||!count(d.d7,d.known)||d.h24>d.d7||!nullable(d.gross,6000000000000))return null;
   if(!(r.late[i]===null||(typeof r.late[i]==="number"&&Number.isFinite(r.late[i])&&r.late[i]>=0&&r.late[i]<=6000)))return null;
   days.push({date:d.date,bookings:d.bookings,known:d.known,h24:d.h24,d7:d.d7,gross:d.gross});
  }
  ids.add(r.roomId);rooms.push({roomId:r.roomId,days,history:{nights:h.nights,known:h.known,completed:h.completed,dates:h.dates,weekday:h.weekday,weekend:h.weekend},late:r.late});
 }
 return {branch,kind,at:x.at,today:x.today,pages:x.pages,total:x.total,seen:x.seen,excluded:x.excluded,uncertain:x.uncertain,uncertainFuture:x.uncertainFuture,historyStart:x.historyStart,rooms};
}
export function combine52(branch:PropertyKey,today:string,cal:Calendar52|null,book:Bookings52|null,now=Date.now()){
 const prop=properties[branch],host=branch==="vinhome"||branch==="phanthiet";
 const live=!!cal&&cal.today===today&&now-cal.at<=25*60000;
 const recent=!!book&&book.today===today&&now-book.at<=90*60000;
 const byCell=new Map(cal?.cells.map(c=>[c.roomId+"|"+c.date,c])||[]);
 const byRoom=new Map(book?.rooms.map(r=>[r.roomId,r])||[]);
 const cells=prop.rooms.flatMap(r=>{
  const h=byRoom.get(r.id),dorm=/bunk bed/i.test(r.name);
  return Array.from({length:30},(_,i)=>{
   const date=dateAdd(today,i),c=byCell.get(r.id+"|"+date),idx=h?.days.findIndex(d=>d.date===date)??-1,order=idx>=0?h!.days[idx]:null;
   const p=c?.pms??null,price=c?.base===null||c?.base===undefined?null:Math.round(c.base*prop.expedia);
   // Do not translate reservation records into room/bed units unless current PMS counts agree.
   const compatible=live&&recent&&!host&&!dorm&&!!p&&!!order&&order.bookings===p.booked&&!book?.uncertainFuture&&p.free>=0;
   const history=h?.history,late=idx>=0?h?.late[idx]??null:null;
   const histPrice=history?(weekend(date)?history.weekend:history.weekday):null;
   const extra=compatible&&late!==null&&history&&history.nights>=20&&history.known>=history.nights*.7&&histPrice!==null?Math.min(p!.free,late):null;
   return {room:r.name,roomId:r.id,date,unit:dorm?"giường":host?"nhà Host":"phòng",pms:p,available:c?.available??null,closed:c?.stop??null,price,write:c?.write??false,bookings:order?.bookings??null,known:order?.known??null,h24:order?.h24??null,d7:order?.d7??null,gross:order?.gross??null,estimatedOccupancy:extra===null||!p?null:Math.min(100,Math.round((p.booked+extra)*100/p.total)),extraGross:extra===null||histPrice===null?null:Math.round(extra*histPrice)};
  });
 });
 return {branch,host,calendarAt:cal?.at??null,bookingAt:book?.at??null,live,recent,bookingMeta:book?{seen:book.seen,excluded:book.excluded,uncertain:book.uncertain,uncertainFuture:book.uncertainFuture,pages:book.pages,total:book.total,historyStart:book.historyStart}:null,rooms:prop.rooms.map(r=>({room:r.name,roomId:r.id,history:byRoom.get(r.id)?.history??null})),cells};
}
