import {expectedNet,EXPECTED_PAYOUT_BP} from "../commission";
import {budgetBand,budgetPrice} from "./budget";
import {readPms,demandBand,type PmsInventory} from "./occupancy";
import config from "./config.json";
import {expediaFloor} from "./publicFloors";
import {isHost,hostFloor,readQuotes,validQuoteOn} from "./host";
import {dateOK,dateAdd,vnToday} from "../priceModel";
export const properties=config;
export type PropertyKey=keyof typeof config;
export const propertyKeys=Object.keys(config) as PropertyKey[];
export type Cell={room:string;roomId:string;date:string;base:number|null;stop:boolean|null;available:number|null;bookingNet:number|null;expediaNet:number|null;hostInheritanceOK:boolean;write:boolean;seed?:boolean;pms?:PmsInventory|null};
export type Snapshot={branch:string;from:string;to:string;cells:Cell[];notes:string[];at:number};
export type Suggest={id:string;price:number;reason:string};
export type AiReply={suggestions:Suggest[];summary:string;sources:{url:string;title:string}[];used:number;marketSearched:boolean};
export const cellId=(c:{roomId:string;date:string})=>c.roomId+"|"+c.date;
export function dateRange(from:string,to:string,today=vnToday()){
 if(!dateOK(from)||!dateOK(to)||from<today||to<from||to>dateAdd(from,29))return null;
 const n=Math.round((Date.parse(to)-Date.parse(from))/86400000)+1;return Array.from({length:n},(_,i)=>dateAdd(from,i));
}
export const validPrice=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=1&&x<=100000000;
export function guestToBase(key:PropertyKey,guest:number){
 const v=Math.round(guest/properties[key].expedia);return validPrice(guest)&&validPrice(v)?v:null;
}
export function validateMulti(input:unknown){
 if(!input||typeof input!=="object")return null;
 const x=input as {branch?:unknown;from?:unknown;to?:unknown;cells?:unknown;web?:unknown;hostQuotes?:unknown};
 if(typeof x.branch!=="string"||!propertyKeys.includes(x.branch as PropertyKey)||typeof x.from!=="string"||typeof x.to!=="string")return null;
 const key=x.branch as PropertyKey, prop=properties[key],dates=dateRange(x.from,x.to);
 if(!dates||!Array.isArray(x.cells)||x.cells.length!==dates.length*prop.rooms.length||x.cells.length>180)return null;
 const host=isHost(key),quotes=host?readQuotes(x.hostQuotes,prop.rooms):[];
 const ids=new Set<string>(),cells: {id:string;room:string;date:string;current:number|null;expectedReceipt:number|null;payoutBp:number;available:number|null;closed:boolean|null;hostFloor:number|null;hostConfirmed:boolean;pms:PmsInventory|null}[]=[];
 for(const row of x.cells){
  if(!row||typeof row!=="object")return null;
  const room=prop.rooms.find(r=>r.id===row.roomId);
  if(!room||!dates.includes(row.date)||/deluxe/i.test(room.name))return null;
  const id=cellId(row);if(ids.has(id))return null;ids.add(id);
  const base=row.base,available=row.available,stop=row.stop;
  if(base!==null&&(!Number.isSafeInteger(base)||base<0||base>100000000))return null;
  if(available!==null&&(!Number.isSafeInteger(available)||available<0||available>10000))return null;
  if(stop!==null&&typeof stop!=="boolean")return null;
  const q=quotes.find(q=>q.roomId===room.id);
  const current=base===null?null:Math.round(base*prop.expedia),payoutBp=q?.payoutBp??EXPECTED_PAYOUT_BP;
  cells.push({id,room:room.name,date:row.date,current,expectedReceipt:current===null?null:expectedNet(current,payoutBp),payoutBp,available,closed:stop,hostFloor:host?hostFloor(q):null,hostConfirmed:host&&validQuoteOn(q,row.date),pms:key==="benthanh"||key==="hikari"||key==="rem"?readPms(row.pms):null});
 }
 return {branch:key,from:x.from,to:x.to,cells,host,web:x.web===true};
}
export function validateSuggestions(raw:unknown,input:NonNullable<ReturnType<typeof validateMulti>>):Suggest[]{
 if(!Array.isArray(raw))return [];
 const by=new Map(input.cells.map(c=>[c.id,c])),seen=new Set<string>(),out:Suggest[]=[];
 for(const s of raw.slice(0,180)){
  const c=by.get(s?.id);if(!c||seen.has(c.id)||!validPrice(s.price)||s.price>(input.host?60000000:20000000)||typeof s.reason!=="string")continue;
  const floor=input.host?c.hostFloor:null;
  const band=input.branch==="benthanh"?budgetBand(c.room,c.date):null;
  const lead=Math.max(0,Math.round((Date.parse(c.date)-Date.parse(vnToday()))/86400000));
  const suggested=band?budgetPrice(s.price,c.current,demandBand(band,c.pms,lead)):floor!==null?Math.max(floor,s.price):s.price;
  const minimum=expediaFloor(input.branch,c.room,properties[input.branch].expedia);
  const price=Math.max(suggested,minimum??0);
  const maxGuest=Math.floor(100000000*properties[input.branch].expedia);
  if(price>maxGuest||(!input.host&&price>20000000))continue;
  // If the old guest price is below the host floor, raising to the floor is allowed even beyond +30%.
  if(c.current){const min=Math.max(Math.ceil(c.current*.7),floor??0),max=Math.max(Math.floor(c.current*1.3),floor??0);if(price<min||price>max)continue}
  const reason=(price!==s.price?(minimum!==null?"Điều chỉnh theo sàn Booking/khung giá. ":band?"Điều chỉnh theo khung Bến Thành và giới hạn 30%. ":"Nâng tới giá sàn Host. "):"")+(input.host&&!c.hostConfirmed?"Chưa xác nhận Host; chỉ dự kiến. ":"")+s.reason;
  seen.add(c.id);out.push({id:c.id,price,reason:reason.slice(0,180)});
 }
 return out;
}
