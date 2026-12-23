"use client";
import {useEffect,useRef,useState} from "react";
import type {branchMetrics,previewGrid} from "./model";
import {controlRequest,encryptedBackup,downloadBackup} from "./client";
import "./control.css";
import HotelManager from "./HotelManager";
import RevenueIntelligence from "./RevenueIntelligence";
type Heart={source:string;seen_at:string;expected:boolean;offline:boolean;health:boolean};
type EventRow={source:string;kind:string;message:string;created_at:string;delivery:string};
type Run={status:string;trigger:string;started_at:string;finished_at:string|null;message:string};
type Job={jobname:string;schedule:string;active:boolean;last_status:string|null;last_start:string|null;last_end:string|null};
type Status={at:string;today:string;revision:number|null;facilities:{key:string;name:string;host:boolean;board:boolean}[];metrics:ReturnType<typeof branchMetrics>|null;heartbeats:Heart[]|null;events:EventRow[]|null;policies:Record<string,{enabled:boolean;autoSend:boolean;market:boolean}>|null;runs:Record<string,Run|null>;jobs:Job[]|null;push:{configured:boolean;devices:number|null;last:{status:string;finished_at:string|null}|null};telegram:{configured:boolean;group:boolean};counts:Record<string,number|null>;warnings:string[]};
type Preview={revision:number;today:string;market:string;rows:ReturnType<typeof previewGrid>;branch:string};
const names:Record<string,string>={rem:"REM Rivergate",refined:"Refined Saigon",benthanh:"Bến Thành",hikari:"Hikari Bùi Viện",system:"Hệ thống"};
const kinds:Record<string,string>={price:"Xác minh giá",booking:"Đổi booking",occupancy:"Công suất",ai:"AI",error:"Lỗi",offline:"Mất tín hiệu",recovered:"Phục hồi",report:"Báo cáo",activity:"AI báo cáo giờ"};
const money=(v:number|null|undefined)=>typeof v==="number"&&Number.isFinite(v)?v.toLocaleString("vi-VN")+" đ":"—";
const num=(v:number|null|undefined)=>typeof v==="number"?v.toLocaleString("vi-VN"):"—";
const date=(s:string|null|undefined)=>s?new Date(s).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"}):"—";
const pct=(v:number|null|undefined)=>typeof v==="number"?Math.round(v)+"%":"—";
const tones={good:"good",warn:"warn",bad:"bad",muted:"muted"} as const;
type Tone=keyof typeof tones;
function Badge({children,tone="muted"}:{children:React.ReactNode;tone?:Tone}){return <span className={"c50badge "+tone}>{children}</span>}
function Card({label,value,sub}:{label:string;value:React.ReactNode;sub:string}){return <div className="c50metric"><span>{label}</span><strong>{value}</strong><small>{sub}</small></div>}
function hbState(h:Heart|undefined,at:string){if(!h)return ["Chưa có tín hiệu","muted"] as const;if(!h.expected)return ["Tạm dừng","muted"] as const;
 if(h.offline||Date.parse(at)-Date.parse(h.seen_at)>15*60000)return ["Mất tín hiệu","bad"] as const;
 return h.health?["Có tín hiệu","good"] as const:["Đọc chưa khỏe","warn"] as const;}
