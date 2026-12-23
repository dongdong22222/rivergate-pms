"use client";
import {db} from "../../Access";
import {validatePolicy} from "./autopilotModel";
import type {Branch} from "../branches";
export async function bulkFloors(branch:Branch){
 const token=(await db().auth.getSession()).data.session?.access_token;
 if(!token)throw Error("Phiên hết hạn.");
 const r=await fetch("/api/price-autopilot",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({op:"status",branch}),signal:AbortSignal.timeout(20000)});
 const data=await r.json(),policy=r.ok?validatePolicy(data.policy):null;
 if(!policy)throw Error("Không đọc được giá sàn Autopilot.");
 const floors:Record<string,number>={};
 for(const [room,price] of Object.entries(policy.floors)){if(typeof price==="number"){const name=branch==="rem"&&room==="Studio sofa"?"Studio Sofabed":room;floors[name]=Math.ceil(price/.6)}}
 return floors;
}
export type BulkReport={total:number;count:number;skipped:number;remaining:number;uncertain:number;reason?:string;batches:number;completed:number};
export function bulkSummary(r:BulkReport){
 return "Đọc lại khớp "+r.count+"/"+r.total+" ô · Bỏ qua "+r.skipped+" · Chưa gửi "+r.remaining+" · Chưa rõ "+r.uncertain+(r.reason?" · "+r.reason:"")+". "+(r.uncertain?"Kiểm tra trực tiếp Noburi trước khi gửi lại.":"Chờ OTA cập nhật giá public.");
}
