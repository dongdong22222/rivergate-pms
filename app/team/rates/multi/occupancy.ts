export type PmsInventory={total:number;assigned:number;pending:number;booked:number;free:number};
export function readPms(value:unknown):PmsInventory|null{
 if(!value||typeof value!=="object")return null;
 const x=value as Record<string,unknown>;
 const count=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0&&n<=10000;
 const {total,assigned,pending,booked,free}=x;
 if(!count(total)||!total||!count(assigned)||!count(pending)||!count(booked)||!count(free)||free>total||free>Math.max(0,total-booked))return null;
 return {total,assigned,pending,booked,free};
}
export const occupancyPct=(p:PmsInventory)=>Math.round(100*p.booked/p.total);
export function demandBand(b:{min:number;max:number},p:PmsInventory|null,lead:number){
 if(!p)return b;
 const mid=Math.round((b.min+b.max)/2);
 if(lead<=3&&p.booked/p.total<.3&&p.free>0)return {min:b.min,max:mid};
 if(p.booked/p.total>=.85&&p.free>0)return {min:mid,max:b.max};
 return b;
}
