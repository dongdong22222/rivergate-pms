import {createClient} from "@supabase/supabase-js";
import {createHash,timingSafeEqual} from "node:crypto";
import {unpack} from "../../team/alerts/unpack";
import {orderBranch} from "../../team/branches";
export const maxDuration=60;
const stateTable="rem_notify_v46_state",eventTable="rem_notify_v46_event";
const labels={refined:"Refined Saigon",benthanh:"Bến Thành Hideaway",hikari:"Hikari Bùi Viện",rem:"REM Rivergate",system:"REM PMS"} as const;
type Source=keyof typeof labels;
const sourceOK=(s:unknown):s is Source=>typeof s==="string"&&Object.hasOwn(labels,s);
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const json=(x:unknown,status=200)=>Response.json(x,{status,headers:{"Cache-Control":"no-store"}});
const connect=()=>createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SECRET_KEY!,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
type DB=ReturnType<typeof connect>;
class NotifyProblem extends Error{}
function check(e:unknown){if(e){
 const code=typeof e==="object"&&e&&"code" in e?String((e as {code:unknown}).code):"";
 throw new NotifyProblem("SUPABASE"+(/^[A-Z0-9]{3,10}$/.test(code)?"_"+code:"_ERROR"));
}}
const time=()=>new Date().toISOString();
const stamp=()=>new Date().toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"});
const count=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=10000?v:0;
async function enqueue(db:DB,source:Source,kind:string,key:string,message:string){
 const {error}=await db.from(eventTable).insert({id:hash([source,kind,key]),source,kind,message:"REM | "+labels[source]+"\n"+message+"\n"+stamp()});
 if(error?.code!=="23505")check(error);
}
async function flush(db:DB){
 const token=(process.env.REM_TELEGRAM_BOT_TOKEN||"").trim(),chat=(process.env.REM_TELEGRAM_CHAT_ID||"").trim();
 if(!token)throw new NotifyProblem("MISSING_REM_TELEGRAM_BOT_TOKEN");
 if(!chat)throw new NotifyProblem("MISSING_REM_TELEGRAM_CHAT_ID");
 if(!/^\d+:[A-Za-z0-9_-]+$/.test(token))throw new NotifyProblem("INVALID_REM_TELEGRAM_BOT_TOKEN_FORMAT");
 if(!/^-?\d+$/.test(chat))throw new NotifyProblem("INVALID_REM_TELEGRAM_CHAT_ID_FORMAT");
 const {data,error}=await db.from(eventTable).select("id,message").eq("delivery","pending").order("created_at").limit(12);check(error);
 let sent=0,failed=0;const telegramCodes:number[]=[];
 for(const row of data||[]){
  const {data:claim,error:e}=await db.from(eventTable).update({delivery:"sending"}).eq("id",row.id).eq("delivery","pending").select("id");check(e);
  if(!claim?.length)continue;
  let status="uncertain";
  try{
   const r=await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:chat,text:row.message}),signal:AbortSignal.timeout(2500)});
   const reply=await r.json();status=r.ok&&reply.ok===true?"sent":"failed";if(status==="failed"&&!telegramCodes.includes(r.status))telegramCodes.push(r.status);
  }catch{/* Never retry automatically if response may have been accepted. */}
  const {error:save}=await db.from(eventTable).update({delivery:status}).eq("id",row.id);check(save);
  if(status==="sent")sent++;else failed++;
 }
 return {sent,failed,telegramCodes};
}
async function heartbeat(db:DB,source:Source,expected:boolean,health:boolean){
 const {data:old,error}=await db.from(stateTable).select("*").eq("source",source).maybeSingle();check(error);
 // Only refresh the health timestamp on a healthy heartbeat. A failed read must not mask offline.
 const seen=health||!old||(!old.expected&&expected)?time():old.seen_at;
 const {error:w}=await db.from(stateTable).upsert({source,expected,health,seen_at:seen,offline:expected&&!!old?.offline&&!health});check(w);
 if(old?.offline&&health&&expected)await enqueue(db,source,"recovered",old.seen_at,"Kết nối giám sát hoạt động trở lại.");
}
async function monitor(db:DB){
 const {data:rows,error}=await db.from(stateTable).select("*").in("source",["refined","benthanh","hikari"]);check(error);
 for(const row of rows||[]){
  if(!sourceOK(row.source)||!row.expected||row.offline||Date.now()-Date.parse(row.seen_at)<15*60000)continue;
  const {data:changed,error:e}=await db.from(stateTable).update({offline:true}).eq("source",row.source).eq("seen_at",row.seen_at).eq("expected",true).eq("offline",false).select("source");check(e);
  if(changed?.length)await enqueue(db,row.source,"offline",row.seen_at,"Không nhận được tín hiệu khỏe trong 15 phút. Kiểm tra Chrome, VPS, REM hoặc Noburi. Chưa xác nhận OTA đã dừng.");
 }
}
type Booking={source:"rem"|"refined";active:boolean;sig:string};
async function bookings(db:DB){
 const {data,error}=await db.rpc("rvg_team_read");check(error);
 if(!data||!Array.isArray(data.rows)||data.rev===undefined)throw Error("PMS");
 const board=unpack(data.rows),current:Record<string,Booking>={};
 for(const o of board.orders){
  const source=orderBranch(o,board.rooms);
  // Store only irreversible fingerprints, not names, contact information or booking codes.
  current[hash(o.id)]={source,active:o.status!=="Đã hủy",sig:hash(o.stays.map(s=>[s.start,s.end,s.type,s.room]))};
 }
 const {data:old,error:e}=await db.from(stateTable).select("snapshot").eq("source","bookings").maybeSingle();check(e);
 const prior=old?.snapshot?.orders as Record<string,Booking>|undefined;
 if(prior&&String(old?.snapshot?.rev)!==String(data.rev)){
  for(const source of ["rem","refined"] as const){
   let added=0,cancelled=0,changed=0;
   for(const [id,b] of Object.entries(current)){
    if(b.source!==source)continue;const a=prior[id];
    if(b.active&&(!a||!a.active))added++;
    else if(a?.active&&!b.active)cancelled++;
    else if(a?.active&&b.active&&a.sig!==b.sig)changed++;
   }
   const removed=Object.entries(prior).filter(([id,a])=>a.source===source&&a.active&&!current[id]).length;
   if(added||cancelled||changed||removed)await enqueue(db,source,"booking",String(data.rev),"Thay đổi đơn PMS: "+added+" mới/khôi phục, "+cancelled+" hủy, "+changed+" đổi lịch/xếp phòng, "+removed+" biến mất khỏi dữ liệu (cần kiểm tra).");
  }
 }
 const {error:w}=await db.from(stateTable).upsert({source:"bookings",snapshot:{rev:String(data.rev),orders:current},seen_at:time()});check(w);
}
async function report(db:DB){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Ho_Chi_Minh",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date());
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
 if(!["08","22"].includes(p.hour))return;
 const day=p.year+"-"+p.month+"-"+p.day;
 const {data,error}=await db.from(stateTable).select("source,expected,offline,health,seen_at").in("source",["refined","benthanh","hikari"]);check(error);
 const lines=(["refined","benthanh","hikari"] as const).map(k=>{const s=data?.find(x=>x.source===k);return labels[k]+": "+(!s?"chưa có tín hiệu":!s.expected?"tạm dừng":s.offline?"mất tín hiệu":s.health?(k==="refined"?"trang REM còn tín hiệu":"lịch PMS có tín hiệu"):"chưa khỏe")});
 const {data:ev,error:e}=await db.from(eventTable).select("kind,delivery").gte("created_at",new Date(Date.now()-12*3600000).toISOString()).limit(3000);check(e);
 const n=(k:string)=>ev?.filter(x=>x.kind===k).length||0;
 await enqueue(db,"system","report",day+"-"+p.hour,"Báo cáo "+p.hour+"h (12 giờ gần nhất)\n"+lines.join("\n")+"\nLượt ghi giá đã đọc lại khớp: "+n("price")+"; lượt cảnh báo: "+n("error")+"; đợt thay đổi lịch: "+(n("booking")+n("occupancy"))+". Lỗi gửi Telegram: "+(ev?.filter(x=>["failed","uncertain","sending"].includes(x.delivery)).length||0)+".");
}
export async function POST(req:Request){
 let stage="request";
 try{
  if(!process.env.NEXT_PUBLIC_SUPABASE_URL||!process.env.SUPABASE_SECRET_KEY)return json({error:"Thiếu cấu hình."},503);
  const raw=await req.text();if(raw.length>50000)return json({error:"Quá lớn."},413);
  let p;try{p=JSON.parse(raw)}catch{return json({error:"JSON."},400)}
  if(!p||typeof p!=="object")return json({error:"Dữ liệu."},400);
  const db=connect();
  if(p.op==="cron"){
   const a=process.env.REM_AUTOPILOT_SECRET||"",b=req.headers.get("x-rem-autopilot")||"";
   if(a.length<32||Buffer.byteLength(a)!==Buffer.byteLength(b)||!timingSafeEqual(Buffer.from(a),Buffer.from(b)))return json({error:"Không có quyền."},401);
   const warnings:string[]=[];
   try{await monitor(db)}catch{warnings.push("monitor")}
   try{await bookings(db)}catch{warnings.push("bookings");try{await enqueue(db,"system","error",time().slice(0,13),"Không đọc được lịch PMS để theo dõi đơn.")}catch{warnings.push("booking_alert")}}
   try{await report(db)}catch{warnings.push("report")}
   try{const {error:e}=await db.from(eventTable).delete().lt("created_at",new Date(Date.now()-30*86400000).toISOString());check(e)}catch{warnings.push("cleanup")}
   stage="telegram_flush";
   return json({...await flush(db),warnings});
  }
  const auth=req.headers.get("authorization");
  if(!auth?.startsWith("Bearer "))return json({error:"Đăng nhập."},401);
  const {data:{user},error}=await db.auth.getUser(auth.slice(7));if(error||!user)return json({error:"Phiên hết hạn."},401);
  const {data:m,error:me}=await db.from("rvg_members").select("role,enabled").eq("user_id",user.id).maybeSingle();
  if(me||m?.role!=="admin"||m.enabled!==true)return json({error:"Chỉ Admin."},403);
  if(p.op==="test"){
   const key=Math.floor(Date.now()/60000).toString();
   await enqueue(db,"system","test",key,"Kiểm tra Telegram V4.6 thành công tới bước gửi.");
   stage="telegram_flush";return json(await flush(db));
  }
  if(p.op!=="heartbeat"||!sourceOK(p.source)||!["refined","benthanh","hikari"].includes(p.source)||typeof p.expected!=="boolean"||typeof p.health!=="boolean")return json({error:"Dữ liệu."},400);
  await heartbeat(db,p.source,p.expected,p.health);
  if(Array.isArray(p.events))for(const e of p.events.slice(-40)){
   if(!e||typeof e.id!=="string"||!/^[\w:-]{1,100}$/.test(e.id)||!["price","error","occupancy","ai"].includes(e.kind))continue;
   // Only enumerated, bounded summaries. Never echo arbitrary client text to Telegram.
   const samples=Array.isArray(e.samples)?e.samples.slice(0,5).flatMap((r:unknown)=>{
    if(!r||typeof r!=="object")return [];const x=r as Record<string,unknown>;
    if(typeof x.room!=="string"||!/^[-\p{L}\p{N} ()/]{1,70}$/u.test(x.room)||typeof x.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x.date)||typeof x.old!=="number"||typeof x.rate!=="number"||!Number.isSafeInteger(x.old)||!Number.isSafeInteger(x.rate)||x.old<0||x.rate<1||x.old>100000000||x.rate>100000000)return [];
    return [x.date+" · "+x.room+": "+x.old.toLocaleString("vi-VN")+" → "+x.rate.toLocaleString("vi-VN")+" đ"];
   }):[];
   const msg=e.kind==="price"?"Đã đọc lại khớp "+count(e.count)+" giá gốc Noburi"+(typeof e.up==="number"?"; tăng "+count(e.up)+", giảm "+count(e.down):"")+". Chờ OTA xử lý, chưa xác minh giá public."+(samples.length?"\nVí dụ giá gốc:\n"+samples.join("\n"):"")
      :e.kind==="occupancy"?"PMS thay đổi đêm-phòng/giường: tăng "+count(e.up)+", giảm "+count(e.down)+". Không phải số booking."
      :e.kind==="ai"?"AI đã lưu "+count(e.count)+" mốc giá. Chưa gửi OTA."
      :"Có lỗi khi đọc lịch, phân tích hoặc ghi giá. Kiểm tra nhật ký REM/Noburi; không tự gửi lại nếu kết quả chưa chắc chắn.";
   await enqueue(db,p.source,e.kind,e.id,msg);
  }
  return json({ok:true});
 }catch(e){const code=e instanceof NotifyProblem?e.message:"UNEXPECTED";
  return json({error:"Chưa hoàn thành thông báo.",stage,code,version:"4.6A"},503)}
}
