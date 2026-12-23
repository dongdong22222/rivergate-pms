"use client";
import {rememberedChoice,rememberChoice} from "../navigationMemory";
import {useEffect,useMemo,useRef,useState} from "react";
import {db} from "../../Access";
import {expectedNet,publicForNet} from "./commission";
import Autopilot from "./Autopilot";
import RefinedPush from "./RefinedPush";
import {draftReferences,priceDraftEligible,unknownStockLabel,type Proposal as AutoProposal} from "./autopilotModel";
import {BRANCH_NAMES,orderBranch,roomBranch,type Branch} from "../branches";
import type {Board} from "../model";
import {active} from "../../schedule";
import {PRICE_ROOMS as rooms,FACTORS,amountOK,dateOK,dateAdd,priceKey,readKey,weekend,fromEntry,displayAmount,calculate,target,validDrafts,suggestedAmount,type Basis,type Drafts,type Draft,type PriceRoom,type AiCell,type AiRequest,type AiResult,type Demand} from "./priceModel";
const money=(n:number)=>n.toLocaleString("vi-VN");
const dated=(d:string)=>new Date(d+"T00:00:00Z").toLocaleDateString("vi-VN",{day:"2-digit",month:"2-digit",timeZone:"UTC"});
const dayOf=(d:string)=>["CN","T2","T3","T4","T5","T6","T7"][new Date(d+"T00:00:00Z").getUTCDay()];
const roomLabel=(r:PriceRoom)=>r==="Studio sofa"?"Studio Sofa Bed":r;
const basisLabels:Record<Basis,string>={expedia:"Giá khách Expedia",booking:"Giá khách Booking",base:"Giá gốc Extranet",planned:"Giá dự kiến"};
const parsed=(s:string)=>Number(s.replace(/[^0-9]/g,""));
const cap=(n:number)=>Math.min(30,Math.max(0,Math.trunc(n)||0));
const moneyInput=(s:string)=>s.replace(/[^0-9]/g,"").slice(0,9);
type Proposal={id:string;pct:number;reason:string;old:number;next:number;room:PriceRoom;date:string};
function demandFor(board:Board,b:Branch,r:PriceRoom,d:string):Demand{
 const internal=board.rooms.filter(u=>u.kind==="internal"&&u.active&&!u.maintenance&&u.type===r&&roomBranch(u)===b);
 const ids=new Set(internal.map(u=>u.id));
 const assigned=new Set<string>();let pending=0,outside=0;
 for(const o of board.orders){
  if(!active(o))continue;
  for(const s of o.stays){
   if(s.type!==r||s.start>d||s.end<=d)continue;
   if(ids.has(s.room))assigned.add(s.room);
   else if(orderBranch(o,board.rooms)===b){if(!s.room)pending++;else if(board.rooms.some(u=>u.id===s.room&&u.kind==="external"))outside++}
  }
 }
 return {capacity:internal.length,assigned:assigned.size,pending,outside};
}
function PriceInput({value,label,onChange,onNext,invalid}:{value:string;label:string;onChange:(v:string)=>void;onNext?:(back:boolean)=>void;invalid?:boolean}){
 const [focus,setFocus]=useState(false);
 return <input type="text" inputMode="numeric" autoComplete="off" aria-label={label} aria-invalid={!!invalid} value={focus?value:value?money(Number(value)):""} placeholder="—" onFocus={e=>{setFocus(true);e.target.select()}} onBlur={()=>setFocus(false)} onChange={e=>onChange(moneyInput(e.target.value))} onKeyDown={e=>{if(e.key==="Enter"&&onNext){e.preventDefault();onNext(e.shiftKey)}}}/>;
}
export default function Rates({today,initialBranch,actor,board}:{today:string;initialBranch:Branch;actor:string;board:Board}){
 const [branch,setBranch]=useState<Branch>(()=>rememberedChoice<Branch>(actor,"legacyRateBranch",["rem","refined"],initialBranch)),[basis,setBasis]=useState<Basis>("expedia");
 const [from,setFrom]=useState(today),[count,setCount]=useState(14),[roomFilter,setRoomFilter]=useState<PriceRoom|"all">("all"),[showChannels,setShowChannels]=useState(false);
 const [draft,setDraft]=useState<Drafts>({}),[invalid,setInvalid]=useState<Record<string,string>>({}),[loaded,setLoaded]=useState("");
 const [bulkOpen,setBulkOpen]=useState(false),[batchRooms,setBatchRooms]=useState<PriceRoom[]>([...rooms]),[batchFrom,setBatchFrom]=useState(today),[batchTo,setBatchTo]=useState(dateAdd(today,6)),[batchDays,setBatchDays]=useState("all"),[batchValue,setBatchValue]=useState("1000000"),[batchMode,setBatchMode]=useState<"fixed"|"percent"|"net">("fixed"),[batchPct,setBatchPct]=useState(10);
 const [status,setStatus]=useState(""),[error,setError]=useState(""),[review,setReview]=useState(false);
 const [aiOpen,setAiOpen]=useState(false),[aiBusy,setAiBusy]=useState(false),[aiError,setAiError]=useState(""),[aiResult,setAiResult]=useState<AiResult|null>(null),[proposals,setProposals]=useState<Proposal[]>([]),[selected,setSelected]=useState<string[]>([]);
 const [down,setDown]=useState(10),[up,setUp]=useState(15),[web,setWeb]=useState(false),[market,setMarket]=useState<Record<string,string>>({}),[floors,setFloors]=useState<Record<string,string>>({});
 const [analysisDays,setAnalysisDays]=useState(7);
 const root=useRef<HTMLDivElement>(null),storageKey="rem-price-draft-26:"+actor;
 const loadToken=storageKey+"|"+today;
 useEffect(()=>{rememberChoice(actor,"legacyRateBranch",branch)},[actor,branch]);
 const effective:Basis=branch==="rem"?"planned":basis;
 const days=useMemo(()=>Array.from({length:count},(_,i)=>dateAdd(from,i)),[from,count]);
 const visibleRooms=roomFilter==="all"?rooms:rooms.filter(r=>r===roomFilter);
 const entries=useMemo(()=>Object.entries(draft).flatMap(([id,d])=>{const k=readKey(id);return k&&k.branch===branch&&k.date>=today?[{id,...k,d}]:[]}).sort((a,b)=>a.date.localeCompare(b.date)||rooms.indexOf(a.room)-rooms.indexOf(b.room)),[draft,branch,today]);
 const visibleCount=entries.filter(e=>days.includes(e.date)&&visibleRooms.includes(e.room)).length;
 const invalidCount=Object.keys(invalid).filter(k=>readKey(k)?.branch===branch).length;
 const demand=useMemo(()=>new Map(visibleRooms.flatMap(r=>days.map(d=>[priceKey(branch,r,d),demandFor(board,branch,r,d)] as const))),[board,branch,days,roomFilter]);
 useEffect(()=>{try{const v=sessionStorage.getItem(storageKey);setDraft(v?validDrafts(JSON.parse(v),today):{})}catch{setDraft({})}setLoaded(loadToken)},[storageKey,today,loadToken]);
 useEffect(()=>{if(loaded===loadToken)try{sessionStorage.setItem(storageKey,JSON.stringify(draft))}catch{}},[draft,storageKey,loaded,loadToken]);
 function setValue(id:string,s:string){
  setReview(false);setStatus("");setError("");
  if(!s){setDraft(old=>{const next={...old};delete next[id];return next});setInvalid(old=>{const next={...old};delete next[id];return next});return}
  if(!draft[id]&&Object.keys(draft).length>=1200){setError("Bản nháp vượt 1.200 ô.");return}
  const item=fromEntry(branch,effective,parsed(s));
  if(!item){setInvalid(old=>({...old,[id]:s}));setDraft(old=>{const next={...old};delete next[id];return next});return}
  setInvalid(old=>{const next={...old};delete next[id];return next});setDraft(old=>({...old,[id]:item}));
 }
 function changeBranch(b:Branch){
  if(aiBusy)return;setBranch(b);setRoomFilter("all");setReview(false);setAiResult(null);setProposals([]);setSelected([]);setAiError("");setError("");setStatus("");
 }
 function shift(n:number){const d=dateAdd(from,n);setFrom(d<today?today:d);setReview(false)}
 const batchDates=useMemo(()=>{
  if(!dateOK(batchFrom)||!dateOK(batchTo)||batchFrom<today||batchTo<batchFrom)return [];
  const n=(Date.parse(batchTo)-Date.parse(batchFrom))/864e5+1;if(n>91)return [];
  return Array.from({length:n},(_,i)=>dateAdd(batchFrom,i)).filter(d=>batchDays==="all"||(batchDays==="weekend"?weekend(d):!weekend(d)));
 },[batchFrom,batchTo,batchDays,today]);
 const batchItem=batchMode==="net"?fromEntry(branch,branch==="refined"?"expedia":"planned",publicForNet(parsed(batchValue))):fromEntry(branch,effective,parsed(batchValue));
 const batchKeys=batchRooms.flatMap(r=>batchDates.map(d=>priceKey(branch,r,d)));
 const percentChanges=batchKeys.flatMap(id=>{const old=draft[id];if(!old||invalid[id])return [];const value=Math.round(displayAmount(branch,old,effective)*(1+batchPct/100));const item=fromEntry(branch,effective,value);return item?[{id,item}]:[]});
 const bulkReady=batchDates.length>0&&batchRooms.length>0&&(batchMode!=="percent"?!!batchItem:percentChanges.length>0&&Number.isInteger(batchPct)&&Math.abs(batchPct)<=50);
 function openReview(){setReview(true);setTimeout(()=>root.current?.querySelector(".p26-review")?.scrollIntoView({behavior:"smooth",block:"start"}),50)}
 function toggleAI(){setAiOpen(v=>{if(!v)setTimeout(()=>root.current?.querySelector(".p26-aipanel")?.scrollIntoView({behavior:"smooth",block:"start"}),50);return !v})}
 function applyBulk(){
  if(!bulkReady){setError("Kiểm tra mức giá, hạng phòng và khoảng ngày (tối đa 91 ngày).");return}
  if(batchMode==="percent"){
   setDraft(prev=>{const next={...prev};for(const {id,item} of percentChanges)next[id]=item;return next});
   setFrom(batchFrom);setRoomFilter("all");setReview(false);setError("");setStatus("Đã chỉnh "+percentChanges.length+" ô theo tỷ lệ "+(batchPct>0?"+":"")+batchPct+"%. Các ô chưa có giá được giữ nguyên.");return;
  }
  if(!batchItem)return;
  const changes=batchKeys;
  if(new Set([...Object.keys(draft),...changes]).size>1200){setError("Bản nháp vượt 1.200 ô. Hãy xuất và xóa các ngày không cần thiết.");return}
  setDraft(prev=>{const next={...prev};for(const id of changes)next[id]=batchItem;return next});
  setInvalid(prev=>{const next={...prev};for(const id of changes)delete next[id];return next});
  setFrom(batchFrom);setRoomFilter("all");setReview(false);setError("");setStatus("Đã soạn "+changes.length+" ô giá. Chưa gửi OTA.");
 }
 function focusCell(r:PriceRoom,d:string,back:boolean){
  const list=visibleRooms.flatMap(room=>days.map(date=>priceKey(branch,room,date)));
  const i=list.indexOf(priceKey(branch,r,d))+(back?-1:1);
  const id=list[i];if(id){const node=root.current?.querySelector<HTMLInputElement>('input[data-price-marker="'+id+'"]');node?.focus()}
 }
 const aiCells=useMemo<AiCell[]>(()=>entries.filter(e=>e.date>=from&&e.date<=dateAdd(from,analysisDays-1)&&(roomFilter==="all"||roomFilter===e.room)).map(e=>({id:e.id,room:e.room,date:e.date,price:target(branch,e.d),demand:demandFor(board,branch,e.room,e.date),market:amountOK(parsed(market[priceKey(branch,e.room,today)]||""))?parsed(market[priceKey(branch,e.room,today)]):null,floor:amountOK(parsed(floors[priceKey(branch,e.room,today)]||""))?parsed(floors[priceKey(branch,e.room,today)]):null})),[entries,from,analysisDays,branch,board,market,floors,roomFilter,today]);
 async function analyze(){
  if(aiBusy||!aiCells.length||aiCells.length>56)return;
  setAiBusy(true);setAiError("");setAiResult(null);setProposals([]);setSelected([]);
  const snapshot:AiRequest={branch,down,up,web,cells:aiCells};
  try{
   const token=(await db().auth.getSession()).data.session?.access_token;if(!token)throw Error("Phiên đăng nhập hết hạn.");
   const resp=await fetch("/api/rate-ai",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(snapshot),signal:AbortSignal.timeout(65000)});
   const out=await resp.json();if(!resp.ok)throw Error(typeof out.error==="string"?out.error:"AI chưa trả kết quả.");
   const result=out as AiResult;
   if(!Array.isArray(result.suggestions)||!Array.isArray(result.sources))throw Error("Kết quả AI không hợp lệ.");
   const candidates=new Map(snapshot.cells.map(c=>[c.id,c]));
   const next:Proposal[]=result.suggestions.flatMap(s=>{const c=candidates.get(s.id);if(!c||!Number.isInteger(s.pct)||s.pct< -snapshot.down||s.pct>snapshot.up)return [];const amount=suggestedAmount(c,s.pct,snapshot.down,snapshot.up);return amount!==null?[{id:c.id,pct:s.pct,reason:s.reason,old:c.price,next:amount,room:c.room,date:c.date}]:[]});
   setAiResult(result);setProposals(next);setSelected(next.filter(p=>p.next!==p.old).map(p=>p.id));if(!next.length)setAiError("Chưa có đề xuất phù hợp giới hạn giá.");
  }catch(e){setAiError(e instanceof Error?e.message:"AI chưa phản hồi.")}finally{setAiBusy(false)}
 }
 function applyAI(){
  let changed=0,skipped=0;
  const next={...draft};
  for(const p of proposals.filter(p=>selected.includes(p.id))){
   const previous=next[p.id];
   if(!previous||target(branch,previous)!==p.old||p.date<today||invalid[p.id]){skipped++;continue}
   const d=fromEntry(branch,branch==="refined"?"expedia":"planned",p.next);if(!d){skipped++;continue}
   if(d.base!==previous.base){next[p.id]=d;changed++}
  }
  setDraft(next);setSelected([]);setReview(false);setStatus("Đã áp dụng "+changed+" đề xuất AI vào bản nháp."+ (skipped?" Bỏ qua "+skipped+" ô đã thay đổi hoặc không hợp lệ.":"")+" Chưa gửi OTA.");setAiError("");
 }
 function applyAutopilot(rows:AutoProposal[]){
  if(loaded!==loadToken){setError("Bản nháp chưa tải xong.");return}
  const next={...draft},bad={...invalid};let changed=0;
  for(const p of rows){
   const k=readKey(p.id);
   if(!k||k.branch!==branch||k.date<today||k.date>=dateAdd(today,30)||k.room!==p.room||k.date!==p.date||p.price===null||!priceDraftEligible(k.room,p.demand))continue;
   const current=demandFor(board,branch,k.room,k.date);
   if(!priceDraftEligible(k.room,current))continue;
   const item=fromEntry(branch,branch==="refined"?"expedia":"planned",p.price);
   if(!item||(!next[p.id]&&Object.keys(next).length>=1200))continue;
   next[p.id]=item;delete bad[p.id];changed++;
  }
  setDraft(next);setInvalid(bad);setFrom(today);if(rows.some(p=>p.date>=dateAdd(today,14)))setCount(31);setRoomFilter("all");setReview(false);setError("");setStatus("Đã chép "+changed+" giá Autopilot vào bản nháp."+(changed<rows.length?" Bỏ qua "+(rows.length-changed)+" ô hết tồn hoặc không hợp lệ.":"")+" Chưa gửi OTA.");
  setTimeout(()=>root.current?.querySelector(".p26-calendar")?.scrollIntoView({behavior:"smooth",block:"start"}),50);
 }
 function exportCsv(){
  if(!entries.length||invalidCount)return;
  const head=branch==="refined"?["Chi nhánh","Hạng","Ngày","Giá khách Expedia mục tiêu","Giá gốc","Booking ước tính","Expedia CBD ước tính","Expedia Refined ước tính","Khách Booking ước tính","Trạng thái"]:["Chi nhánh","Hạng","Ngày","Giá dự kiến","Trạng thái"];
  const rows=entries.map(e=>{const c=calculate(e.d.base);return branch==="refined"?[BRANCH_NAMES[branch],roomLabel(e.room),e.date,c.expediaGuest,c.base,c.booking,c.expedia,c.expedia,c.bookingGuest,"Bản nháp - chưa gửi"]: [BRANCH_NAMES[branch],roomLabel(e.room),e.date,e.d.entry,"Bản nháp - chưa kết nối API"]});
  const csv="\uFEFF"+[head,...rows].map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(",")).join("\r\n");
  const u=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=u;a.download="REM-gia-"+branch+"-"+today+".csv";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);
 }
 const floorAndMarketValid=rooms.every(r=>[market[priceKey(branch,r,today)],floors[priceKey(branch,r,today)]].every(v=>!v||amountOK(parsed(v))));
 return <div ref={root} className="price26">
  <div className="p26-top"><div><h1>Quản lý giá OTA</h1><p>Soạn giá bán, kiểm tra kênh phân phối và đề xuất AI.</p></div><div className="p26-topactions"><button className="p26-ai" onClick={toggleAI}>✦ Phân tích AI</button><button onClick={exportCsv} disabled={!entries.length||!!invalidCount}>Xuất CSV</button><button className="p26-primary" disabled={!entries.length||!!invalidCount} onClick={openReview}>Xem &amp; xác nhận ({entries.length})</button></div></div>
  <div className="p26-branchbar"><div className="p26-tabs" role="group" aria-label="Chi nhánh">{(["rem","refined"] as const).map(b=><button type="button" disabled={aiBusy} key={b} aria-pressed={branch===b} onClick={()=>changeBranch(b)}><strong>{BRANCH_NAMES[b]}</strong><small>{b==="refined"?"1 giá gốc · 3 kênh":"Expedia · Autopilot REM"}</small></button>)}</div><span className="p26-tag">● Bản nháp · chưa gửi OTA</span></div>
  <div className="p26-rule" data-branch={branch}>{branch==="refined"?<><div><small>Expedia · giá khách / giá gốc</small><b>0,600</b></div><div><small>Booking · giá khách / giá gửi</small><b>0,478</b></div><div><small>Booking · tham chiếu từ Noburi</small><b>+28,39%</b></div><div className="p26-note">Giữ tỷ lệ hiện tại, chỉ mô phỏng giá. Không sửa cấu hình kênh, tồn hoặc mở/đóng phòng.</div></>:<><div><small>Expedia · giá khách / giá gốc</small><b>0,600</b></div><div><small>Booking / Agoda khi kết nối</small><b>+28,39%</b></div><div className="p26-note">Autopilot REM dùng cấu hình riêng. Gửi thủ công tại Lịch giá Noburi đa cơ sở → REM Rivergate; hiện mới xác minh Expedia.</div></>}</div>
  <Autopilot key={branch} branch={branch} today={today} actor={actor} onApply={applyAutopilot} draftRefs={loaded===loadToken?draftReferences(draft,branch,today):{}}/>
  <div className="p26-panel">
   <div className="p26-sectiontop"><div><h2>Chỉnh giá hàng loạt</h2><p>Chọn hạng, ngày và nhập một mức giá.</p></div><button className="p26-ghost" onClick={()=>setBulkOpen(v=>!v)}>{bulkOpen?"Thu gọn ↑":"Chỉnh hàng loạt ↓"}</button></div>
   {bulkOpen&&<><div className="p26-bulkfields">
    <div className="p26-field p26-roomfield"><label>Hạng phòng</label><div className="p26-chips">{rooms.map(r=><button key={r} aria-pressed={batchRooms.includes(r)} onClick={()=>setBatchRooms(old=>old.includes(r)?old.filter(x=>x!==r):[...old,r])}>{roomLabel(r)}</button>)}</div><button className="p26-textbtn" onClick={()=>setBatchRooms(batchRooms.length===4?[]:[...rooms])}>{batchRooms.length===4?"Bỏ chọn tất cả":"Chọn tất cả"}</button></div>
    <label className="p26-field">Từ ngày<input type="date" min={today} value={batchFrom} onChange={e=>setBatchFrom(e.target.value)}/></label><label className="p26-field">Đến ngày<input type="date" min={batchFrom} value={batchTo} onChange={e=>setBatchTo(e.target.value)}/></label>
    <label className="p26-field">Áp dụng ngày<select value={batchDays} onChange={e=>setBatchDays(e.target.value)}><option value="all">Tất cả</option><option value="weekday">Thứ 2 – Thứ 6</option><option value="weekend">Thứ 7 – Chủ nhật</option></select></label>
    <div className="p26-field"><label>Phương thức</label><select aria-label="Phương thức hàng loạt" value={batchMode} onChange={e=>setBatchMode(e.target.value as "fixed"|"percent"|"net")}><option value="fixed">Mức giá cố định</option><option value="net">Mục tiêu thực nhận (80%)</option><option value="percent">Tăng / giảm % giá đã soạn</option></select>{batchMode!=="percent"?<><label>{batchMode==="net"?"Thực nhận sau hoa hồng":basisLabels[effective]} (₫)</label><PriceInput value={batchValue} label="Giá hàng loạt" onChange={setBatchValue} invalid={!batchItem}/>{batchMode==="net"&&batchItem&&<small>Giá khách ~ {money(target(branch,batchItem))} ₫</small>}</>:<><label>Tỷ lệ (%), âm là giảm</label><input aria-label="Tỷ lệ hàng loạt" type="number" min={-50} max={50} step={1} value={batchPct} onChange={e=>setBatchPct(Math.max(-50,Math.min(50,Math.trunc(+e.target.value)||0)))}/></>}</div>
   </div><div className="p26-bulkfoot"><span>{batchDates.length} ngày · {batchRooms.length} hạng · {batchMode==="percent"?percentChanges.length:batchDates.length*batchRooms.length} ô {batchMode!=="percent"&&branch==="refined"&&batchItem?" · Giá gốc "+money(batchItem.base)+" ₫":""}</span><button className="p26-primary" disabled={!bulkReady||aiBusy} onClick={applyBulk}>Áp dụng vào bản giá</button></div></>}
  </div>
  {status&&<div className="p26-message p26-success" role="status">{status}</div>}{error&&<div className="p26-message p26-warn" role="alert">{error}</div>}
  <div className="p26-panel p26-calendar"><div className="p26-sectiontop p26-calendarhead"><div><h2>Lịch giá bán</h2><p>{dated(from)} – {dated(days[days.length-1])} · {visibleCount}/{entries.length} ô đã soạn</p></div><div className="p26-toolbar"><button aria-label="Khoảng trước" onClick={()=>shift(-count)}>←</button><button onClick={()=>setFrom(today)}>Hôm nay</button><button aria-label="Khoảng sau" onClick={()=>shift(count)}>→</button><input aria-label="Ngày bắt đầu lịch" type="date" min={today} value={from} onChange={e=>{if(dateOK(e.target.value)&&e.target.value>=today)setFrom(e.target.value)}}/><select aria-label="Số ngày" value={count} onChange={e=>setCount(+e.target.value)}>{[7,14,31].map(n=><option key={n} value={n}>{n} ngày</option>)}</select><select aria-label="Lọc hạng" value={roomFilter} onChange={e=>setRoomFilter(e.target.value as PriceRoom|"all")}><option value="all">Tất cả hạng</option>{rooms.map(r=><option key={r} value={r}>{roomLabel(r)}</option>)}</select></div></div>
   <div className="p26-mode"><label>Kiểu giá nhập <select disabled={branch==="rem"||!!invalidCount} value={effective} onChange={e=>{setBasis(e.target.value as Basis);setReview(false)}}>{branch==="rem"?<option value="planned">Giá dự kiến</option>:<><option value="expedia">Giá khách Expedia</option><option value="booking">Giá khách Booking</option><option value="base">Giá gốc Extranet</option></>}</select></label><label className="p26-check"><input type="checkbox" checked={showChannels} onChange={e=>setShowChannels(e.target.checked)}/> Hiện giá từng kênh</label><span>Enter: chuyển ô tiếp theo · Giá theo đêm</span></div>
   <div className="p26-scroll"><table><thead><tr><th>Hạng căn</th>{days.map(d=><th key={d} className={weekend(d)?"p26-weekend":""}><span>{dayOf(d)}</span><strong>{dated(d)}</strong>{d===today&&<i>Hôm nay</i>}</th>)}</tr></thead><tbody>{visibleRooms.map(r=><tr key={r}><th><strong>{roomLabel(r)}</strong>{branch==="refined"&&["2PN","3PN"].includes(r)?<small>Nguồn Host</small>:<small>Căn nội bộ</small>}<span>{entries.filter(e=>e.room===r).length} ô nháp</span></th>{days.map(d=>{const id=priceKey(branch,r,d),item=draft[id],bad=invalid[id],dem=demand.get(id);const value=bad??(item?String(displayAmount(branch,item,effective)):"");const c=item&&branch==="refined"?calculate(item.base):null;return <td key={d} className={(item?"p26-filled ":"")+(bad?"p26-invalid":"")}><div className="p26-demand" title="Căn nội bộ đã xếp / sức chứa; đơn chờ và Host riêng">{dem?.capacity?dem.assigned+"/"+dem.capacity+" căn": unknownStockLabel(branch,r)}{dem&&dem.pending>0?" · "+dem.pending+" chờ":""}{dem&&dem.outside>0?" · "+dem.outside+" Host":""}</div><div className="p26-inputwrap" data-cell={id}><input data-price-marker={id} type="text" inputMode="numeric" aria-label={r+" "+d+" "+basisLabels[effective]} aria-invalid={!!bad} value={value?money(Number(value)):""} placeholder="Nhập giá" onFocus={e=>e.target.select()} onChange={e=>setValue(id,moneyInput(e.target.value))} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();focusCell(r,d,e.shiftKey)}}}/><small>₫</small></div>{bad?<div className="p26-bad">Giá vượt giới hạn</div>:c?<div className="p26-base">Gốc <b>{money(c.base)}</b></div>:<div className="p26-base">{item?"Giá kế hoạch":"Chưa soạn"}</div>}{showChannels&&c&&<div className="p26-channels"><span><i className="p26-booking">B</i>{money(c.booking)}</span><span><i className="p26-exp">E1</i>{money(c.expedia)}</span><span><i className="p26-exp">E2</i>{money(c.expedia)}</span></div>}</td>})}</tr>)}</tbody></table></div>
   <div className="p26-calendarfoot"><span>{branch==="refined"?"B: Booking · E1: Expedia Amazing CBD · E2: Expedia Refined":"REM: Expedia đã xác minh."} · Chỉ công suất nội bộ, không phải tồn OTA thực tế.</span><button className="p26-textbtn" disabled={!entries.length&&!invalidCount} onClick={()=>{if(confirm("Xóa toàn bộ bản nháp "+BRANCH_NAMES[branch]+"?")){setDraft(x=>Object.fromEntries(Object.entries(x).filter(([k])=>readKey(k)?.branch!==branch)));setInvalid(x=>Object.fromEntries(Object.entries(x).filter(([k])=>readKey(k)?.branch!==branch)));setReview(false);setStatus("Đã xóa bản nháp.")}}}>Xóa bản nháp chi nhánh</button></div>
  </div>
  <section className="p26-panel p26-aipanel"><div className="p26-sectiontop"><div><h2>✦ AI phân tích &amp; đề xuất giá</h2><p>Phân tích công suất và giá tham chiếu, chỉ khi bạn yêu cầu.</p></div><button className="p26-ai" onClick={toggleAI}>{aiOpen?"Thu gọn":"Mở phân tích"}</button></div>
   {aiOpen&&<><div className="p26-aicontrol"><label className="p26-field">Khoảng phân tích<select value={analysisDays} onChange={e=>setAnalysisDays(+e.target.value)}><option value={7}>7 ngày từ {dated(from)}</option><option value={14}>14 ngày từ {dated(from)}</option></select></label><label className="p26-field">Giảm tối đa (%)<input type="number" min={0} max={30} value={down} onChange={e=>setDown(cap(+e.target.value))}/></label><label className="p26-field">Tăng tối đa (%)<input type="number" min={0} max={30} value={up} onChange={e=>setUp(cap(+e.target.value))}/></label><label className="p26-check p26-search"><input type="checkbox" checked={web} onChange={e=>setWeb(e.target.checked)}/> Tra cứu thị trường online (có phí API thêm)</label></div>
   <div className="p26-market"><table><thead><tr><th>Hạng</th><th>Giá thị trường tham chiếu (₫/đêm)</th><th>Giá sàn khách thấy (₫/đêm)</th></tr></thead><tbody>{rooms.map(r=>{const id=priceKey(branch,r,today);return <tr key={r}><td>{roomLabel(r)}</td><td><PriceInput label={"Giá tham chiếu "+r} value={market[id]||""} onChange={v=>setMarket(x=>({...x,[id]:v}))}/></td><td><PriceInput label={"Giá sàn "+r} value={floors[id]||""} onChange={v=>setFloors(x=>({...x,[id]:v}))}/></td></tr>})}</tbody></table></div>
   <div className="p26-bulkfoot"><span>{aiCells.length}/56 ô đã có giá cơ sở để phân tích · không giới hạn lượt/ngày. {branch==="refined"?"AI dùng giá khách Expedia làm chuẩn.":"AI dùng giá dự kiến làm chuẩn."}</span><button className="p26-ai" disabled={aiBusy||!aiCells.length||aiCells.length>56||!floorAndMarketValid} onClick={analyze}>{aiBusy?"Đang phân tích…":"✦ Phân tích giá"}</button></div>
   {!aiCells.length&&<p className="p26-muted">Chưa có giá cơ sở. Dùng Tạo đề xuất ngay ở Revenue Autopilot phía trên để lấy giá tham chiếu tự động, hoặc soạn một ô.</p>}{aiError&&<div className="p26-message p26-warn" role="alert">{aiError}</div>}
   {aiResult&&<div className="p26-airesult"><h3>Kết quả phân tích · đã ghi nhận {aiResult.used??"—"} lượt hôm nay</h3><p>{aiResult.summary}</p><p><strong>Thị trường:</strong> {aiResult.marketSearched?"Có nguồn tra cứu; chưa bảo đảm trùng chính xác loại căn và ngày. ":"Chưa có nguồn thị trường trực tuyến được trả về. "}{aiResult.marketNote}</p>{aiResult.sources.length>0&&<ul className="p26-sources">{aiResult.sources.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer noopener">{s.title}</a></li>)}</ul>}
   <div className="p26-reviewscroll"><table><thead><tr><th><input type="checkbox" aria-label="Chọn mọi đề xuất" checked={!!proposals.length&&selected.length===proposals.length} onChange={e=>setSelected(e.target.checked?proposals.map(p=>p.id):[])}/></th><th>Ngày / Hạng</th><th>Giá hiện tại</th><th>Tỷ lệ AI</th><th>Giá đề xuất</th><th>Thực nhận ~ (80%)</th><th>Lý do</th></tr></thead><tbody>{proposals.map(p=><tr key={p.id}><td><input type="checkbox" aria-label={"Chọn "+p.room+" "+p.date} checked={selected.includes(p.id)} onChange={e=>setSelected(old=>e.target.checked?[...old,p.id]:old.filter(x=>x!==p.id))}/></td><td>{dated(p.date)} · {roomLabel(p.room)}</td><td>{money(p.old)}</td><td className={p.pct>0?"p26-up":p.pct<0?"p26-down":""}>{p.pct>0?"+":""}{p.pct}%</td><td><b>{money(p.next)}</b></td><td>{money(expectedNet(p.next))}</td><td>{p.reason}</td></tr>)}</tbody></table></div><div className="p26-bulkfoot"><span>Giá làm tròn theo 1.000đ và giới hạn giá sàn/tỷ lệ; ô đã sửa sau phân tích sẽ được bỏ qua.</span><button className="p26-primary" disabled={!selected.length} onClick={applyAI}>Áp dụng {selected.length} đề xuất vào bản giá</button></div></div>}
   </>}
  </section>
  {review&&<section className="p26-panel p26-review"><div className="p26-sectiontop"><div><h2>Kiểm tra trước khi cập nhật</h2><p>{BRANCH_NAMES[branch]} · {entries.length} ô giá. Các giá kênh Refined là ước tính.</p></div><button onClick={()=>setReview(false)}>Đóng</button></div><div className="p26-reviewscroll"><table><thead><tr><th>Ngày</th><th>Hạng phòng</th><th>Giá {branch==="refined"?"khách Expedia":"dự kiến"}</th><th>Thực nhận ~ (80%)</th>{branch==="refined"&&<><th>Giá gốc</th><th>Booking</th><th>Expedia CBD</th><th>Expedia Refined</th><th>Khách Booking</th></>}</tr></thead><tbody>{entries.map(e=>{const c=calculate(e.d.base);return <tr key={e.id}><td>{e.date}</td><td>{roomLabel(e.room)}</td><td>{money(target(branch,e.d))}</td><td>{money(expectedNet(target(branch,e.d)))}</td>{branch==="refined"&&<><td>{money(c.base)}</td><td>{money(c.booking)}</td><td>{money(c.expedia)}</td><td>{money(c.expedia)}</td><td>{money(c.bookingGuest)}</td></>}</tr>})}</tbody></table></div>{branch==="refined"?<RefinedPush key={JSON.stringify(entries.map(e=>[e.id,e.d.base]))} actor={actor} rows={entries.map(e=>({room:e.room,date:e.date,rate:e.d.base}))} disabled={!!invalidCount||aiBusy}/>:<div className="p26-message p26-warn">Gửi REM theo lịch giá Noburi đa cơ sở → REM Rivergate. Đọc lịch, phân tích 30 ngày, chép giá và gửi hàng loạt.</div>}<div className="p26-topactions"><button onClick={exportCsv} disabled={!entries.length||!!invalidCount}>Xuất bảng giá CSV</button></div></section>}
  <div className="p26-bottom"><span><strong>{entries.length} ô bản nháp</strong> · {invalidCount?invalidCount+" ô không hợp lệ":"Chỉ lưu trong phiên trình duyệt"} · Chưa gửi OTA</span><button className="p26-primary" disabled={!entries.length||!!invalidCount} onClick={openReview}>Xem &amp; xác nhận</button></div>
 </div>
}
