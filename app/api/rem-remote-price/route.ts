import {createClient} from "@supabase/supabase-js";
import {uuid,validateRequest,safeReply,resultStatus} from "../../team/rates/remote/model";
export const maxDuration=60;
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"no-store"}});
const table="rem_remote_v53_job";
const view=(j:any)=>j&&typeof j==="object"&&j.id?{id:j.id,branch:j.branch,kind:j.kind,status:j.status,deadline:j.deadline,created_at:j.created_at,updated_at:j.updated_at,result:j.result}:j;
export async function POST(req:Request){
 try{
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY,auth=req.headers.get("authorization");
  if(!url||!key)return json({error:"Thiếu Supabase."},503);
  if(!auth?.startsWith("Bearer "))return json({error:"Đăng nhập Admin."},401);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data:{user},error}=await db.auth.getUser(auth.slice(7));
  if(error||!user)return json({error:"Phiên hết hạn."},401);
  const m=await db.from("rvg_members").select("role,enabled").eq("user_id",user.id).maybeSingle();
  if(m.error||m.data?.role!=="admin"||m.data?.enabled!==true)return json({error:"Chỉ Admin."},403);
  if(Number(req.headers.get("content-length")||0)>250000)return json({error:"Quá lớn."},413);
  const raw=await req.text();if(raw.length>250000)return json({error:"Quá lớn."},413);
  let p:any;try{p=JSON.parse(raw)}catch{return json({error:"Dữ liệu không hợp lệ."},400)}
  if(!p||!["enqueue","claim","finish","commit","get","history","cancel","ack","stop"].includes(p.op))return json({error:"Thao tác không hợp lệ."},400);
  const op=p.op as string;
  if(["enqueue","finish","commit","get","cancel","ack"].includes(op)&&!uuid(p.id))return json({error:"Mã lệnh không hợp lệ."},400);
  if(["claim","finish","stop"].includes(op)&&!uuid(p.worker))return json({error:"Mã VPS không hợp lệ."},400);
  async function rpc(payload:unknown=null,status:string|null=null){
   const x=await db.rpc("rem_remote_v53_op",{p_actor:user!.id,p_op:op,p_id:uuid(p.id)?p.id:null,p_worker:uuid(p.worker)?p.worker:null,p_payload:payload,p_status:status});
   if(x.error)throw Error("SQL");
   return x.data;
  }
  let out;
  if(op==="enqueue"){
   if(!["read","prepare"].includes(p.kind))return json({error:"Loại lệnh không hợp lệ."},400);
   const validated=validateRequest(p.payload,p.kind);
   if(!validated)return json({error:"Phạm vi, giá, mapping hoặc xác nhận Host không hợp lệ."},400);
   out=await rpc(validated,p.kind);
  }else if(op==="finish"){
   const q=await db.from(table).select("kind,status,payload,result,worker,deadline").eq("actor",user.id).eq("id",p.id).maybeSingle();
   if(q.error||!q.data||q.data.status!=="running"||q.data.worker!==p.worker)return json({error:"expired"},409);
   const kind=q.data.kind as "read"|"prepare"|"commit";
   let result:any=safeReply(kind,q.data.payload,p.result);
   if(kind==="commit"&&result?.accepted&&result.count!==q.data.result?.changes)result=null;
   const status=resultStatus(kind,result);
   if(!result)result={note:kind==="commit"?"uncertain":"invalid"};
   out=await rpc(result,status);
  }else if(op==="commit"){
   const q=await db.from(table).select("payload,status").eq("actor",user.id).eq("id",p.id).maybeSingle();
   if(q.error||q.data?.status!=="prepared"||!validateRequest(q.data.payload,"prepare"))return json({error:"expired"},409);
   out=await rpc();
  }else if(op==="ack"){
   if(p.confirm!==true)return json({error:"Cần xác nhận đã kiểm tra Noburi."},400);
   out=await rpc();
  }else out=await rpc();
  if(out?.error)return json(out,409);
  return json({data:op==="claim"?out:op==="history"||op==="stop"?out:view(out)});
 }catch{return json({error:"Chưa hoàn thành lệnh từ xa. Kiểm tra SQL V5.3, phiên đăng nhập và lịch sử gửi; không gửi lặp."},503)}
}
