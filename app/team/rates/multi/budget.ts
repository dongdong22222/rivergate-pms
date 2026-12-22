import {seasonFor} from "../season";
import {weekend} from "../priceModel";
// Public nightly targets accepted by the operator; not verified market rates or cost floors.
export const BEN_THANH_BANDS={
 "Queen Studio":{weekday:[450000,550000],weekend:[550000,650000],peak:[700000,900000]},
 "King Studio":{weekday:[550000,650000],weekend:[650000,750000],peak:[850000,1100000]}
} as const;
export function budgetBand(room:string,date:string){
 if(!Object.hasOwn(BEN_THANH_BANDS,room))return null;
 const band=BEN_THANH_BANDS[room as keyof typeof BEN_THANH_BANDS];
 const kind=(seasonFor(date)?.points??0)>=10?"peak":weekend(date)?"weekend":"weekday";
 const [min,max]=band[kind];return {min,max,kind};
}
export function budgetPrice(price:number,current:number|null,band:{min:number;max:number}){
 const low=current&&current>0?Math.ceil(current*.7):1;
 const high=current&&current>0?Math.floor(current*1.3):100000000;
 // Approach the chosen band without exceeding a 30% single-step movement from live public price.
 const min=Math.max(low,band.min),max=Math.min(high,band.max);
 if(min>max)return high<band.min?high:low;
 return Math.max(min,Math.min(max,price));
}
