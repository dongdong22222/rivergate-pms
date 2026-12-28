import {comparePlans} from "../../team/agents/decisions";
import {createClient} from "@supabase/supabase-js";
import {unpack} from "../../team/alerts/unpack";
import {branchMetrics,previewGrid} from "../../team/control/model";
import {defaults,validatePolicy,selloutStage,type Market,type Run} from "../../team/rates/autopilotModel";
import {vnToday} from "../../team/rates/priceModel";
import {propertyKeys,properties} from "../../team/rates/multi/model";
import {isHost} from "../../team/rates/multi/host";
import {forecast} from "../../team/rates/intelligence";
import {historyTable,summarizeObservations,type Observation} from "../../team/control/multiHistory";
import {rev52Table,combine52,type Calendar52,type Bookings52} from "../../team/control/revenue52";
export const maxDuration=60;
const json=(v:unknown,status=200)=>Response.json(v,{status,headers:{"Cache-Control":"no-store"}});
const connect=()=>createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SECRET_KEY!,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
type DB=ReturnType<typeof connect>;
const events="rem_notify_v46_event",states="rem_notify_v46_state",runs="rvg_price_autopilot_runs",policies="rvg_price_autopilot_policy";
const eventKinds=["price","booking","occupancy","ai","error","offline","recovered","report","activity"];
async function snapshot(db:DB){
 const r=await db.rpc("rvg_team_read");
 if(r.error||!r.data||!Array.isArray(r.data.rows)||r.data.rev===undefined)throw Error("PMS");
 return r.data;
}
async function status(db:DB){
 const today=vnToday(), since=new Date(today+"T00:00:00+07:00").toISOString();
 const [state,ev,policy,refined,rem,cron,push,delivery,pms,...counts]=await Promise.all([
  db.from(states).select("source,seen_at,expected,offline,health").in("source",["refined","benthanh","hikari"]),
  db.from(events).select("source,kind,message,created_at,delivery").in("kind",eventKinds).order("created_at",{ascending:false}).limit(40),
  db.from(policies).select("branch,config,updated_at"),
  db.from(runs).select("id,branch,trigger,started_at,finished_at,status,message").eq("branch","refined").order("started_at",{ascending:false}).limit(1).maybeSingle(),
  db.from(runs).select("id,branch,trigger,started_at,finished_at,status,message").eq("branch","rem").order("started_at",{ascending:false}).limit(1).maybeSingle(),
  db.rpc("rem_control_v50_jobs"),
  db.from("rem_push_v48_device").select("id",{head:true,count:"exact"}).eq("active",true),
  db.from("rem_push_v48_delivery").select("status,finished_at").order("created_at",{ascending:false}).limit(1).maybeSingle(),
  snapshot(db).then(data=>({data,error:null})).catch(()=>({data:null,error:"PMS"})),
  ...eventKinds.map(kind=>db.from(events).select("id",{head:true,count:"exact"}).eq("kind",kind).gte("created_at",since))
 ]);
 const metrics=pms.data?branchMetrics(unpack(pms.data.rows),today):null;
 const config=Object.fromEntries((policy.data||[]).map(r=>[r.branch,{enabled:r.config?.enabled===true,autoSend:r.config?.autoSend===true,market:r.config?.market===true}]));
 const facilities=[
  {key:"rem",name:"REM Rivergate",host:false,board:true},
  {key:"refined",name:"Refined Saigon",host:false,board:true},
  ...propertyKeys.filter(k=>k!=="rem").map(k=>({key:k,name:properties[k].branch,host:isHost(k),board:false}))
 ];
 return {at:new Date().toISOString(),today,revision:pms.data?.rev??null,metrics,facilities,
  heartbeats:state.error?null:state.data,events:ev.error?null:ev.data,policies:policy.error?null:config,
  runs:{rem:rem.error?null:rem.data,refined:refined.error?null:refined.data},jobs:cron.error?null:cron.data,
  push:{configured:!!process.env.REM_PUSH_PUBLIC_KEY&&!!process.env.REM_PUSH_PRIVATE_KEY&&!!process.env.REM_PUSH_SUBJECT,devices:push.error?null:push.count,last:delivery.error?null:delivery.data},
  telegram:{configured:!!process.env.REM_TELEGRAM_BOT_TOKEN&&!!process.env.REM_TELEGRAM_CHAT_ID,group:!!process.env.REM_TELEGRAM_GROUP_CHAT_ID},
  counts:Object.fromEntries(eventKinds.map((k,i)=>[k,counts[i].error?null:counts[i].count])),
  warnings:[state.error?"heartbeats":null,ev.error?"events":null,policy.error?"policies":null,refined.error||rem.error?"runs":null,cron.error?"jobs":null,push.error||delivery.error?"push":null,pms.error?"PMS":null].filter(Boolean)
 };
}
export async function POST(req:Request){
 try{
  if(!process.env.NEXT_PUBLIC_SUPABASE_URL||!process.env.SUPABASE_SECRET_KEY)return json({error:"Thiếu Supabase."},503);
  const raw=await req.text();if(raw.length>4000)return json({error:"Dữ liệu quá lớn."},413);
  let p;try{p=JSON.parse(raw)}catch{return json({error:"JSON không hợp lệ."},400)}
  if(!p||typeof p!=="object")return json({error:"Dữ liệu không hợp lệ."},400);
  const auth=req.headers.get("authorization");if(!auth?.startsWith("Bearer "))return json({error:"Vui lòng đăng nhập."},401);
  const db=connect(),u=await db.auth.getUser(auth.slice(7)),user=u.data.user;
  if(u.error||!user)return json({error:"Phiên hết hạn."},401);
  const member=await db.from("rvg_members").select("role,enabled").eq("user_id",user.id).maybeSingle();
  if(member.error||member.data?.role!=="admin"||!member.data.enabled)return json({error:"Chỉ Admin."},403);
  if(p.op==="planReview"){
   const today=vnToday(),now=Date.now();
   const history=await Promise.all((["rem","refined"] as const).map(async branch=>{
    const r=await db.from(runs).select("finished_at,proposals,policy").eq("branch",branch).eq("status","done").order("finished_at",{ascending:false}).limit(2);
    if(r.error)throw Error("history");
    return comparePlans(branch,r.data??[],today,now);
   }));
   return json({today,rows:history.flat()});
  }
  if(p.op==="status")return json(await status(db));
  if(p.op==="manager"){
   const today=vnToday(),now=Date.now();
   const [config,run,live,ev,pms]=await Promise.all([
    db.from(policies).select("config").eq("branch","refined").maybeSingle(),
    db.from(runs).select("finished_at,proposals,policy").eq("branch","refined").eq("status","done").order("started_at",{ascending:false}).limit(1).maybeSingle(),
    db.from(rev52Table).select("branch,kind,payload").eq("kind","calendar"),
    db.from(events).select("source,created_at").eq("kind","price").order("created_at",{ascending:false}).limit(100),
    snapshot(db)
   ]);
   if(config.error||run.error||live.error||ev.error)return json({error:"Chưa đọc đủ dữ liệu điều hành."},503);
   const cfg=validatePolicy(config.data?.config)||defaults,prior=run.data as Pick<Run,"finished_at"|"proposals"|"policy">|null;
   const fresh=!!prior?.finished_at&&now-Date.parse(prior.finished_at)<3600000;
   const plan=fresh&&JSON.stringify(validatePolicy(prior?.policy))===JSON.stringify(cfg)?prior?.proposals||[]:[];
   const verified=(branch:string)=>ev.data?.find(e=>e.source===branch)?.created_at??null;
   const ref=previewGrid(unpack(pms.rows),"refined",today,cfg,null,now).filter(r=>r.date===today);
   const branches:{branch:string;name:string;status:string;verified:string|null;rows:{room:string;free:number|null;unit:string;stage:number;price:number|null;action:string;note:string}[]}[]=[{branch:"refined",name:"Refined Saigon",status:cfg.enabled&&cfg.autoSend?(cfg.sellout?"Xả phòng bật trong cấu hình":"Autopilot bật; xả phòng tắt"):"Chưa bật tự gửi",verified:verified("refined"),rows:ref.map(r=>{
    const free=r.capacity?Math.max(0,r.capacity-r.assigned-r.pending):null;
    const q=plan.find(x=>x.room===r.room&&x.date===today);
    const stage=cfg.sellout&&free&&cfg.floors[r.room]?Math.min(cfg.down,selloutStage(now,1-free/r.capacity)):0;
    return {room:r.room,free,unit:"căn",stage,price:q?.price??null,action:free===null?"Xác minh tồn / Host":free===0?"Đủ sức chứa":stage?"Ưu tiên xả phòng":"Theo dõi nhu cầu",note:!cfg.floors[r.room]?"Thiếu sàn tự gửi":!q?"Chờ kế hoạch mới":"Còn kiểm tra tồn OTA và giới hạn khi ghi"};
   })}];
   for(const branch of propertyKeys){
    const cal=live.data?.find(r=>r.branch===branch)?.payload as Calendar52|undefined;
    const v=combine52(branch,today,cal??null,null,now),host=isHost(branch);
    const rows=v.cells.filter(r=>r.date===today).map(r=>{
     const free=v.live&&r.pms?r.pms.free:null;
     const ok=!host&&r.write&&r.closed===false&&!!r.available&&free!==null&&free>0;
     return {room:r.room,free,unit:r.unit,stage:ok?selloutStage(now,r.pms!.booked/r.pms!.total):0,price:v.live?r.price:null,action:host?"Chờ xác nhận Host":!v.live?"Đợi lịch mới":free===0?"Đủ sức chứa":ok?"Ưu tiên bán hôm nay":"Kiểm tra mapping / trạng thái",note:host?"Không tự ghi":ok?"Cần quyền và mốc giá trên VPS":"Không tự mở bán"};
    });
    branches.push({branch,name:properties[branch].branch,status:host?"Chỉ theo dõi":v.live?"Lịch PMS mới · kiểm tra quyền VPS":"Chờ đồng bộ",verified:verified(branch),rows});
   }
   return json({today,at:new Date(now).toISOString(),branches});
  }

  if(p.op==="intelligence"&&(p.branch==="rem"||p.branch==="refined")){
   const today=vnToday(),data=await snapshot(db);
   const remote=await db.from(rev52Table).select("payload").eq("branch",p.branch).eq("kind","bookings").maybeSingle();
   const source=remote?.data?.payload as Bookings52|undefined;
   return json({mode:"pms",revision:data.rev,at:new Date().toISOString(),...forecast(unpack(data.rows),p.branch,today,Date.now()),source:source?{at:source.at,seen:source.seen,uncertain:source.uncertain,excluded:source.excluded,historyStart:source.historyStart}:null});
  }
  if(p.op==="intelligence"&&propertyKeys.includes(p.branch)){
   const today=vnToday(),[h,live]=await Promise.all([
    db.from(historyTable).select("*").eq("branch",p.branch).gte("stay_day",today).order("observed_at",{ascending:false}).limit(1000),
    db.from(rev52Table).select("kind,payload").eq("branch",p.branch)
   ]);
   if(live.error)return json({error:"Chưa đọc được lịch V5.2. Kiểm tra SQL cài đặt."},503);
   const cal=live.data?.find(r=>r.kind==="calendar")?.payload as Calendar52|undefined,book=live.data?.find(r=>r.kind==="bookings")?.payload as Bookings52|undefined;
   return json({mode:"multi",branch:p.branch,today,at:new Date().toISOString(),rows:h.error?[]:summarizeObservations(h.data as Observation[]),schedule:combine52(p.branch,today,cal??null,book??null)});
  }
  if(p.op==="preview"&&(p.branch==="rem"||p.branch==="refined")){
   const today=vnToday(),data=await snapshot(db);
   const [policy,market]=await Promise.all([db.from(policies).select("config").eq("branch",p.branch).maybeSingle(),db.from("rvg_price_autopilot_market").select("result").eq("day",today).maybeSingle()]);
   if(policy.error)return json({error:"Không đọc được chính sách Autopilot."},503);
   const cfg=policy.data?validatePolicy(policy.data.config):defaults;
   if(!cfg)return json({error:"Chính sách hiện tại không hợp lệ."},409);
   const cached=market.error?null:market.data?.result as Market|null;
   const m=cfg.market&&cached&&Array.isArray(cached.quotes)?cached:null;
   return json({branch:p.branch,today,revision:data.rev,market:m?.status||"Không có nguồn thị trường lưu hôm nay.",rows:previewGrid(unpack(data.rows),p.branch,today,cfg,m,Date.now()),mode:"dry-run"});
  }
  if(p.op==="ask"){
   const topics={health:"Tình trạng hệ thống và bước kiểm tra ưu tiên?",revenue:"Tóm tắt Gross và công suất tháng đến hiện tại, lưu ý thiếu dữ liệu?",price:"Đánh giá tình trạng phân tích và xác minh giá; cần chú ý gì?",errors:"Cần kiểm tra lỗi và mất tín hiệu ở đâu?",
   "agent-director":"Bạn là Director AI. Lập kế hoạch ưu tiên cho hôm nay, giao nhiệm vụ cho các vai trò và chỉ rõ điều kiện kiểm tra kết quả.",
   "agent-market":"Bạn là Market AI. Đánh giá dữ liệu thị trường có sẵn, độ tươi và thiếu sót; nếu thiếu dữ liệu cạnh tranh, nêu cần thu thập gì, không bịa giá.",
   "agent-revenue":"Bạn là Revenue AI. Phân tích Gross, công suất và nhu cầu; nêu cơ hội và chỉ số cần kiểm tra, không đặt mức giá khi chưa xác minh giá sàn.",
   "agent-sales":"Bạn là Sales AI. Phân tích cơ hội bán phòng từ dữ liệu tồn và đề xuất kiểm tra chiến lược, không tự mở bán, không suy số phòng trống từ OTA.",
   "agent-operations":"Bạn là Operations AI. Xác định ưu tiên xếp phòng và xác minh PMS, không tự xếp hoặc thay đổi booking.",
   "agent-finance":"Bạn là Finance AI. Phân tích chỉ số tài chính kế toán REM, phân biệt Gross và thực nhận, thiếu chi phí và phí OTA, không chuyển tiền.",
   "agent-ota":"Bạn là OTA AI. Kiểm tra trạng thái Autopilot, quy tắc kênh và xác minh, không gửi lại giá hoặc thay đổi tồn.",
   "agent-customer":"Bạn là Customer AI. Lập checklist hỗ trợ khách đến/đang ở và yêu cầu thông tin cần xác minh. Không tự nhắn, không nêu dữ liệu cá nhân.",
   "agent-security":"Bạn là Security AI. Kiểm tra tín hiệu và trạng thái lỗi, ưu tiên cách xác minh và phục hồi an toàn, không thực thi hoặc vô hiệu hóa bảo mật."
   } as const;
   if(typeof p.topic!=="string"||!Object.hasOwn(topics,p.topic))return json({error:"Chọn câu hỏi có sẵn."},400);
   const agent=p.topic.startsWith("agent-");
   const branch=agent?p.branch:"all";
   if(agent&&(typeof branch!=="string"||!["all","rem","refined","benthanh","hikari","vinhome","phanthiet"].includes(branch)))return json({error:"Chi nhánh không hợp lệ."},400);
   const key=process.env.OPENAI_API_KEY;if(!key)return json({error:"Chưa có OPENAI_API_KEY."},503);
   const current=await status(db);
   const context={today:current.today,metrics:current.metrics,counts:current.counts,
    heartbeats:current.heartbeats,policies:current.policies,
    jobs:current.jobs,runs:Object.fromEntries(Object.entries(current.runs).map(([k,v])=>[k,v?{status:v.status,started_at:v.started_at,finished_at:v.finished_at}:null])),
    push:current.push,telegram:current.telegram,warnings:current.warnings};
   let extra:unknown=null;
   if(agent){
    const [market,calendars]=await Promise.all([db.from("rvg_price_autopilot_market").select("result").eq("day",current.today).maybeSingle(),db.from(rev52Table).select("branch,payload").eq("kind","calendar")]);
    // Only a cache status, never infer actual competitor prices or fresh public availability.
    const cache=market.error?null:market.data?.result;
    extra={scope:branch,marketCache:cache?{status:typeof cache.status==="string"?cache.status.slice(0,120):"Có bản ghi",quoteCount:Array.isArray(cache.quotes)?cache.quotes.length:null}:null,
      facility:current.facilities.filter(f=>branch==="all"||f.key===branch),
      occupancy:calendars.error?null:propertyKeys.filter(k=>branch==="all"||k===branch).map(k=>{
        const cal=calendars.data?.find(r=>r.branch===k)?.payload as Calendar52|undefined;
        const v=combine52(k,current.today,cal??null,null,Date.now());
        return {branch:k,live:v.live,host:isHost(k),rows:v.live?v.cells.filter(r=>r.date===current.today).map(r=>({room:r.room,unit:r.unit,pms:r.pms?{booked:r.pms.booked,total:r.pms.total,free:r.pms.free}:null,closed:r.closed,available:r.available})):[]};
      })};
   }
   const scopedContext=agent&&branch!=="all"?{today:current.today,metrics:current.metrics?.branches.find(b=>b.branch===branch)??null,heartbeats:current.heartbeats?.filter(h=>h.source===branch)??null,policy:current.policies?.[branch]??null,run:context.runs[branch]??null,warnings:current.warnings}:context;
   const q=await db.rpc("rvg_take_price_ai_quota",{p_day:current.today});
   if(q.error||typeof q.data!=="number"||q.data<1)return json({error:"Chưa ghi nhận được lượt AI. Không gọi API."},503);
   const r=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},
    body:JSON.stringify({model:process.env.REM_AI_MODEL||"gpt-6.1-terra",store:false,max_output_tokens:900,instructions:"Trợ lý điều hành REM. Trả lời ngắn, tiếng Việt, chỉ dựa trên dữ liệu tổng hợp được cung cấp. Không suy ra giá public đã lên OTA, không giả định phần thiếu là 0, không kết luận VPS đang chạy chỉ từ cron hoặc dữ liệu cũ. Gross PMS không phải thực nhận. Lỗi trong ngày không nhất thiết còn tồn tại. Không đề xuất tự gửi lại giá chưa xác minh. Không thực hiện thao tác. Không bịa dữ liệu hoặc giá cạnh tranh. Với yêu cầu theo chi nhánh, chỉ dùng dữ liệu gắn đúng cơ sở; không dùng tổng hệ thống thay số riêng. Tối đa 5 mục: bằng chứng, ưu tiên, hành động cần người duyệt, điều kiện kiểm tra, thiếu dữ liệu.",input:JSON.stringify({question:topics[p.topic as keyof typeof topics],scope:branch,context:scopedContext,extra})}),signal:AbortSignal.timeout(45000)});
   if(!r.ok)return json({error:"AI chưa trả lời (HTTP "+r.status+"). Không tự gọi lại."},502);
   const reply=await r.json();
   const answer=(Array.isArray(reply.output)?reply.output:[]).flatMap((x:any)=>x?.type==="message"&&Array.isArray(x.content)?x.content:[]).filter((x:any)=>x?.type==="output_text"&&typeof x.text==="string").map((x:any)=>x.text).join("\n").slice(0,5000);
   if(!answer)return json({error:"AI chưa trả lời đầy đủ."},502);
   return json({answer,used:q.data,partial:reply.status!=="completed"});
  }
  if(p.op==="backup"){
   // Read the committed PMS snapshot. No auth users, credentials, token, Vault or push endpoints.
   const data=await snapshot(db);
   const policy=await db.from(policies).select("branch,config,updated_at");
   if(policy.error)return json({error:"Chưa sao lưu đầy đủ chính sách giá."},503);
   return json({format:"REM-PMS-SNAPSHOT-50",createdAt:new Date().toISOString(),revision:data.rev,today:vnToday(),rows:data.rows,policy:policy.data||[]});
  }
  return json({error:"Thao tác không hợp lệ."},400);
 }catch{return json({error:"Chưa đọc được trung tâm điều hành. Không thay đổi dữ liệu, giá hay tồn."},503)}
}
