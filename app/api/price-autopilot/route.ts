import {createClient} from "@supabase/supabase-js";
import {timingSafeEqual,createHash} from "node:crypto";
import {isBranch,type Branch} from "../../team/branches";
import {unpack} from "../../team/alerts/unpack";
import {PRICING_ENGINE,defaults,generate,validatePolicy,validateReferences,type Market,type Policy} from "../../team/rates/autopilotModel";
import {vnToday,PRICE_ROOMS} from "../../team/rates/priceModel";
import {findMarket} from "./market";
export const maxDuration=60;
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
const connect=()=>createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SECRET_KEY!,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
type DB=ReturnType<typeof connect>;
const policies="rvg_price_autopilot_policy",runs="rvg_price_autopilot_runs",markets="rvg_price_autopilot_market";
class Problem extends Error{constructor(message:string,public status=503){super(message)}}
function dbCheck(error:unknown){if(error)throw new Problem("Chưa cài SQL Autopilot hoặc Supabase chưa truy cập được.")}
function cronAuth(req:Request){
 const secret=process.env.REM_AUTOPILOT_SECRET||"",sent=req.headers.get("x-rem-autopilot")||"";
 return secret.length>=32&&sent.length===secret.length&&Buffer.byteLength(sent)===Buffer.byteLength(secret)&&timingSafeEqual(Buffer.from(secret),Buffer.from(sent));
}
async function getPolicy(db:DB,branch:Branch){
 const {data,error}=await db.from(policies).select("config").eq("branch",branch).maybeSingle();dbCheck(error);
 if(!data)return {...defaults,floors:{},references:{}};
 const p=validatePolicy(data.config);if(!p)throw new Problem("Cấu hình Autopilot không hợp lệ.");return p;
}
async function state(db:DB,branch:Branch){
 const policy=await getPolicy(db,branch);
 const {data,error}=await db.from(runs).select("id,branch,slot,trigger,started_at,finished_at,status,message").eq("branch",branch).order("started_at",{ascending:false}).limit(8);dbCheck(error);
 const {data:detail,error:de}=await db.from(runs).select("*").eq("branch",branch).eq("status","done").order("started_at",{ascending:false}).limit(1).maybeSingle();dbCheck(de);
 const recent=(data||[]).map(r=>detail&&r.id===detail.id?detail:{...r,proposals:[],market:null});
 if(detail&&!recent.some(r=>r.id===detail.id))recent.push(detail);
 const cronConfigured=(process.env.REM_AUTOPILOT_SECRET||"").length>=32;
 // Old setup remains usable; the optional SQL health RPC verifies that the 5-minute job exists.
 const {data:health,error:he}=cronConfigured?await db.rpc("rvg_price_autopilot_scheduler_ready"):{data:false,error:null};
 return {policy,runs:recent,cronConfigured,scheduleReady:!he&&health===true};
}
// Global market lookup shared by REM and Refined: one attempt per VN day, one recorded AI call.
async function dailyMarket(db:DB,today:string):Promise<Market>{
 const {data:prior,error}=await db.from(markets).select("result").eq("day",today).maybeSingle();dbCheck(error);
 if(prior)return prior.result??{status:"Đang tra thị trường; dùng lại kết quả ở lần sau.",quotes:[]};
 const {error:claimError}=await db.from(markets).insert({day:today});
 if(claimError){if(claimError.code==="23505")return {status:"Đang tra thị trường; dùng lại kết quả ở lần sau.",quotes:[]};dbCheck(claimError)}
 let result:Market={status:"Chưa có OPENAI_API_KEY.",quotes:[]};
 if(process.env.OPENAI_API_KEY){
  const {data:used,error:q}=await db.rpc("rvg_take_price_ai_quota",{p_day:today});
  result=q||typeof used!=="number"?{status:"Chưa cài SQL thống kê AI; chưa gọi OpenAI.",quotes:[]}:used<1?{status:"Không ghi nhận được lượt AI.",quotes:[]}:await findMarket(today);
 }
 const {error:save}=await db.from(markets).update({result}).eq("day",today);dbCheck(save);
 return result;
}
// Hash only config; the committed PMS revision and VN date detect booking changes and day rollover.
function configHash(p:Policy){
 return createHash("sha256").update(JSON.stringify([PRICING_ENGINE,p.enabled,p.market,p.autoSend,p.sellout,p.down,p.up,PRICE_ROOMS.map(r=>p.floors[r]??null),PRICE_ROOMS.map(r=>p.references[r]??null)])).digest("hex");
}
type Candidate={branch:Branch;policy:Policy};
async function run(db:DB,branches:Candidate[],mode:"manual"|"cron"){
 if(!branches.length)return 0;
 const now=new Date(),today=vnToday();
 // Cron and manual use separate 5-minute slots. Market still has a single global daily claim.
 const slot=new Date(Math.floor(now.getTime()/300000)*300000+(mode==="manual"?1000:0)).toISOString();
 let due=branches;
 if(mode==="cron"){
  const {data:log,error:le}=await db.from("rvg_team_log").select("rev").order("rev",{ascending:false}).limit(1).maybeSingle();
  if(le)throw new Problem("Không đọc được phiên bản lịch PMS.");
  const rev=String(log?.rev??0);
  const checks=await Promise.all(branches.map(async b=>{
   const {data:last,error}=await db.from(runs).select("policy,finished_at,started_at").eq("branch",b.branch).eq("status","done").order("started_at",{ascending:false}).limit(1).maybeSingle();dbCheck(error);
   const mark=last?.policy?._ap31;
   // 5-minute polling reacts to any PMS commit; unchanged data gets a periodic refresh every 30 minutes.
   const age=last?now.getTime()-Date.parse(last.finished_at||last.started_at):Infinity;
   return !mark||mark.rev!==rev||mark.day!==today||mark.config!==configHash(b.policy)||(b.policy.sellout&&Math.floor(Date.parse(last?.finished_at||last?.started_at||"1970-01-01")/3600000)!==Math.floor(now.getTime()/3600000))||age>=30*60000;
  }));
  due=branches.filter((_,i)=>checks[i]);
 }
 if(!due.length)return 0;
 const claimed:{id:string;branch:Branch;policy:Policy}[]=[];
 try{
  for(const b of due){
   const {data,error}=await db.from(runs).insert({branch:b.branch,slot,trigger:mode,status:"running",message:"Đang tính lịch giá 30 ngày.",policy:b.policy}).select("id").single();
   if(error?.code==="23505")continue;
   dbCheck(error);if(!data?.id)throw new Problem("Không tạo được nhật ký.");
   claimed.push({...b,id:data.id});
  }
  if(!claimed.length)return 0;
  const {data,error}=await db.rpc("rvg_team_read");
  if(error||!data||!Array.isArray(data.rows)||data.rev===undefined||data.rev===null)throw new Problem("Không đọc được lịch PMS.");
  const board=unpack(data.rows),rev=String(data.rev);
  const market=claimed.some(x=>x.policy.market)?await dailyMarket(db,today):null;
  for(const b of claimed){
   const m=b.policy.market?market:null,proposals=generate(board,b.branch,today,b.policy,m,now.getTime());
   const count=proposals.filter(p=>p.price!==null).length;
   const {error:write}=await db.from(runs).update({status:"done",finished_at:new Date().toISOString(),message:count+" / "+proposals.length+" ô có giá · 30 ngày · chưa gửi OTA.",proposals,market:m,policy:{...b.policy,_ap31:{engine:PRICING_ENGINE,rev,day:today,config:configHash(b.policy)}}}).eq("id",b.id);
   dbCheck(write);
  }
 }catch(e){
  const message=e instanceof Problem?e.message:"Không hoàn thành lần phân tích; chưa gửi OTA.";
  if(claimed.length)await db.from(runs).update({status:"error",message,finished_at:new Date().toISOString()}).in("id",claimed.map(c=>c.id)).eq("status","running");
  throw new Problem(message);
 }
 // Keep 30 days of audit messages but compact full price grids after 48h for branches
 // with a new successful snapshot; avoid excessive DB storage after switching to 5-minute checks.
 for(const b of claimed)await db.from(runs).update({proposals:[],market:null}).eq("branch",b.branch).eq("status","done").lt("started_at",new Date(now.getTime()-2*86400000).toISOString()).neq("proposals","[]");
 // Never touch bookings or finance.
 await db.from(runs).delete().lt("started_at",new Date(now.getTime()-30*86400000).toISOString());
 await db.from(markets).delete().lt("day",new Date(now.getTime()-30*86400000).toISOString().slice(0,10));
 return claimed.length;
}
export async function POST(req:Request){
 try{
  if(!process.env.NEXT_PUBLIC_SUPABASE_URL||!process.env.SUPABASE_SECRET_KEY)return json({error:"Máy chủ chưa cấu hình Supabase."},503);
  if(Number(req.headers.get("content-length")||0)>12000)return json({error:"Yêu cầu quá lớn."},413);
  const raw=await req.text();if(raw.length>12000)return json({error:"Yêu cầu quá lớn."},413);
  let p;try{p=JSON.parse(raw)}catch{return json({error:"Dữ liệu không hợp lệ."},400)}
  if(!p||typeof p!=="object")return json({error:"Dữ liệu không hợp lệ."},400);
  const db=connect();
  if(p.op==="cron"){
   if(!cronAuth(req))return json({error:"Không có quyền."},401);
   const {data,error}=await db.from(policies).select("branch,config").eq("enabled",true);dbCheck(error);
   const branches=(data||[]).flatMap(x=>{const policy=validatePolicy(x.config);return isBranch(x.branch)&&policy?.enabled?[{branch:x.branch,policy}]:[]});
   return json({processed:await run(db,branches,"cron"),sent:0});
  }
  const token=req.headers.get("authorization");if(!token?.startsWith("Bearer "))return json({error:"Vui lòng đăng nhập."},401);
  const {data:{user},error}=await db.auth.getUser(token.slice(7));
  if(error||!user)return json({error:"Phiên đăng nhập hết hạn."},401);
  const {data:member,error:memberError}=await db.from("rvg_members").select("role,enabled").eq("user_id",user.id).maybeSingle();
  if(memberError||member?.role!=="admin"||member.enabled!==true)return json({error:"Chỉ Admin được quản lý Autopilot."},403);
  if(!isBranch(p.branch))return json({error:"Chi nhánh không hợp lệ."},400);
  if(p.op==="status")return json(await state(db,p.branch));
  if(p.op==="save"){
   const policy=validatePolicy(p.policy);if(!policy)return json({error:"Kiểm tra giới hạn và giá sàn."},400);
   const {error:e}=await db.from(policies).upsert({branch:p.branch,enabled:policy.enabled,config:policy,updated_at:new Date().toISOString()});dbCheck(e);
   return json(await state(db,p.branch));
  }
  if(p.op==="run"){
   let policy=await getPolicy(db,p.branch);
   if(p.references!==undefined){
    const refs=validateReferences(p.references);if(!refs)return json({error:"Giá tham chiếu không hợp lệ."},400);
    // Seed missing types once from the current draft; never overwrite saved anchors or compound reductions.
    const added=Object.entries(refs).filter(([r])=>!policy.references[r as keyof typeof policy.references]);
    if(added.length){
     policy={...policy,references:{...policy.references,...Object.fromEntries(added)}};
     const {error:e}=await db.from(policies).upsert({branch:p.branch,enabled:policy.enabled,config:policy,updated_at:new Date().toISOString()});dbCheck(e);
    }
   }
   const done=await run(db,[{branch:p.branch,policy}],"manual");
   return json({...await state(db,p.branch),duplicate:!done});
  }
  return json({error:"Thao tác không hợp lệ."},400);
 }catch(e){return json({error:e instanceof Problem?e.message:"Autopilot chưa hoàn thành. Không có giá OTA nào được cập nhật."},e instanceof Problem?e.status:500)}
}
