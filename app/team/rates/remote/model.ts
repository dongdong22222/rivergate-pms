import {PRICE_ROOMS,amountOK,dateOK,dateAdd,vnToday} from "../priceModel";
import {propertyKeys,properties,dateRange} from "../multi/model";
import {isHost,readQuotes,validQuoteOn,hostFloor,type Quote} from "../multi/host";
import {readPms} from "../multi/occupancy";
export const keys=["refined",...propertyKeys] as const;
export type RemoteBranch=typeof keys[number];
export type RemoteRow={roomId?:string;room?:string;date:string;rate:number};
export type RequestPayload={branch:RemoteBranch;from:string;to:string;rows:RemoteRow[];hostQuotes:Quote[];allowClosed:boolean;allowSeed?:boolean;floors?:Record<string,number>};
export const uuid=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const max=(x:unknown,n:number):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0&&x<=n;
const nullable=(x:unknown,n:number)=>x===null||max(x,n);
const noteCodes=["approve","writeApprove","consent","actor","other","locked","branch","mapping","date","format","login","rate","network","busy","expired","changed","uncertain","host","price_floor","wait","check","timeout","offline","invalid","closed"];
const hikari=new Set(["f1a0398c-dc29-49c0-b2d7-9c27e3a28a3e","1daa4633-8a11-4648-9f6b-a953003f571c","85ac252e-69d5-404c-9e20-09b1f59098e5","25f69667-f974-41f8-abd9-d4b2db841bbc"]);
export function validateRequest(p:any,kind:"read"|"prepare",today=vnToday(),now=Date.now()):RequestPayload|null{
 if(!p||!keys.includes(p.branch))return null;
 const branch=p.branch as RemoteBranch,ref=branch==="refined",prop=ref?null:properties[branch];
 if(ref&&kind==="read")return null;
 if(!ref&&!prop?.write&&kind==="prepare")return null;
 if(!dateOK(p.from)||!dateOK(p.to)||p.from<today||p.to<p.from||p.to>dateAdd(p.from,branch==="hikari"?14:29)||p.to>dateAdd(today,365))return null;
 const out:RequestPayload={branch,from:p.from,to:p.to,rows:[],hostQuotes:[],allowClosed:p.allowClosed===true,allowSeed:p.allowSeed===true};
 if(branch==="rem"||ref){out.floors={};for(const [k,v] of Object.entries(p.floors??{})){if(typeof v==="number"&&amountOK(v))out.floors[k]=v}}
 if(kind==="read")return out;
 if(!Array.isArray(p.rows)||!p.rows.length||p.rows.length>(branch==="hikari"?60:ref?120:180))return null;
 const seen=new Set<string>();
 if(isHost(branch))out.hostQuotes=readQuotes(p.hostQuotes,prop!.rooms);
 for(const r of p.rows){
  if(!r||!dateOK(r.date)||r.date<p.from||r.date>p.to||!amountOK(r.rate))return null;
  const id=ref?r.room:r.roomId;
  if(ref?(!PRICE_ROOMS.includes(id)||!amountOK(Math.round(r.rate*1.2839))):!prop!.rooms.some(x=>x.id===id)||branch==="hikari"&&!hikari.has(id))return null;
  if(seen.has(id+"|"+r.date))return null;seen.add(id+"|"+r.date);
  if(isHost(branch)){
   const q=out.hostQuotes.find(q=>q.roomId===id);
   if(!validQuoteOn(q,r.date,now)||Math.floor(r.rate*Math.round(prop!.expedia*1000)/1000)<hostFloor(q)!)return null;
  }
  out.rows.push(ref?{room:id,date:r.date,rate:r.rate}:{roomId:id,date:r.date,rate:r.rate});
 }
 return out;
}
export function safeReply(kind:"read"|"prepare"|"commit",p:RequestPayload,r:any){
 if(!r||typeof r!=="object")return null;
 if(typeof r.note==="string"&&noteCodes.includes(r.note))return {note:r.note};
 if(kind==="read"){
  if(p.branch==="refined")return null;
  const prop=properties[p.branch],s=r.snapshot,dates=dateRange(p.from,p.to);
  if(!s||!dates||s.branch!==prop.branch||s.from!==p.from||s.to!==p.to||!Array.isArray(s.cells)||s.cells.length!==prop.rooms.length*dates.length||!max(s.at,Number.MAX_SAFE_INTEGER))return null;
  const seen=new Set<string>(),cells=[];
  for(const c of s.cells){
   const room=prop.rooms.find(x=>x.id===c?.roomId),key=c?.roomId+"|"+c?.date;
   if(!room||!dates.includes(c.date)||seen.has(key)||!nullable(c.base,100000000)||!nullable(c.available,10000)||!(c.stop===null||typeof c.stop==="boolean")||!nullable(c.bookingNet,100000000)||!nullable(c.expediaNet,100000000)||typeof c.write!=="boolean"||typeof c.hostInheritanceOK!=="boolean")return null;
   seen.add(key);cells.push({room:room.name,roomId:c.roomId,date:c.date,base:c.base,available:c.available,stop:c.stop,bookingNet:c.bookingNet,expediaNet:c.expediaNet,write:c.write,seed:c.seed===true,hostInheritanceOK:c.hostInheritanceOK,pms:readPms(c.pms)});
  }
  return {snapshot:{branch:prop.branch,from:p.from,to:p.to,at:s.at,cells,notes:Array.isArray(s.notes)?s.notes.filter((x:any)=>typeof x==="string").slice(0,15).map((x:string)=>x.slice(0,250)):[]}};
 }
 if(kind==="prepare"){
  if(!Array.isArray(r.preview)||r.preview.length>p.rows.length)return null;
  const ref=p.branch==="refined",seen=new Set<string>(),preview=[];
  for(const c of r.preview){
   const id=ref?c?.room:c?.roomId,key=id+"|"+c?.date;
   const row=p.rows.find(x=>(ref?x.room:x.roomId)===id&&x.date===c?.date);
   if(!row||seen.has(key)||row.rate!==c.rate||!max(c.old,100000000))return null;seen.add(key);
   if(ref){
    if(!(c.stop===null||typeof c.stop==="boolean")||!nullable(c.available,10000))return null;
    if(c.rate!==c.old&&(c.stop===null||c.stop===true&&!p.allowClosed))return {note:"closed"};
    preview.push({room:id,date:c.date,rate:c.rate,old:c.old,stop:c.stop,available:c.available,booking:null,expAmazing:null,expRefined:null});
   }
   else{
    const room=properties[p.branch as Exclude<RemoteBranch,"refined">].rooms.find(x=>x.id===id);
    if(!room||typeof c.stop!=="boolean"||!max(c.available,10000))return null;
    if(!p.allowClosed&&c.stop)return {note:"closed"};
    preview.push({roomId:id,room:room.name,date:c.date,rate:c.rate,old:c.old,stop:c.stop,available:c.available});
   }
  }
  if(ref&&preview.length!==p.rows.length&&(!max(r.blocked,p.rows.length)||r.blocked+preview.length!==p.rows.length))return null;
  const changes=ref?preview.filter(c=>c.old!==c.rate).length:preview.length;
  if(ref&&r.changes!==changes)return null;
  return {preview,changes,blocked:ref&&max(r.blocked,p.rows.length)?r.blocked:0};
 }
 if((p.branch==="rem"||p.branch==="refined")&&max(r.total,p.rows.length)&&max(r.count,r.total)&&max(r.skipped,r.total)&&max(r.remaining,r.total)&&max(r.uncertain,r.total)&&r.count+r.skipped+r.remaining+r.uncertain===r.total&&max(r.batches,124)&&max(r.completed,r.batches)){return {total:r.total,count:r.count,skipped:r.skipped,remaining:r.remaining,uncertain:r.uncertain,batches:r.batches,completed:r.completed,accepted:r.accepted===true,verified:r.count===r.total&&r.verified===true,unchanged:r.total===0,reason:typeof r.reason==="string"?r.reason.slice(0,40):undefined}}
 if(r.unchanged===true)return {unchanged:true,verified:true,count:0};
 if(r.accepted===true&&max(r.count,p.rows.length)&&r.count>0){
  return {accepted:true,verified:r.verified===true,unchangedStock:r.unchangedStock===true,hostChannelMatches:r.hostChannelMatches===true,count:r.count};
 }
 return null;
}
export function resultStatus(kind:"read"|"prepare"|"commit",r:any){
 if(!r)return kind==="commit"?"uncertain":"failed";
 if(r.note)return kind==="commit"&&["uncertain","timeout","network","offline"].includes(r.note)?"uncertain":"failed";
 if(kind==="prepare")return r.changes>0?"prepared":"done";
 if(kind==="commit"&&typeof r.total==="number")return r.uncertain>0?"uncertain":"done";
 if(kind==="commit"&&r.accepted&&!r.verified)return "uncertain";
 return "done";
}
