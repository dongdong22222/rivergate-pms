import config from "./config.json";
import {dateOK,dateAdd,vnToday} from "../priceModel";
export const properties=config;
export type PropertyKey=keyof typeof config;
export const propertyKeys=Object.keys(config) as PropertyKey[];
export type Cell={room:string;roomId:string;date:string;base:number|null;stop:boolean|null;available:number|null;bookingNet:number|null;write:boolean};
export type Snapshot={branch:string;from:string;to:string;cells:Cell[];notes:string[];at:number};
export type Suggest={id:string;price:number;reason:string};
export type AiReply={suggestions:Suggest[];summary:string;sources:{url:string;title:string}[];remaining:number;marketSearched:boolean};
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
 const x=input as {branch?:unknown;from?:unknown;to?:unknown;cells?:unknown;web?:unknown};
 if(typeof x.branch!=="string"||!propertyKeys.includes(x.branch as PropertyKey)||typeof x.from!=="string"||typeof x.to!=="string")return null;
 const key=x.branch as PropertyKey, prop=properties[key],dates=dateRange(x.from,x.to);
 if(!dates||!Array.isArray(x.cells)||x.cells.length!==dates.length*prop.rooms.length||x.cells.length>180)return null;
 const ids=new Set<string>(),cells: {id:string;room:string;date:string;current:number|null;available:number|null;closed:boolean|null}[]=[];
 for(const row of x.cells){
  if(!row||typeof row!=="object")return null;
  const room=prop.rooms.find(r=>r.id===row.roomId);
  if(!room||!dates.includes(row.date)||/deluxe/i.test(room.name))return null;
  const id=cellId(row);if(ids.has(id))return null;ids.add(id);
  const base=row.base,available=row.available,stop=row.stop;
  if(base!==null&&(!Number.isSafeInteger(base)||base<0||base>100000000))return null;
  if(available!==null&&(!Number.isSafeInteger(available)||available<0||available>10000))return null;
  if(stop!==null&&typeof stop!=="boolean")return null;
  cells.push({id,room:room.name,date:row.date,current:base===null?null:Math.round(base*prop.expedia),available,closed:stop});
 }
 return {branch:key,from:x.from,to:x.to,cells,web:x.web===true};
}
export function validateSuggestions(raw:unknown,input:NonNullable<ReturnType<typeof validateMulti>>):Suggest[]{
 if(!Array.isArray(raw))return [];
 const by=new Map(input.cells.map(c=>[c.id,c])),seen=new Set<string>(),out:Suggest[]=[];
 for(const s of raw.slice(0,180)){
  const c=by.get(s?.id);if(!c||seen.has(c.id)||!validPrice(s.price)||s.price>20000000||typeof s.reason!=="string")continue;
  if(c.current&&Math.abs(s.price/c.current-1)>.30001)continue;
  seen.add(c.id);out.push({id:c.id,price:s.price,reason:s.reason.slice(0,180)});
 }
 return out;
}