export default function ControlCenter({go}:{go:(tab:string)=>void}){
 const [data,S]=useState<Status|null>(null),[err,E]=useState(""),[busy,B]=useState(true),[section,C]=useState("manager"),[filter,F]=useState("all");
 const [branch,BR]=useState<"rem"|"refined">("refined"),[preview,PV]=useState<Preview|null>(null),[room,RO]=useState("all"),[pvBusy,PB]=useState(false),[pvError,PE]=useState("");
 const [topic,Q]=useState("health"),[answer,AN]=useState(""),[askBusy,AB]=useState(false),[askError,AE]=useState("");
 const [password,P]=useState(""),[password2,P2]=useState(""),[backupBusy,BB]=useState(false),[backupMessage,BM]=useState("");
 const running=useRef(false),alive=useRef(true);
 async function refresh(){
  if(running.current)return;running.current=true;B(true);
  try{const r=await controlRequest<Status>({op:"status"});if(alive.current){S(r);E("")}}
  catch(e){if(alive.current)E(e instanceof Error?e.message:"Mất kết nối. Dữ liệu cũ giữ nguyên.")}
  finally{running.current=false;if(alive.current)B(false)}
 }
 useEffect(()=>{
  alive.current=true;void refresh();
  const timer=setInterval(()=>{if(document.visibilityState==="visible")void refresh()},60000);
  const focus=()=>{if(document.visibilityState==="visible")void refresh()};
  window.addEventListener("online",focus);document.addEventListener("visibilitychange",focus);
  return()=>{alive.current=false;clearInterval(timer);window.removeEventListener("online",focus);document.removeEventListener("visibilitychange",focus)}
 },[]);
 async function dryRun(){
  PB(true);PE("");PV(null);
  try{PV(await controlRequest<Preview>({op:"preview",branch},35000))}
  catch(e){PE(e instanceof Error?e.message:"Không tính được giá.")}
  finally{PB(false)}
 }
 async function ask(){
  AB(true);AE("");AN("");
  try{const d=await controlRequest<{answer:string;used:number;partial:boolean}>({op:"ask",topic},55000);AN(d.answer+(d.partial?"\n\nPhản hồi chưa đầy đủ.":"")+"\nLượt AI ghi nhận hôm nay: "+d.used)}
  catch(e){AE(e instanceof Error?e.message:"AI chưa trả lời.")}
  finally{AB(false)}
 }
 async function backup(){
  if(password.length<12||password!==password2){BM("Mật khẩu tối thiểu 12 ký tự; hai lần nhập phải giống nhau.");return}
  BB(true);BM("");
  try{
   const snapshot=await controlRequest<{revision:number}>({op:"backup"},45000);
   const enc=await encryptedBackup(snapshot,password);downloadBackup(enc);
   P("");P2("");BM("Đã tạo file mã hóa phiên bản "+snapshot.revision+". Hãy lưu cùng mật khẩu ở hai nơi tách biệt.");
  }catch(e){BM(e instanceof Error?e.message:"Sao lưu chưa hoàn thành.")}
  finally{BB(false)}
 }
 const menu=[["manager","AI Điều hành"],["overview","Giám sát"],["revenue","Doanh thu"],["pricing","Phân tích giá"],["intelligence","AI Revenue nâng cao"],["logs","Nhật ký"],["assistant","Trợ lý"],["backup","Sao lưu"]];
 const current=data?.metrics,events=data?.events||[];
 return <section className="c50">
  <div className="c50header"><div><h2>Trung tâm điều hành</h2><p>REM V6.0 · Trung tâm không trực tiếp ghi giá</p></div><button className="c50primary" disabled={busy} onClick={()=>void refresh()}>{busy?"Đang đồng bộ…":"↻ Làm mới"}</button></div>
  <div className="c50meta"><span>Đọc lúc: {date(data?.at)} (giờ VN)</span><span>PMS bản {data?.revision??"—"}</span>{err?<Badge tone="bad">Mất kết nối / dữ liệu cũ</Badge>:data?.warnings.length?<Badge tone="warn">Có dữ liệu thiếu</Badge>:data?<Badge tone="good">Máy chủ trả dữ liệu</Badge>:<Badge>Đang chờ</Badge>}</div>
  {err&&<p className="c50alert" role="alert">{err} · Tự kiểm tra lại khi có mạng; không ghi hay gửi lại giá.</p>}
  <div className="c50tabs" aria-label="Trung tâm điều hành">{menu.map(([k,t])=><button key={k} aria-pressed={section===k} onClick={()=>C(k)}>{t}</button>)}</div>
  {section==="manager"&&<HotelManager go={go}/>}
  {section==="overview"&&<>
   <div className="c50metrics">
    <Card label="Xác minh giá hôm nay" value={num(data?.counts.price)} sub="Sự kiện Noburi, không phải số ô giá"/>
    <Card label="Đổi booking hôm nay" value={num(data?.counts.booking)} sub="Đợt thay đổi PMS, không phải số đơn"/>
    <Card label="Cảnh báo hôm nay" value={num(data?.counts.error)} sub="Không đồng nghĩa lỗi đang còn"/>
    <Card label="Đề xuất AI hôm nay" value={num(data?.counts.ai)} sub="Lượt sự kiện, không phải số ô"/>
   </div>
   <div className="c50panel"><h3>Cơ sở</h3><div className="c50facilities">{(data?.facilities||[]).map(f=>{
    const h=data?.heartbeats?.find(x=>x.source===f.key),state=data?hbState(h,data.at):["Chưa có dữ liệu","muted"] as const;
    const policy=data?.policies?.[f.key],run=data?.runs[f.key],last=events.find(e=>e.source===f.key&&e.kind==="price");
    return <article key={f.key} className="c50facility"><div className="c50row"><strong>{f.name}</strong><Badge tone={f.host?"warn":state[1]}>{f.host?"Thuê Host · cần xác nhận":state[0]}</Badge></div>
     <small>Heartbeat: {date(h?.seen_at)}{f.key==="refined"?" · Tín hiệu trang REM":""}</small>
     <small>{policy?"Lập giá "+(policy.enabled?"bật":"tắt")+" · Tự gửi cấu hình "+(policy.autoSend?"bật":"tắt"):"Chưa đọc cấu hình tự gửi từ máy này"}</small>
     <small>{run?"Lần phân tích: "+date(run.finished_at||run.started_at)+" · "+run.status:"Chưa có lịch chạy máy chủ ở đây"}</small>
     <small>Xác minh gần nhất trong nhật ký: {date(last?.created_at)}</small>
     {!f.board&&<small>Chưa có số liệu tài chính riêng trong REM.</small>}
    </article>
   })}</div><p>Heartbeat là tín hiệu REM/PMS, không phải xác minh máy VPS đang bật hoặc giá public trên OTA.</p></div>
   <div className="c50columns"><div className="c50panel"><h3>Lịch máy chủ</h3>{data?.jobs===null?<p>Chưa đọc được lịch. Kiểm tra SQL Control Center.</p>:data?.jobs?.length?data.jobs.map(j=><div className="c50item" key={j.jobname}><div><strong>{j.jobname}</strong><small>{j.schedule} · Lần chạy {date(j.last_start)}</small><small>Trạng thái cron: {j.last_status||"Chưa có"} (không xác nhận HTTP đích thành công)</small></div><Badge tone={j.active?"good":"warn"}>{j.active?"Đã bật":"Đã tắt"}</Badge></div>):<p>Không có lịch được truy vấn.</p>}</div>
   <div className="c50panel"><h3>Kênh thông báo</h3><div className="c50item"><div><strong>Telegram</strong><small>{data?.telegram.group?"Có cấu hình nhóm":"Chưa cấu hình nhóm"}</small></div><Badge tone={data?.telegram.configured?"good":"warn"}>{data?.telegram.configured?"Đã cấu hình":"Chưa xác nhận"}</Badge></div><div className="c50item"><div><strong>REM Push</strong><small>Thiết bị đang bật: {num(data?.push.devices)} · Trạng thái cuối: {data?.push.last?.status||"—"}</small></div><Badge tone={data?.push.configured?"good":"warn"}>{data?.push.configured?"Đã cấu hình":"Chưa xác nhận"}</Badge></div><button onClick={()=>go("Thông báo điện thoại")}>Kiểm tra thông báo điện thoại</button><p>Trạng thái sent là dịch vụ nhận yêu cầu; hãy kiểm tra trên điện thoại.</p></div></div>
   <div className="c50panel"><h3>Khôi phục & kiểm tra</h3><p>Trung tâm tự đọc lại mỗi phút khi đang mở và khi mạng trở lại. Với cơ sở mất tín hiệu, kiểm tra VPS, Chrome, phiên REM/Noburi; không tự gửi lại giá chưa rõ kết quả.</p><button onClick={()=>go("Giá OTA")}>Mở Giá OTA để kiểm tra</button></div>
  </>}
  {section==="revenue"&&<><div className="c50panel"><h3>Doanh thu PMS tháng đến hiện tại</h3><p>{current?current.start+" đến "+data?.today:"Chưa đọc được PMS"} · Chỉ đơn đã check-in/check-out, theo cách tính Báo cáo hiện có.</p><div className="c50metrics"><Card label="Gross ghi nhận" value={money(current?.overall.gross)} sub="Không phải tiền thực nhận"/><Card label="Chi phí" value={money(current?.overall.cost)} sub="Gồm chi phí đã ghi và ước tính"/><Card label="Lợi nhuận theo PMS" value={money(current?.overall.profit)} sub="Chưa thay thế đối soát OTA"/><Card label="Công suất nội bộ" value={pct(current?.overall.occupancy)} sub="Tỷ lệ đêm nội bộ theo báo cáo"/></div></div>
   {current?.branches.map(b=><div className="c50panel" key={b.branch}><div className="c50row"><h3>{names[b.branch]}</h3><Badge>{b.internal} căn đang hoạt động</Badge></div><div className="c50row"><Card label="Gross theo chủ đơn" value={money(b.gross)} sub={b.orders+" đơn ghi nhận"}/></div><h4>Lịch 7 ngày · căn nội bộ đã xếp</h4>{b.days.map(d=><div className="c50barRow" key={d.date}><span>{d.date.slice(5)}</span><div className="c50bar"><i style={{width:Math.min(100,d.ratio??0)+"%"}}/></div><strong>{d.assigned}/{d.capacity}</strong><small>{d.pending} chờ</small></div>)}<p>Không cộng trùng căn Host vào tồn sở hữu. Số chờ xếp hiển thị riêng, không suy ra số phòng bán được.</p></div>)}
   <div className="c50panel"><h3>Các cơ sở ngoài REM</h3><p>Bến Thành, Hikari, Vinhomes và Phan Thiết hiện chưa có dữ liệu tài chính đầy đủ tại PMS này. Không hiển thị 0 như doanh thu thực tế. Chi phí dùng chung chỉ tính ở tổng, không tự phân bổ theo chi nhánh.</p></div></>}
  {section==="pricing"&&<><div className="c50panel"><h3>Phân tích 30 ngày · Refined / REM</h3><p>Đọc PMS và nguồn thị trường đã lưu; không gọi AI, không gửi giá. Dùng tốc độ tạo booking khi có dữ liệu và giới hạn giá hiện hành.</p><div className="c50actions"><select value={branch} onChange={e=>{BR(e.target.value as "rem"|"refined");PV(null)}} disabled={pvBusy}><option value="refined">Refined Saigon</option><option value="rem">REM Rivergate</option></select><button className="c50primary" disabled={pvBusy} onClick={()=>void dryRun()}>{pvBusy?"Đang tính…":"Tạo bản so sánh"}</button></div>{pvError&&<p className="c50alert">{pvError}</p>}</div>
   {preview&&<div className="c50panel"><div className="c50row"><h3>Bản PMS {preview.revision} · {preview.today}</h3><Badge tone="warn">Chỉ đề xuất</Badge></div><p>Thị trường: {preview.market}</p><div className="c50metrics"><Card label="Ô có đề xuất" value={preview.rows.filter(r=>r.candidate!==null).length} sub="Chưa xác minh OTA"/><Card label="Có nâng do booking" value={preview.rows.filter(r=>r.extra>0).length} sub="Không vượt biên giá"/><Card label="Bỏ qua" value={preview.rows.filter(r=>r.candidate===null).length} sub="Thiếu tồn, giá hoặc đã đầy"/></div><select value={room} onChange={e=>RO(e.target.value)}><option value="all">Tất cả hạng</option>{[...new Set(preview.rows.map(r=>r.room))].map(r=><option key={r}>{r}</option>)}</select>
   <div className="c50table"><table><thead><tr><th>Ngày / hạng</th><th>Đã xếp / tồn</th><th>Đơn mới 24h / 3d / 7d</th><th>Kế hoạch Autopilot</th><th>V5.1 đề xuất</th><th>Thực nhận ước tính</th><th>Giải thích</th></tr></thead><tbody>{preview.rows.filter(r=>room==="all"||r.room===room).map(r=><tr key={r.id}><td>{r.date}<br/>{r.room}</td><td>{r.assigned}/{r.capacity}<br/>{r.pending} chờ</td><td>{r.pickup.h24}/{r.pickup.d3}/{r.pickup.d7}<br/><small>{r.pickup.known}/{r.pickup.total} có mốc tạo</small></td><td>{money(r.current)}</td><td><strong>{money(r.candidate)}</strong>{r.extra>0&&<Badge tone="good">+{r.extra} điểm %</Badge>}</td><td>{money(r.receipt)}</td><td>{r.signal||r.reason}<br/><small>{r.basis}</small></td></tr>)}</tbody></table></div><p>Đếm đơn còn hiệu lực có mốc tạo, không phải pickup ròng gồm hủy. Cột thực nhận 80% chỉ cho giá public dự kiến Refined. Không áp dụng thử nghiệm lên giá thật.</p></div>}
   <div className="c50panel"><h3>Giá đa cơ sở & Host</h3><p>Giữ bộ quy tắc riêng Bến Thành, Hikari và xác nhận Host cho Vinhomes/Phan Thiết. Chưa đọc snapshot đa cơ sở từ máy chủ nên V5 không tự thay đổi các quy tắc này.</p><button onClick={()=>go("Giá OTA")}>Mở giá OTA hiện hành</button></div></>}
  {section==="intelligence"&&<RevenueIntelligence go={go}/>}
  {section==="logs"&&<div className="c50panel"><div className="c50row"><h3>40 sự kiện gần nhất</h3><select value={filter} onChange={e=>F(e.target.value)}><option value="all">Tất cả</option>{Object.entries(kinds).map(([k,n])=><option key={k} value={k}>{n}</option>)}</select></div>{data?.events===null?<p>Nhật ký chưa đọc được.</p>:events.filter(e=>filter==="all"||e.kind===filter).map((e,i)=><article className="c50event" key={e.created_at+e.kind+i}><div className="c50row"><strong>{names[e.source]||e.source} · {kinds[e.kind]||e.kind}</strong><Badge tone={e.kind==="error"||e.kind==="offline"?"bad":e.kind==="price"||e.kind==="recovered"?"good":"muted"}>{e.kind==="price"?"Đọc lại giá gốc":kinds[e.kind]||e.kind}</Badge></div><small>{date(e.created_at)} · Telegram: {e.delivery}</small><p>{e.message}</p></article>)}{!events.filter(e=>filter==="all"||e.kind===filter).length&&<p>Không có sự kiện trong danh sách.</p>}<p>Nhật ký giá chỉ có mẫu giá gốc cũ/mới nếu sự kiện chứa mẫu; không phải đầy đủ mọi ô trên OTA.</p></div>}
  {section==="assistant"&&<div className="c50panel"><h3>Trợ lý AI điều hành</h3><p>Hỏi theo dữ liệu tổng hợp hiện tại; chỉ gửi số liệu tổng hợp tới API AI, không gửi danh sách khách, điện thoại hoặc secret. Mỗi lần bấm sẽ gọi API và có thể phát sinh phí.</p><div className="c50actions"><select value={topic} onChange={e=>Q(e.target.value)} disabled={askBusy}><option value="health">Tình trạng hệ thống</option><option value="revenue">Doanh thu và công suất</option><option value="price">AI và trạng thái cập nhật giá</option><option value="errors">Lỗi cần ưu tiên kiểm tra</option></select><button className="c50primary" disabled={askBusy} onClick={()=>void ask()}>{askBusy?"Đang hỏi…":"Hỏi AI (có phí API)"}</button></div>{askError&&<p className="c50alert">{askError}</p>}{answer&&<div className="c50answer">{answer}</div>}</div>}
  {section==="backup"&&<div className="c50panel"><h3>Sao lưu PMS & chính sách giá</h3><p>Xuất phiên bản đã lưu trên máy chủ, mã hóa AES-256-GCM trong trình duyệt trước khi tải. Chỉ Admin. File có dữ liệu nội bộ; không chia sẻ. Không lưu mật khẩu hoặc tự khôi phục vào production.</p><div className="c50backup"><label>Mật khẩu mã hóa<input type="password" autoComplete="new-password" value={password} onChange={e=>P(e.target.value)} placeholder="Tối thiểu 12 ký tự"/></label><label>Nhập lại<input type="password" autoComplete="new-password" value={password2} onChange={e=>P2(e.target.value)}/></label><button className="c50primary" disabled={backupBusy} onClick={()=>void backup()}>{backupBusy?"Đang tạo bản sao…":"Tải bản sao mã hóa"}</button></div>{backupMessage&&<p role="status">{backupMessage}</p>}<p>Không phải sao lưu toàn bộ Supabase: không có Auth, Vault, credential, cron, bảng giám sát, lịch sử AI đầy đủ. Dùng công cụ giải mã offline kèm bộ cài để kiểm tra. Khôi phục dữ liệu cần kiểm tra trên bản thử nghiệm riêng.</p></div>}
 </section>
}
