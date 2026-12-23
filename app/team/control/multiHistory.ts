import type {validateMulti,Suggest} from "../rates/multi/model";
type Input=NonNullable<ReturnType<typeof validateMulti>>;
export const historyTable="rem_revenue_v51_observations";
export type Observation={branch:string;cell:string;room:string;stay_day:string;slot:string;observed_at:string;public_price:number|null;proposed_price:number|null;pms_total:number|null;pms_booked:number|null;closed:boolean|null;host_floor:number|null;host_confirmed:boolean;host_receipt:number|null};
export function observations(input:Input,suggestions:Suggest[],now=new Date()):Observation[]{
 const at=now.toISOString(),slot=new Date(Math.floor(now.getTime()/43200000)*43200000).toISOString(), by=new Map(suggestions.map(s=>[s.id,s.price]));
 return input.cells.map(c=>({branch:input.branch,cell:c.id,room:c.room,stay_day:c.date,slot,observed_at:at,public_price:c.current,proposed_price:by.get(c.id)??null,pms_total:c.pms?.total??null,pms_booked:c.pms?.booked??null,closed:c.closed,host_floor:c.hostFloor,host_confirmed:c.hostConfirmed,host_receipt:c.hostFloor!==null&&by.has(c.id)?Math.floor(by.get(c.id)!*c.payoutBp/10000):null}));
}
export function summarizeObservations(rows:Observation[]){
 const groups=new Map<string,Observation[]>();
 for(const r of rows){const a=groups.get(r.cell)||[];a.push(r);groups.set(r.cell,a)}
 return [...groups.values()].map(a=>{
  a.sort((x,y)=>y.observed_at.localeCompare(x.observed_at));
  const latest=a[0],prior=a.find(r=>Date.parse(latest.observed_at)-Date.parse(r.observed_at)>=3600000);
  const change=prior&&latest.pms_total!==null&&latest.pms_total===prior.pms_total&&latest.pms_booked!==null&&prior.pms_booked!==null?latest.pms_booked-prior.pms_booked:null;
  return {...latest,previous_price:prior?.public_price??null,deltaBooked:change,previous_at:prior?.observed_at??null};
 }).sort((a,b)=>a.stay_day.localeCompare(b.stay_day)||a.room.localeCompare(b.room));
}
