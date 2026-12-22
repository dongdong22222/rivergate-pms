// Host-only businesses. Expedia price factor is NOT the payout percentage.
export const HOST_KEYS=["vinhome","phanthiet"] as const;
export const isHost=(v:string)=>HOST_KEYS.some(k=>v===k);
export type Quote={roomId:string;cost:number;extra:number;markupBp:number;payoutBp:number;from:string;to:string;confirmedAt:number|null};
export type HostInput={cost:string;extra:string;markup:string;payout:string;proof:{from:string;to:string;at:number}|null};
export const blankHost:HostInput={cost:"",extra:"0",markup:"20",payout:"80",proof:null};
const amount=(n:unknown,lo:number,hi:number):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=lo&&n<=hi;
const percent=(x:string)=>/^\d{1,3}(?:\.\d{1,2})?$/.test(x)?Math.round(Number(x)*100):NaN;
export function quoteInput(roomId:string,v:HostInput):Quote|null{
 if(!/^\d{1,9}$/.test(v.cost)||!/^\d{1,9}$/.test(v.extra))return null;
 const q={roomId,cost:Number(v.cost),extra:Number(v.extra),markupBp:percent(v.markup),payoutBp:percent(v.payout),from:v.proof?.from||"",to:v.proof?.to||"",confirmedAt:v.proof?.at??null};
 return hostFloor(q)===null?null:q;
}
export function hostFloor(q:unknown):number|null{
 if(!q||typeof q!=="object")return null;
 const x=q as Quote;
 if(!amount(x.cost,1,60000000)||!amount(x.extra,0,20000000)||!amount(x.markupBp,0,10000)||!amount(x.payoutBp,1,10000))return null;
 // Markup is percentage of total cost, not of sales. Payout is actual expected receipts / visible guest price.
 const floor=Math.ceil((x.cost+x.extra)*(10000+x.markupBp)/x.payoutBp);
 return amount(floor,1,100000000)?floor:null;
}
const day=(x:unknown):x is string=>typeof x==="string"&&/^20\d{2}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
export function validQuoteOn(q:Quote|null|undefined,date:string,now=Date.now()){
 return !!q&&hostFloor(q)!==null&&day(q.from)&&day(q.to)&&q.from<=date&&date<=q.to&&typeof q.confirmedAt==="number"&&Number.isFinite(q.confirmedAt)&&q.confirmedAt<=now+60000&&now-q.confirmedAt<=4*3600000;
}
export function readQuotes(raw:unknown,rooms:{id:string}[]):Quote[]{
 if(!Array.isArray(raw)||raw.length>rooms.length)return [];
 const out:Quote[]=[],seen=new Set<string>();
 for(const q of raw){
  if(!q||typeof q.roomId!=="string"||!rooms.some(r=>r.id===q.roomId)||seen.has(q.roomId)||hostFloor(q)===null)continue;
  seen.add(q.roomId);
  out.push({roomId:q.roomId,cost:q.cost,extra:q.extra,markupBp:q.markupBp,payoutBp:q.payoutBp,from:day(q.from)?q.from:"",to:day(q.to)?q.to:"",confirmedAt:typeof q.confirmedAt==="number"&&Number.isFinite(q.confirmedAt)?q.confirmedAt:null});
 }
 return out;
}
