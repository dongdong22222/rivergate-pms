import {createClient} from "@supabase/supabase-js";
import {validateFeed52} from "../../team/control/revenue52";
export const maxDuration=60;
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(req:Request){
 try{
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SECRET_KEY,auth=req.headers.get("authorization");
  if(!url||!key)return json({error:"Thiếu cấu hình Supabase."},503);
  if(!auth?.startsWith("Bearer "))return json({error:"Đăng nhập Admin."},401);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const u=await db.auth.getUser(auth.slice(7));if(u.error||!u.data.user)return json({error:"Phiên hết hạn."},401);
  const m=await db.from("rvg_members").select("role,enabled").eq("user_id",u.data.user.id).maybeSingle();
  if(m.error||m.data?.role!=="admin"||m.data.enabled!==true)return json({error:"Chỉ Admin."},403);
  if(Number(req.headers.get("content-length")||0)>1500000)return json({error:"Dữ liệu quá lớn."},413);
  const raw=await req.text();if(raw.length>1500000)return json({error:"Dữ liệu quá lớn."},413);
  let p;try{p=JSON.parse(raw)}catch{return json({error:"JSON không hợp lệ."},400)}
  if(!Array.isArray(p?.feeds)||!p.feeds.length||p.feeds.length>9)return json({error:"Thiếu dữ liệu lịch."},400);
  const feeds=p.feeds.map((x:unknown)=>validateFeed52(x));
  if(feeds.some((x:unknown)=>!x))return json({error:"Dữ liệu lịch không hợp lệ; chưa ghi."},400);
  const keys=new Set(feeds.map((x:any)=>x.branch+"|"+x.kind));if(keys.size!==feeds.length)return json({error:"Trùng nguồn."},400);
  for(const f of feeds){
   const r=await db.rpc("rem_revenue_v52_save",{p_branch:f.branch,p_kind:f.kind,p_at:f.at,p_payload:f});
   if(r.error)return json({error:"Chưa cài SQL V5.2 hoặc không lưu được lịch."},503);
  }
  return json({ok:true,count:feeds.length});
 }catch{return json({error:"Đồng bộ lịch chưa thành công; không thay đổi giá."},503)}
}
