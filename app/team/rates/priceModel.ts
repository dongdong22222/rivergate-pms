import type {Branch} from "../branches";
export const PRICE_ROOMS=["Studio","Studio sofa","2PN","3PN"] as const;
export type PriceRoom=typeof PRICE_ROOMS[number];
export type Basis="expedia"|"booking"|"base"|"planned";
export type Draft={base:number;basis:Basis;entry:number};
export type Drafts=Record<string,Draft>;
export const FACTORS={expedia:.6,booking:.478,bookingMarkup:1.2839};
export const amountOK=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0&&n<=100000000;
export const dateOK=(d:unknown):d is string=>typeof d==="string"&&/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+"T00:00:00Z").toISOString().slice(0,10)===d;
export const dateAdd=(d:string,n:number)=>new Date(Date.parse(d)+n*864e5).toISOString().slice(0,10);
export const vnToday=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Ho_Chi_Minh",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export const priceKey=(b:Branch,r:PriceRoom,d:string)=>[b,r,d].join("|");
export const readKey=(k:string)=>{const [b,r,d,extra]=k.split("|");return extra===undefined&&(b==="refined"||b==="rem")&&PRICE_ROOMS.includes(r as PriceRoom)&&dateOK(d)?{branch:b as Branch,room:r as PriceRoom,date:d}:null};
export const weekend=(d:string)=>[0,6].includes(new Date(d+"T00:00:00Z").getUTCDay());
export function calculate(base:number){
 const booking=Math.round(base*FACTORS.bookingMarkup);
 return {base,booking,expedia:base,bookingGuest:Math.round(booking*FACTORS.booking),expediaGuest:Math.round(base*FACTORS.expedia)};
}
export function fromEntry(b:Branch,basis:Basis,entry:number):Draft|null{
 if(!amountOK(entry))return null;
 if(b==="rem")return basis==="planned"?{base:entry,basis,entry}:null;
 if(basis==="planned")return null;
 const base=basis==="base"?entry:basis==="expedia"?Math.round(entry/FACTORS.expedia):Math.round(entry/(FACTORS.booking*FACTORS.bookingMarkup));
 if(!amountOK(base)||!amountOK(calculate(base).booking))return null;
 return {base,basis,entry};
}
export function target(b:Branch,d:Draft){return b==="refined"?calculate(d.base).expediaGuest:d.entry}
export function displayAmount(b:Branch,d:Draft,basis:Basis):number{
 if(b==="rem")return d.entry;
 if(d.basis===basis)return d.entry;
 const c=calculate(d.base);
 return basis==="base"?c.base:basis==="booking"?c.bookingGuest:c.expediaGuest;
}
export function validDrafts(raw:unknown,today:string):Drafts{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return {};
 const out:Drafts={};
 for(const [k,v] of Object.entries(raw).slice(0,1200)){
  const parts=readKey(k);
  if(!parts||parts.date<today||!v||typeof v!=="object")continue;
  const d=v as Draft;
  if(!["base","booking","expedia","planned"].includes(d.basis))continue;
  const built=fromEntry(parts.branch,d.basis,d.entry);
  if(built&&built.base===d.base)out[k]=built;
 }
 return out;
}
export type Demand={ota75?:number;issue75?:string;capacity:number;assigned:number;outside:number;pending:number};
export type AiCell={id:string;room:PriceRoom;date:string;price:number;demand:Demand;market:number|null;floor:number|null};
export type AiRequest={branch:Branch;down:number;up:number;web:boolean;cells:AiCell[]};
export type AiSuggestion={id:string;pct:number;reason:string};
export type AiResult={suggestions:AiSuggestion[];summary:string;marketNote:string;marketSearched:boolean;sources:{url:string;title:string}[];used:number};
export function validateAi(input:unknown,today:string):AiRequest|null{
 if(!input||typeof input!=="object")return null;
 const raw=input as AiRequest;
 if(!["refined","rem"].includes(raw.branch)||!Number.isInteger(raw.down)||raw.down<0||raw.down>30||!Number.isInteger(raw.up)||raw.up<0||raw.up>30||typeof raw.web!=="boolean"||!Array.isArray(raw.cells)||!raw.cells.length||raw.cells.length>56)return null;
 const seen=new Set<string>(),cells:AiCell[]=[];
 const small=(v:unknown):v is number=>typeof v==="number"&&Number.isInteger(v)&&v>=0&&v<=2000;
 for(const c of raw.cells){
  if(!c||typeof c!=="object"||!PRICE_ROOMS.includes(c.room)||!dateOK(c.date)||c.date<today||c.date>dateAdd(today,365)||c.id!==priceKey(raw.branch,c.room,c.date)||seen.has(c.id)||!amountOK(c.price)||!(c.market===null||amountOK(c.market))||!(c.floor===null||amountOK(c.floor))||!c.demand||!small(c.demand.capacity)||!small(c.demand.assigned)||c.demand.assigned>c.demand.capacity||!small(c.demand.outside)||!small(c.demand.pending))return null;
  seen.add(c.id);cells.push({id:c.id,room:c.room,date:c.date,price:c.price,market:c.market,floor:c.floor,demand:{capacity:c.demand.capacity,assigned:c.demand.assigned,outside:c.demand.outside,pending:c.demand.pending}});
 }
 return {branch:raw.branch,down:raw.down,up:raw.up,web:raw.web,cells};
}
export function suggestedAmount(c:AiCell,pct:number,down:number,up:number){
 const min=Math.max(1,Math.ceil(c.price*(1-down/100)),c.floor??1),max=Math.min(100000000,Math.floor(c.price*(1+up/100)));
 if(min>max)return null;
 if(pct===0&&c.price>=min&&c.price<=max)return c.price;
 const v=Math.max(min,Math.min(max,Math.round(c.price*(1+Math.max(-down,Math.min(up,pct))/100)/1000)*1000));
 return amountOK(v)?v:null;
}
