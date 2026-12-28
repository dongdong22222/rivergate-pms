import type {Proposal,Run} from "../rates/autopilotModel";
import {PRICE_ROOMS,amountOK} from "../rates/priceModel";
export type Recent=Pick<Run,"proposals"|"policy"|"finished_at">;
export function comparePlans(branch:"rem"|"refined",rows:Recent[],today:string,now:number){
 const [a,b]=rows;
 if(!a?.finished_at||!Array.isArray(a.proposals))return [];
 const age=now-Date.parse(a.finished_at);
 if(!Number.isFinite(age)||age< -60000||age>3600000)return [];
 function match(run:Recent|undefined,room:string){
 const q:Proposal|undefined=Array.isArray(run?.proposals)?run.proposals.find(p=>p?.date===today&&p.room===room):undefined;
 if(!q?.demand||![q.demand.assigned,q.demand.pending,q.demand.capacity].every(n=>Number.isSafeInteger(n)&&n>=0))return;
 return q;
 }
 return PRICE_ROOMS.flatMap(room=>{
 const q=match(a,room);if(!q)return [];
 const prev=b?.finished_at&&Date.parse(b.finished_at)<Date.parse(a.finished_at!)?match(b,room):undefined;
 const {assigned,pending,capacity}=q.demand,free=capacity?Math.max(0,capacity-assigned-pending):null;
 const change=prev&&capacity>0&&prev.demand.capacity===capacity?assigned+pending-prev.demand.assigned-prev.demand.pending:null;
 const floor=a.policy?.floors?.[room],price=amountOK(q.price)?q.price:null;
 const delta=prev&&amountOK(prev.price)&&price?price-prev.price:null;
 const action=!capacity?"Xác minh sức chứa":assigned+pending>capacity?"Kiểm tra vượt sức chứa":free===0?"Đã đủ chỗ":!amountOK(floor)?"Bổ sung giá sàn":!price?"Kiểm tra giá tham chiếu":price<floor?"Cần kiểm tra giá dưới sàn":change!==null&&change<0?"Kiểm tra chỗ vừa trống":change!==null&&change>0?"Thêm căn đã xếp hoặc chờ":delta!==null&&delta<0?"Đối chiếu mức giảm với OTA":delta!==null&&delta>0?"Đối chiếu mức tăng với OTA":"Theo dõi thêm";
 return [{branch,room,date:today,at:a.finished_at!,before:prev?b.finished_at:null,free,change,price,delta,floor:amountOK(floor)?floor:null,action}];
 });
}
export type Decision=ReturnType<typeof comparePlans>[number];
