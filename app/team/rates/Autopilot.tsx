"use client";
import {useEffect,useState} from "react";
import {db} from "../../Access";
import {BRANCH_NAMES,type Branch} from "../branches";
import {HORIZON,defaults,validatePolicy,largeRoom,priceDraftEligible,unknownStockLabel,type Policy,type Run,type Proposal,type References} from "./autopilotModel";
import {PRICE_ROOMS,dateAdd} from "./priceModel";
type State={policy:Policy;runs:Run[];cronConfigured:boolean;scheduleReady?:boolean;duplicate?:boolean};
const money=(v:number|null)=>v===null?"—":v.toLocaleString("vi-VN")+" ₫";
const fmt=(s:string)=>new Date(s).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",dateStyle:"short",timeStyle:"short"});
const label=(r:string)=>r==="Studio sofa"?"Studio Sofa Bed":r;
async function action(branch:Branch,op:string,policy?:Policy,signal?:AbortSignal,references?:References):Promise<State>{
 const token=(await db().auth.getSession()).data.session?.access_token;
 if(!token)throw Error("Phiên đăng nhập hết hạn.");
 const r=await fetch("/api/price-autopilot",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({op,branch,policy,references}),signal:signal??AbortSignal.timeout(65000)});
 const x=await r.json();if(!r.ok)throw Error(x.error||"Không lấy được Autopilot.");
 if(!validatePolicy(x.policy)||!Array.isArray(x.runs))throw Error("Kết quả chưa hợp lệ.");
 return x;
}
export default function Autopilot({branch,today,onApply,draftRefs}:{branch:Branch;today:string;onApply:(rows:Proposal[])=>void;draftRefs:References}){
 const [data,setData]=useState<State|null>(null),[policy,setPolicy]=useState<Policy>(defaults),[busy,setBusy]=useState("load"),[error,setError]=useState(""),[notice,setNotice]=useState(""),[expanded,setExpanded]=useState(false),[span,setSpan]=useState(10),[offset,setOffset]=useState(0),[filter,setFilter]=useState<"all"|"large"|"small">(branch==="rem"?"large":"all");
 useEffect(()=>{
  const ac=new AbortController();action(branch,"status",undefined,ac.signal).then(v=>{if(!ac.signal.aborted){setData(v);setPolicy(validatePolicy(v.policy)!)}}).catch(e=>{if(!ac.signal.aborted)setError(e.message)}).finally(()=>{if(!ac.signal.aborted)setBusy("")});
  return ()=>ac.abort();
 },[branch]);
 async function submit(op:"status"|"save"|"run"){
  if(busy)return;
  setBusy(op);setError("");setNotice("");
  try{
   const v=await action(branch,op,op==="save"?policy:undefined,undefined,op==="run"?draftRefs:undefined);setData(v);setPolicy(validatePolicy(v.policy)!);
   if(op==="save")setNotice("Đã lưu cấu hình riêng của "+BRANCH_NAMES[branch]+".");
   if(op==="run"){
    const latest=v.runs.find(r=>r.status==="done");
    const n=latest?.proposals.filter(r=>r.price!==null).length??0;
    setNotice(v.duplicate?"Đã có lần chạy thủ công trong 5 phút này. Hiển thị kết quả gần nhất.":n?"Đã tạo "+n+" giá đề xuất. Chưa gửi OTA.":"Đã phân tích nhưng chưa đủ dữ liệu giá hoặc đã đủ sức chứa; không gửi OTA.");
   }
  }catch(e){setError(e instanceof Error?e.message:"Chưa hoàn thành.")}finally{setBusy("")}
 }
 const last=data?.runs[0],run=data?.runs.find(x=>x.status==="done");
 const rows=run?.proposals.filter(p=>p.date>=today&&p.date<dateAdd(today,HORIZON))||[];
 const valid=rows.filter(x=>x.price!==null);
 const visibleRooms=PRICE_ROOMS.filter(r=>filter==="all"||(filter==="large"?largeRoom(r):!largeRoom(r)));
 const visibleRows=rows.filter(x=>visibleRooms.includes(x.room));
 const safe=visibleRows.filter(x=>x.price!==null&&priceDraftEligible(x.room,x.demand));
 const host=valid.filter(x=>x.demand.capacity===0&&largeRoom(x.room)).length;
 const priceOnly=safe.filter(x=>x.demand.capacity===0).length;
 const days=Array.from({length:Math.min(span,HORIZON-offset)},(_,i)=>dateAdd(today,offset+i));
 const rangeFmt=(d:string)=>d.slice(8)+"/"+d.slice(5,7);
 const lastCron=data?.runs.find(r=>r.trigger==="cron"&&r.status==="done");
 const partial=!!run&&rows.length<PRICE_ROOMS.length*HORIZON;
 const dirty=!!data&&JSON.stringify(policy)!==JSON.stringify(validatePolicy(data.policy));
 // The server schedules all pricing work independently. Refresh this display only while visible.
 useEffect(()=>{
  if(busy||dirty||!data?.policy.enabled)return;
  let ac:AbortController|null=null;
  const timer=setInterval(()=>{
   if(document.visibilityState!=="visible"||ac)return;
   ac=new AbortController();
   const signal=ac.signal;
   action(branch,"status",undefined,signal).then(v=>{if(!signal.aborted){setData(v);setPolicy(validatePolicy(v.policy)!);}}).catch(()=>{}).finally(()=>{ac=null});
  },60000);
  return ()=>{clearInterval(timer);ac?.abort()};
 },[branch,busy,dirty,data?.policy.enabled]);
 const lastStatus=last?.status==="running"?(Date.now()-Date.parse(last.started_at)>120000?"Chưa hoàn tất · chờ khung tiếp theo":"Đang tính"):last?.status==="done"?"Hoàn thành":last?"Lỗi":"Chưa chạy";
 return <section className="p26-panel ap30" aria-label="Revenue Autopilot">
  <div className="ap30-head"><div><div className="ap30-eyebrow">REVENUE AUTOPILOT</div><h2>AI quản lý giá 30 ngày</h2><p>{rangeFmt(today)} – {rangeFmt(dateAdd(today,HORIZON-1))} · {BRANCH_NAMES[branch]} · tự lưu kế hoạch giá trên máy chủ</p></div><div className="ap30-actions"><span className="ap30-lock">Chưa tự đẩy OTA</span><button disabled={!!busy} onClick={()=>submit("status")}>{busy==="status"?"Đang tải…":"↻ Làm mới"}</button><button className="p26-primary" disabled={!!busy||!data||dirty} onClick={()=>submit("run")}>{busy==="run"?"Đang phân tích…":"Tạo đề xuất ngay"}</button></div></div>
  <div className="ap30-kpis"><div><small>Lịch tự động</small><strong>{data?.policy.enabled?data.cronConfigured?data.scheduleReady?"Đã cài lịch 5 phút":"Cần cài lịch 5 phút":"Thiếu khóa lịch":data?"Tạm dừng":"—"}</strong><span>{lastCron?"Tự chạy "+fmt(lastCron.started_at):"Kiểm tra thay đổi mỗi 5 phút"}</span></div><div><small>Kế hoạch 30 ngày có giá</small><strong>{run?valid.length+"/"+(PRICE_ROOMS.length*HORIZON):"—"}</strong><span>{host?host+" ô 2PN/3PN chỉ lập giá":"Chỉ đề xuất, chưa đăng bán"}</span></div><div><small>Tra thị trường AI</small><strong>{data?.policy.market?"1 lần/ngày":"Tắt"}</strong><span>Dùng chung hai chi nhánh · có phí API</span></div><div><small>Lần chạy gần nhất</small><strong>{lastStatus}</strong><span>{last?fmt(last.started_at):"Chưa có nhật ký"}</span></div></div>
  {error&&<div role="alert" className="p26-message p26-warn">{error}</div>}{notice&&<div role="status" className="p26-message p26-success">{notice}</div>}
  <div className="ap30-settings"><div className="ap30-settinghead"><div><h3>Quy tắc vận hành</h3><p>Giới hạn tính trên giá tham chiếu gốc, không giảm cộng dồn mỗi lần chạy.</p></div><button onClick={()=>setExpanded(v=>!v)}>{expanded?"Thu gọn":"Cấu hình"}</button></div>
   {expanded&&<><div className="ap30-form">
    <label className="ap30-switch"><input type="checkbox" checked={policy.enabled} disabled={!data||!!busy} onChange={e=>setPolicy({...policy,enabled:e.target.checked})}/><span><b>Tự cập nhật kế hoạch giá</b><small>Kiểm tra đơn/đổi lịch mỗi 5 phút, không cần mở REM. Không gửi OTA.</small></span></label>
    <label className="ap30-switch"><input type="checkbox" checked={policy.market} disabled={!data||!!busy} onChange={e=>setPolicy({...policy,market:e.target.checked})}/><span><b>Tự tra giá thị trường bằng AI</b><small>1 lần/ngày toàn hệ thống, tìm giá có nguồn trong 30 ngày, không bịa giá.</small></span></label>
    <label className="p26-field">Giảm tối đa (%)<input type="number" min="0" max="30" value={policy.down} disabled={!!busy} onChange={e=>setPolicy({...policy,down:Math.max(0,Math.min(30,Math.trunc(+e.target.value)||0))})}/></label>
    <label className="p26-field">Tăng tối đa (%)<input type="number" min="0" max="30" value={policy.up} disabled={!!busy} onChange={e=>setPolicy({...policy,up:Math.max(0,Math.min(30,Math.trunc(+e.target.value)||0))})}/></label>
   </div><div className="ap30-settinghead" style={{marginTop:16}}><div><h3>Giá tham chiếu dự phòng (khách thấy / đêm)</h3><p>Khi thiếu dữ liệu, lần tạo đề xuất sẽ lưu một lần giá trung vị theo hạng từ bản nháp hiện có nếu chưa đặt. Không lấy giá đề xuất mới làm giá gốc.</p></div></div><div className="ap30-floors">{PRICE_ROOMS.map(r=><label className="p26-field" key={r}>Tham chiếu {label(r)} (₫)<input type="text" inputMode="numeric" placeholder={draftRefs[r]?"Bản nháp: "+draftRefs[r]?.toLocaleString("vi-VN"):"Tự dùng đơn PMS"} value={policy.references[r]?.toLocaleString("vi-VN")||""} disabled={!!busy} onChange={e=>{const n=Number(e.target.value.replace(/[^0-9]/g,"").slice(0,8)),references={...policy.references};if(n)references[r]=n;else delete references[r];setPolicy({...policy,references})}}/></label>)}</div><div className="ap30-settinghead" style={{marginTop:16}}><div><h3>Giá sàn</h3><p>Giới hạn giảm giá khi có số tiền tham chiếu.</p></div></div><div className="ap30-floors">{PRICE_ROOMS.map(r=><label className="p26-field" key={r}>Giá sàn {label(r)} (₫)<input type="text" inputMode="numeric" placeholder="Chưa đặt" value={policy.floors[r]?.toLocaleString("vi-VN")||""} disabled={!!busy} onChange={e=>{const n=Number(e.target.value.replace(/[^0-9]/g,"").slice(0,8)),floors={...policy.floors};if(n)floors[r]=n;else delete floors[r];setPolicy({...policy,floors})}}/></label>)}</div><div className="p26-bulkfoot"><span>Giá sàn tùy chọn cho đề xuất. Muốn gửi tự động sau này phải có giá sàn và tồn OTA/Host được xác minh.</span><button className="p26-primary" disabled={!data||!!busy||!dirty||!validatePolicy(policy)} onClick={()=>submit("save")}>{busy==="save"?"Đang lưu…":"Lưu cấu hình"}</button></div></>}
  </div>
  {run?<><div className="ap30-settinghead"><div><h3>Kế hoạch giá tự động · 30 ngày</h3><p>{fmt(run.started_at)} · {run.market?.status||"Dùng giá PMS và tham chiếu; không tra web."}</p></div><button className="p26-primary" disabled={!safe.length||!!busy} onClick={()=>{onApply(safe)}}>Chép {safe.length} giá vào bản nháp</button></div>
   {partial&&<div className="p26-message p26-warn">Kết quả cũ chưa đủ 30 ngày. Tạo đề xuất ngay hoặc đợi lịch tự động làm mới.</div>}
   <div className="ap31-range"><div className="ap31-types" role="group" aria-label="Lọc hạng đề xuất">{([["all","Tất cả hạng"],["large","2PN & 3PN"],["small","Studio & Sofa Bed"]] as const).map(([v,t])=><button key={v} aria-pressed={filter===v} onClick={()=>setFilter(v)}>{t}</button>)}</div><span>{safe.length} giá có thể chép{priceOnly?" · "+priceOnly+" ô chỉ lập giá":""}. Chép sẽ thay giá bản nháp ở các ô này.</span></div>
   <div className="ap31-range"><span><strong>{rangeFmt(days[0])} – {rangeFmt(days[days.length-1])}</strong> · {visibleRows.length}/{visibleRooms.length*HORIZON} ô đã tính</span><div><button aria-label="Khoảng giá trước" disabled={offset===0} onClick={()=>setOffset(o=>Math.max(0,o-span))}>←</button>{[10,30].map(n=><button key={n} aria-pressed={span===n} onClick={()=>{setSpan(n);setOffset(0)}}>{n} ngày</button>)}<button aria-label="Khoảng giá sau" disabled={offset+span>=HORIZON} onClick={()=>setOffset(o=>Math.min(HORIZON-1,o+span))}>→</button></div></div>
   <div className="ap30-grid"><table style={{minWidth:Math.max(1040,125+days.length*140)}}><thead><tr><th>Hạng căn</th>{days.map(d=><th key={d}>{d.slice(8)}/{d.slice(5,7)}</th>)}</tr></thead><tbody>{visibleRooms.map(r=><tr key={r}><th>{label(r)}</th>{days.map(d=>{const x=rows.find(p=>p.room===r&&p.date===d);return <td key={d} className={x?.price!=null?(x.demand.capacity?"ap30-has":"ap30-host"):""} title={x?.reason}><small>{x?.demand.capacity?x.demand.assigned+x.demand.pending+"/"+x.demand.capacity+" xếp/chờ":x?unknownStockLabel(branch,r):"—"}</small><b>{money(x?.price??null)}</b>{x?.price!=null&&x.base!=null&&<small className={x.price>x.base?"ap31-up":x.price<x.base?"ap31-down":""}>{x.price>=x.base?"+":""}{Math.round((x.price/x.base-1)*100)}% so với tham chiếu</small>}<small>{x?.price!=null?x.basis:"Không đề xuất"}</small>{x?.quote&&<a href={x.quote.url} target="_blank" rel="noopener noreferrer">Nguồn AI</a>}{x?.reason&&<small className="ap30-reason">{x.reason}</small>}</td>})}</tr>)}</tbody></table></div>
   <p className="ap30-note">Kế hoạch tự lưu trên máy chủ; không tự ghi đè bản nháp thủ công hoặc tự gửi giá OTA. Nguồn: Gross PMS, giá tham chiếu đã lưu hoặc giá AI có nguồn; không phải giá OTA hiện hành. Thiếu giá thị trường vẫn tính từ dữ liệu nội bộ nếu có. Công suất chỉ tính nội bộ và đơn chờ; 2PN/3PN chưa rõ tồn vẫn có thể chép giá vào bản nháp, không mở bán hay thay đổi tồn. Không đảm bảo đầy phòng hoặc mức lợi nhuận.</p>
  </>:<div className="ap30-empty">{busy?"Đang tải dữ liệu…":"Chưa có kết quả. Bấm Tạo đề xuất ngay để chạy lần đầu, không cần nhập bảng giá."}</div>}
  {!!data?.runs.length&&<details className="ap30-log"><summary>Nhật ký chạy gần đây</summary>{data.runs.map(r=><div key={r.id}><span>{fmt(r.started_at)} · {r.trigger==="cron"?"Tự động":"Thủ công"}</span><b>{r.status==="done"?"Hoàn thành":r.status==="error"?"Lỗi":"Đang/chưa hoàn tất"}</b><span>{r.message}</span></div>)}</details>}
 </section>
}
