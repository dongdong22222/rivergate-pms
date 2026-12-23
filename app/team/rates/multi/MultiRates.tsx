"use client";
import {rememberedChoice,rememberChoice} from "../../navigationMemory";
import {useEffect,useState} from "react";
import {db} from "../../../Access";
import {dateAdd} from "../priceModel";
import {properties,propertyKeys,cellId,guestToBase,validPrice,dateRange,type PropertyKey,type Snapshot,type AiReply,type Cell} from "./model";
import {bookingFloor,bookingBaseFloor,pricePolicy} from "./publicFloors";
import {expectedNet,publicForNet,EXPECTED_PAYOUT_BP} from "../commission";
import {aiBatches,mergeAi} from "./aiBatch";
import {readPms,occupancyPct} from "./occupancy";
import HostPanel from "./HostPanel";
import {blankHost,hostFloor,isHost,quoteInput,validQuoteOn,type HostInput,type Quote} from "./host";
import {MULTI_EXTENSION} from "./extension";
import {bulkFloors,bulkSummary,type BulkReport} from "../bulkPolicy";
import {notify} from "../notify";
import {remoteApi,remoteExchange} from "../remote/client";
import "./multi.css";
type Row={roomId:string;date:string;rate:number};
type Preview={room:string;roomId:string;date:string;old:number;rate:number;stop:boolean;available:number};
type Reply=Partial<BulkReport>&{note?:string;snapshot?:Snapshot;token?:string;preview?:Preview[];accepted?:boolean;verified?:boolean;unchangedStock?:boolean;hostChannelMatches?:boolean;unchanged?:boolean;count?:number;tasks?:string[]};
const notes:Record<string,string>={price_floor:"Giá gốc dưới sàn Booking hoặc ngưỡng kiểm tra kỹ thuật; tăng giá rồi kiểm tra lại.",host:"Chưa xác nhận nguồn Host/chi phí/thực nhận hoặc giá dưới sàn; đã dừng gửi.",consent:"Mở tiện ích REM V4 · Giá đa cơ sở, cho phép đọc giá.",actor:"Tiện ích đang liên kết tài khoản khác; ngắt kết nối và cấp lại quyền.",locked:"Chưa cấp quyền gửi giá hoặc hạng phòng đang khóa ghi.",branch:"Không khớp mã cơ sở Noburi. Không gửi.",mapping:"Mapping, trạng thái phòng hoặc giá chưa xác minh. Không gửi.",date:"Khoảng ngày không hợp lệ.",format:"Không nhận được cấu trúc giá hợp lệ.",login:"Phiên Noburi hết hạn hoặc thiếu quyền Setup OTA.",rate:"Noburi giới hạn lượt gọi, chờ rồi thử lại.",network:"Chưa kết nối Noburi hoặc API thay đổi.",busy:"Tiện ích đang xử lý.",expired:"Bản kiểm tra hết hạn. Kiểm tra lại.",changed:"Giá hoặc tồn vừa thay đổi. Kiểm tra lại.",uncertain:"Kết quả gửi chưa xác định. Kiểm tra Noburi, không gửi lặp."};
const fmt=(n:number|null)=>n===null?"—":n.toLocaleString("vi-VN")+" đ";
function exchange(actor:string,cmd:string,extra:object):Promise<Reply>{
 return new Promise((resolve,reject)=>{
 if(location.origin!=="https://rivergate-pms.vercel.app"){reject(Error("Mở REM chính thức trên Vercel."));return}
 const chrome=(globalThis as unknown as {chrome?:{runtime?:{sendMessage:(id:string,m:unknown,cb:(r:Reply)=>void)=>void;lastError?:unknown}}}).chrome?.runtime;
 if(!chrome?.sendMessage){reject(Error("Chưa cài tiện ích REM V4 · Giá đa cơ sở."));return}
 const timer=setTimeout(()=>reject(Error("Tiện ích chưa phản hồi. Nếu vừa gửi giá, kiểm tra Noburi trước khi thử lại.")),cmd==="commit"?275000:85000);
 try{chrome.sendMessage(MULTI_EXTENSION,{v:41,actor,cmd,...extra},r=>{clearTimeout(timer);if(chrome.lastError||!r){reject(Error("Chưa kết nối tiện ích REM V4.1. Cập nhật và tải lại tiện ích giá đa cơ sở."));return}if(r.note)reject(Error(notes[r.note]||"Tác vụ chưa hoàn thành."));else resolve(r)})}catch{clearTimeout(timer);reject(Error("Chưa kết nối tiện ích."))}
 });
}
export default function MultiRates({actor,today,initial}:{actor:string;today:string;initial:PropertyKey}){
 const [branch,B]=useState(()=>rememberedChoice(actor,"multiRateBranch",propertyKeys,initial)),[from,F]=useState(today),[length,L]=useState(branch==="hikari"?15:30),[snap,S]=useState<Snapshot|null>(null),[draft,D]=useState<Record<string,string>>({}),[busy,U]=useState(""),[err,E]=useState(""),[msg,M]=useState(""),[ai,A]=useState<AiReply|null>(null),[web,W]=useState(true),[preview,P]=useState<{token:string;rows:Preview[]}|null>(null),[filter,Q]=useState("all"),[bulkVal,V]=useState(""),[closed,C]=useState(false),[bulkMode,BM]=useState<"public"|"net">("public");
 useEffect(()=>{rememberChoice(actor,"multiRateBranch",branch)},[actor,branch]);
 const prop=properties[branch],to=dateAdd(from,length-1),dates=dateRange(from,to,today)||[];
 const [progress,PG]=useState("");
 const [allowSeed,Seed]=useState(false),[savedFloors,SF]=useState<Record<string,number>>({}),[floorError,FE]=useState("");
 useEffect(()=>{let live=true;SF({});FE("");Seed(false);if(branch==="rem")void bulkFloors("rem").then(f=>{if(live)SF(f)}).catch(e=>{if(live)FE(e.message)});return()=>{live=false}},[branch,actor]);
 const [viaVps,VPS]=useState(false);
 useEffect(()=>{try{VPS(sessionStorage.getItem("rem53-vps:"+actor)!=="yes"&&(!((globalThis as any).chrome?.runtime?.sendMessage)||matchMedia("(max-width: 720px)").matches))}catch{}},[actor]);
 const xchange=(cmd:string,extra:object):Promise<Reply>=>viaVps?remoteExchange(actor,branch,cmd,extra):exchange(actor,cmd,extra);
 const [hostInputs,HI]=useState<Record<string,HostInput>>({}),[loaded,HL]=useState(""),[clock,CT]=useState(Date.now());
 const livePms=branch==="benthanh"||branch==="hikari"||branch==="rem";
 const host=isHost(branch),hostStorage="rem42-host-assumptions:"+actor;
 useEffect(()=>{try{const fresh=sessionStorage.getItem(hostStorage);const v=JSON.parse(fresh||sessionStorage.getItem("rem41-host-assumptions:"+actor)||"{}");const clean:Record<string,HostInput>={};for(const k of propertyKeys.filter(isHost))for(const r of properties[k].rooms){const x=v[r.id];if(x&&["cost","extra","markup","payout"].every(f=>typeof x[f]==="string"&&x[f].length<=10))clean[r.id]={cost:x.cost,extra:x.extra,markup:x.markup,payout:fresh&&x.payout?x.payout:"80",proof:null}}HI(clean)}catch{HI({})}HL(hostStorage);const timer=setInterval(()=>CT(Date.now()),30000);return ()=>clearInterval(timer)},[hostStorage]);
 useEffect(()=>{if(loaded===hostStorage)try{sessionStorage.setItem(hostStorage,JSON.stringify(Object.fromEntries(Object.entries(hostInputs).map(([id,x])=>[id,{...x,proof:null}]))))}catch{}},[loaded,hostStorage,hostInputs]);
 const activeHostInputs=loaded===hostStorage?hostInputs:{};
 const quotes:Quote[]=host?prop.rooms.flatMap(r=>{const q=quoteInput(r.id,activeHostInputs[r.id]??blankHost);return q?[q]:[]}):[];
 const quoteFor=(roomId:string)=>quotes.find(q=>q.roomId===roomId);
 const payoutFor=(roomId:string)=>quoteFor(roomId)?.payoutBp??EXPECTED_PAYOUT_BP;
 const netFor=(price:number,roomId:string)=>expectedNet(price,payoutFor(roomId));
 const confirmed=(c:Cell)=>validQuoteOn(quoteFor(c.roomId),c.date,clock);
 const floorFor=(c:Cell)=>hostFloor(quoteFor(c.roomId));
 function editHost(id:string,v:HostInput){HI(old=>({...old,[id]:v}));CT(Date.now());P(null);A(null)}
 function editPayout(v:string){HI(old=>({...old,...Object.fromEntries(prop.rooms.map(r=>[r.id,{...(old[r.id]??blankHost),payout:v,proof:null}]))}));P(null);A(null)}
 const dirty=Object.keys(draft).length>0;
 const clear=()=>{S(null);D({});A(null);P(null);Q("all");E("");M("");C(false);Seed(false)};
 function reset(fn:()=>void){if(busy)return;if(dirty&&!confirm("Bỏ bản nháp và chuyển phạm vi?"))return;clear();fn()}
 function change(k:string,value:string){if(!/^\d{0,9}$/.test(value))return;D(old=>{const n={...old};if(!value)delete n[k];else n[k]=value;return n});P(null);M("")}
 const occupied=snap?.cells.filter(c=>c.stop===true).length||0;
 const pmsCount=snap?.cells.filter(c=>readPms(c.pms)).length||0;
 const proposed=new Map(ai?.suggestions.map(s=>[s.id,s])||[]);
 const copyable=(ai?.suggestions||[]).filter(s=>validPrice(s.price)&&guestToBase(branch,s.price)!==null&&(branch!=="hikari"||snap?.cells.some(c=>cellId(c)===s.id&&c.write)));
 const entries:Row[]=(snap?.cells||[]).flatMap(c=>{
 const guest=Number(draft[cellId(c)]);const converted=guestToBase(branch,guest);const proposedRate=host&&converted!==null?Math.ceil(guest*1000/Math.round(prop.expedia*1000)):converted;const rate=validPrice(proposedRate)?proposedRate:null;
 const validHost=!host||(confirmed(c)&&floorFor(c)!==null&&guest>=floorFor(c)!&&rate!==null&&Math.floor(rate*Math.round(prop.expedia*1000)/1000)>=floorFor(c)!);
 const minimum=bookingBaseFloor(branch,c.room);
 return (minimum===null||(rate!==null&&rate>=minimum))&&validHost&&(c.write||(branch==="rem"&&allowSeed&&c.seed))&&rate!==null&&(branch!=="rem"||!!savedFloors[c.room]&&rate>=savedFloors[c.room])&&(closed||c.stop===false)&&rate!==c.base?[{roomId:c.roomId,date:c.date,rate}]:[];
 });
 const belowFloor=(snap?.cells||[]).filter(c=>{const min=bookingBaseFloor(branch,c.room),rate=guestToBase(branch,Number(draft[cellId(c)]));return min!==null&&rate!==null&&rate<min}).length;
 const visible=prop.rooms.filter(r=>filter==="all"||r.id===filter);
 const bulkRows=(snap?.cells||[]).filter(c=>(filter==="all"||c.roomId===filter)&&(branch!=="hikari"||c.write)).map(c=>({id:cellId(c),price:bulkMode==="net"?publicForNet(Number(bulkVal),payoutFor(c.roomId)):Number(bulkVal)}));
 const bulkOK=validPrice(Number(bulkVal))&&bulkRows.length>0&&bulkRows.every(r=>guestToBase(branch,r.price)!==null);
 async function work(action:"read"|"ai"|"prepare"|"commit"){
 if(busy)return;U(action);M("");E("");
 try{
  if(action==="read"){
   if(dirty&&!confirm("Đọc lại sẽ bỏ bản nháp. Tiếp tục?"))return;
   const r=await xchange("read",{branch,from,to});
   if(!r.snapshot||r.snapshot.branch!==prop.branch||r.snapshot.from!==from||r.snapshot.to!==to||r.snapshot.cells.length!==prop.rooms.length*dates.length)throw Error("Dữ liệu trả về không khớp lịch.");
   S(r.snapshot);D({});A(null);P(null);M("Đã đọc "+r.snapshot.cells.length+" ô giá. Chưa gửi gì.");
  }else if(action==="ai"&&snap){
   const token=(await db().auth.getSession()).data.session?.access_token;if(!token)throw Error("Phiên đã hết hạn.");
   let live=snap;
   if(livePms){
    PG("Đang đọc lịch PMS");
    const r=await xchange("read",{branch,from,to});
    if(!r.snapshot||r.snapshot.branch!==prop.branch||r.snapshot.from!==from||r.snapshot.to!==to||r.snapshot.cells.length!==prop.rooms.length*dates.length)throw Error("Dữ liệu lịch PMS không khớp phạm vi.");
    live=r.snapshot;S(live);P(null);
   }
   const batches=aiBatches(branch,dates,live.cells),parts:AiReply[]=[];
   if(batches.length>1&&!confirm("Hikari: chia thành "+batches.length+" lượt AI nhỏ để tránh hết thời gian. Mỗi lượt tính phí API riêng nếu có. Tiếp tục?"))return;
   A(null);P(null);
   for(const [i,batch] of batches.entries()){
    PG("Đợt "+(i+1)+"/"+batches.length);
    const r=await fetch("/api/multi-rate-ai",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({branch,...batch,web,hostQuotes:quotes}),signal:AbortSignal.timeout(65000)});
    const data=await r.json();if(!r.ok||!Array.isArray(data.suggestions))throw Error("Đợt "+(i+1)+"/"+batches.length+" · "+(data.error||"AI chưa hoàn thành.")+(parts.length?" · Đã giữ kết quả các đợt trước.":""));
    parts.push(data);A(mergeAi(parts,batches.length));
   }
   M("AI trả "+parts.reduce((n,p)=>n+p.suggestions.length,0)+" giá dự kiến; chưa đưa vào bản nháp, chưa gửi.");
  }else if(action==="prepare"){
   if(!entries.length)throw Error("Không có ô đủ điều kiện gửi.");
   const floors=branch==="rem"?await bulkFloors("rem"):{};
   if(branch==="rem"&&entries.some(r=>{const c=snap?.cells.find(x=>cellId(x)===cellId(r));return !c||!floors[c.room]||r.rate<floors[c.room]}))throw Error("Giá sàn đã đổi hoặc chưa đặt. Đọc lại và kiểm tra.");
   const r=await xchange("prepare",{branch,from,to,rows:entries,hostQuotes:quotes,allowClosed:closed,allowSeed,floors});
   if(!r.token||!Array.isArray(r.preview))throw Error("Bản kiểm tra không hợp lệ.");
   if(!r.preview.length){M("Giá đã khớp; không cần gửi.");return}
   P({token:r.token,rows:r.preview});
  }else if(action==="commit"&&preview){
   if(!confirm("Gửi "+preview.rows.length+" giá gốc của "+prop.branch+"? Giá gốc có thể lan sang các kênh kế thừa, gồm Booking và Expedia. Không mở/đóng bán."))return;
   if(host&&preview.rows.some(r=>!validQuoteOn(quoteFor(r.roomId),r.date)))throw Error("Xác nhận Host hết hạn. Xác nhận và kiểm tra lại.");
   if(branch==="rem"){const f=await bulkFloors("rem");if(preview.rows.some(r=>!f[r.room]||r.rate<f[r.room]))throw Error("Giá sàn đã đổi. Hủy đối chiếu và kiểm tra lại.");}
   const t=preview.token;P(null);
   const r=await xchange("commit",{branch,token:t});
   if(typeof r.total==="number"){M(bulkSummary(r as BulkReport));if(!viaVps&&branch==="rem")void notify("rem",true,true,[{id:crypto.randomUUID(),kind:r.verified?"price":"error",count:r.count??0}]);S(null);D({});A(null);return}
   if(r.unchanged){M("Giá đã khớp, không cần gửi.");return}
   if(!r.accepted)throw Error("Chưa xác định kết quả. Kiểm tra Noburi, không gửi lặp.");
   M((r.verified?"Đã đọc lại khớp giá gốc: ":"Noburi tiếp nhận nhưng chưa đọc lại khớp: ")+r.count+" ô. "+(r.unchangedStock?"Tồn và trạng thái bán đọc lại không đổi. ":"Chưa xác minh tồn/trạng thái, kiểm tra Noburi. ")+(host?(r.hostChannelMatches?"Giá Expedia kế thừa đọc lại khớp. ":"Chưa xác minh giá Expedia kế thừa; kiểm tra trực tiếp. "):"")+"Chờ OTA xử lý. Đọc lại trước khi tiếp tục.");
   S(null);D({});A(null);
  }
 }catch(e){E(e instanceof Error?e.message:"Chưa hoàn thành.")}finally{U("");PG("")}
 }
 function showCell(c:Cell){const id=cellId(c),s=proposed.get(id),floor=host?floorFor(c):null,pms=livePms?readPms(c.pms):null;return <td key={id} className={c.stop===true?"m40closed":c.available===0?"m40full":""}><div className="m40stock">{c.stop===true?"Đóng":c.stop===null?"Chưa rõ":c.available===0?"Hết tồn":"Mở"} · Tồn OTA {c.available??"—"}</div>{livePms&&<div style={{padding:"5px",marginBottom:"5px",borderRadius:"5px",background:pms?(pms.free===0?"#fce4df":"#e2f2e9"):"#f4eee1",fontSize:"11px"}}>{pms?<><b>Trống PMS: {pms.free}/{pms.total}</b><br/>Đặt {pms.booked} · {occupancyPct(pms)}%<br/>Xếp {pms.assigned} · Chờ {pms.pending}</>:"Chưa xác minh lịch PMS"}</div>}<input aria-label={c.room+" "+c.date+" giá khách Expedia"} inputMode="numeric" value={draft[id]??""} onChange={e=>change(id,e.target.value.replace(/[^0-9]/g,""))} placeholder={c.base===null?"—":String(Math.round(c.base*prop.expedia))} disabled={!!busy||(branch==="hikari"&&!c.write)}/>{branch==="hikari"&&!c.write&&<small className="m41unverified">Chỉ đề xuất · chưa đủ mapping để gửi</small>}<small>Gốc: {fmt(c.base)}</small>{bookingFloor(branch,c.room)!==null&&<small>Sàn khách Booking: {fmt(bookingFloor(branch,c.room))}</small>}{branch==="hikari"&&<small>Sleep &amp; Go ~ {fmt(c.base===null?null:Math.round(c.base*1.2839*pricePolicy.hikari.sleepGo))} · Agoda ~ {fmt(c.base===null?null:Math.round(c.base*1.2839*pricePolicy.hikari.agoda))} (nếu kế thừa +28,39%)</small>}<small>Thực nhận ~ {fmt(draft[id]?netFor(Number(draft[id]),c.roomId):c.base===null?null:netFor(Math.round(c.base*prop.expedia),c.roomId))}</small>{host&&<small className={confirmed(c)?"m41verified":"m41unverified"}>{floor!==null?"Sàn "+fmt(floor):"Chưa có sàn"} · {confirmed(c)?"Host OK":"Chờ Host"}</small>}{host&&!c.hostInheritanceOK&&<small className="m41unverified">Chưa khớp giá Expedia</small>}{prop.booking!==null&&<small>Khách Bkg ~ {fmt(c.bookingNet===null?null:Math.round(c.bookingNet*prop.booking))}</small>}{s&&<button className="m40suggest" title={s.reason} disabled={!!busy||(branch==="hikari"&&!c.write)} onClick={()=>change(id,String(s.price))}>AI {fmt(s.price)}<br/>Nhận ~ {fmt(netFor(s.price,c.roomId))}</button>}</td>}
 return <section className="m40"><div className="m40head"><div><h2>Giá OTA đa cơ sở</h2><p>Giá khách Expedia · cập nhật giá gốc qua Noburi</p></div><strong className="m40badge">V6.4</strong></div>
 <div className="remote53mode"><label>Phương thức kết nối <select value={viaVps?"vps":"local"} disabled={!!busy||!!preview} onChange={e=>VPS(e.target.value==="vps")}><option value="vps">Qua VPS (điện thoại)</option><option value="local">Chrome này</option></select></label><small>{viaVps?"Đọc và gửi qua VPS; giữ trang mở khi chờ kết quả.":"Tiện ích Chrome trên thiết bị hiện tại."}</small></div>
 <div className="m40branches">{propertyKeys.map(k=><button type="button" key={k} aria-pressed={k===branch} disabled={!!busy} onClick={()=>k!==branch&&reset(()=>{B(k);L(k==="hikari"?15:30)})}>{properties[k].branch}</button>)}</div>
 <div className="m40factors"><div>Expedia <b>{prop.expedia.toFixed(3)}</b></div><div>Booking <b>{prop.booking?.toFixed(3)??"—"}</b></div><div>Hạng phòng <b>{prop.rooms.length}</b></div><div><b>{prop.write?"Cho phép gửi có xác nhận":"Chỉ đọc & dự kiến"}</b></div></div>
 {branch!=="rem"&&livePms&&<div className="m40meta"><b>Sàn khách Booking (VND/đêm, dorm mỗi giường)</b><p>{prop.rooms.map(r=>r.name+": "+fmt(bookingFloor(branch,r.name))).join(" · ")}</p>{branch==="hikari"&&<p>Sleep &amp; Go: 0,4778 · Agoda: 0,409. Chỉ ước tính theo giá kế thừa; mapping mới phải xác minh trước gửi.</p>}<p>Ô giá nhập vẫn là giá khách Expedia. Quy đổi giá gốc theo sàn Booking và hệ số kế thừa +28,39%; chặn gửi nếu quy tắc thực tế lệch. Không xác nhận giá công khai hoặc ngưỡng OTA thực tế.</p></div>}
 {branch==="rem"&&<p className="m40warn">Giá sàn riêng từng hạng đặt tại REM / Refined → REM Rivergate → Cấu hình. Chưa đặt sàn thì không gửi. {floorError||prop.rooms.map(r=>r.name+": "+(savedFloors[r.name]?fmt(Math.floor(savedFloors[r.name]*prop.expedia)):"chưa đặt")).join(" · ")}</p>}<p className="m40meta">Hoa hồng dự kiến 20% trên giá khách · Thực nhận 80% trước chi phí khác. Hệ số OTA chỉ quy đổi giá Extranet; không trừ lần nữa. Giá thị trường đã là giá khách, không tự cộng 25% mỗi lần.</p>
 {branch==="benthanh"&&<div className="m40meta"><strong>Chiến lược Bến Thành: giá vừa phải, ưu tiên bán đều phòng.</strong><p>Khung Expedia tham khảo trước khi áp sàn Booking: Queen 450–550k ngày thường, 550–650k cuối tuần, 700–900k cao điểm; King 550–650k ngày thường, 650–750k cuối tuần, 850–1.100k cao điểm. AI điều chỉnh từng bước tối đa 30% so với giá hiện hành; khung này không phải giá thị trường đã xác minh hay giá vốn. Gửi giá vẫn cần xác nhận.</p></div>}
 {branch==="hikari"&&<p className="m40warn"><strong>Hikari: 4 hạng đã map Expedia; tự gửi khi bật Autopilot riêng.</strong> City View, No Window (Bed/2 Bed Single), Bunk Bed A, Standard Family. Bunk Bed B, Studio No Window và Deluxe không gửi. Giá gốc có thể làm thay đổi giá Booking và kênh kế thừa; tự gửi chỉ khi bật trong tiện ích.</p>}
 <div className="m40toolbar"><label>Ngày bắt đầu <input type="date" min={today} value={from} disabled={!!busy} onChange={e=>e.target.value&&reset(()=>F(e.target.value))}/></label><label>Khoảng ngày <select value={length} disabled={!!busy} onChange={e=>reset(()=>L(Number(e.target.value)))}><option value={7}>7 ngày</option><option value={14}>14 ngày</option>{branch==="hikari"?<option value={15}>15 ngày · 90 ô</option>:<option value={30}>30 ngày</option>}</select></label><label>Hạng <select value={filter} disabled={!!busy} onChange={e=>Q(e.target.value)}><option value="all">Tất cả hạng</option>{prop.rooms.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label><button className="m40primary" disabled={!!busy||!dates.length} onClick={()=>void work("read")}>{busy==="read"?"Đang đọc…":"Đọc giá Noburi"}</button></div>
 {host&&<HostPanel rooms={prop.rooms} inputs={activeHostInputs} from={from} to={to} disabled={!!busy||!dates.length||loaded!==hostStorage} onChange={editHost} onPayout={editPayout}/>}
 {err&&<p role="alert" className="m40warn">{err}</p>}{msg&&<p role="status" className="m40ok">{msg}</p>}
 {!snap?<p className="m40empty">Đọc trực tiếp Noburi để tải bảng giá, trạng thái bán và tồn OTA. Deluxe luôn bị loại.</p>:<>
 <p className="m40meta">{snap.cells.length} ô · {occupied} ô đóng bán · Đọc lúc {new Date(snap.at).toLocaleTimeString("vi-VN")}</p>{livePms&&<p className={pmsCount===snap.cells.length?"m40ok":"m40warn"}>Lịch Noburi: {pmsCount}/{snap.cells.length} ô có dữ liệu PMS hợp lệ. {pmsCount<snap.cells.length?"Ô thiếu lịch không suy công suất từ tồn OTA. Kiểm tra đã cài tiện ích V4.5B.": "Đã đọc tổng phòng/giường, đặt phòng và tồn thực tế; AI sẽ làm mới lịch trước mỗi lần phân tích."}</p>}{snap.notes.map(n=><p key={n} className="m40warn">{n}</p>)}
 <div className="m40scroll"><table><thead><tr><th>Hạng phòng</th>{dates.map(d=><th key={d} className={[0,6].includes(new Date(d+"T00:00:00Z").getUTCDay())?"m40weekend":""}>{d.slice(8)}/{d.slice(5)}<small>{["CN","T2","T3","T4","T5","T6","T7"][new Date(d+"T00:00:00Z").getUTCDay()]}</small></th>)}</tr></thead><tbody>{visible.map(r=><tr key={r.id}><th>{r.name}</th>{snap.cells.filter(c=>c.roomId===r.id).map(showCell)}</tr>)}</tbody></table></div>
 <div className="m40toolbar m40bulk"><label>Kiểu nhập hàng loạt <select value={bulkMode} disabled={!!busy} onChange={e=>BM(e.target.value as "public"|"net")}><option value="public">Giá khách Expedia</option><option value="net">Mục tiêu thực nhận sau phí</option></select></label><label>Số tiền / đêm <input inputMode="numeric" placeholder="VD 1.000.000" value={bulkVal} onChange={e=>V(e.target.value.replace(/[^0-9]/g,"").slice(0,9))} disabled={!!busy}/></label><button disabled={!!busy||!bulkOK} onClick={()=>{D(old=>({...old,...Object.fromEntries(bulkRows.map(r=>[r.id,String(r.price)]))}));P(null)}}>Điền hạng & ngày đang xem</button><button disabled={!dirty||!!busy} onClick={()=>{D({});P(null)}}>Xóa nháp</button></div>
 <div className="m40ai"><div><h3>AI phân tích và đề xuất</h3><p>{host?"AI phân tích giá thuê lại/giá thị trường, chi phí và biên lãi; nếu chưa có giá Host chỉ đề xuất tham khảo. Không coi tồn OTA là nhà sở hữu.":"Ước tính giá 7–30 ngày, phân tích khu vực, lễ và cuối tuần; không tự gửi giá. REM, Bến Thành và Hikari dùng lịch PMS khi có; các cơ sở khác không suy công suất từ tồn OTA."}</p></div><label><input type="checkbox" checked={web} onChange={e=>W(e.target.checked)} disabled={!!busy}/> Tra cứu thị trường online (có phí API)</label><button className="m40primary" disabled={!!busy} onClick={()=>void work("ai")}>{busy==="ai"?"Đang phân tích… "+progress:"Phân tích "+length+" ngày"}</button><p className="m40meta">AI: Không giới hạn lượt/ngày. {branch==="hikari"?"Hikari giới hạn 15 ngày (6 hạng × 15 = 90 ô), chia tối đa 2 lượt AI.  ":""} {ai?"Đã ghi nhận "+(ai.used??"—")+" lượt hôm nay tại lần phân tích gần nhất.":""}</p>{err&&<p role="alert" className="m40warn">{err}</p>}
 {ai&&<div className="m40analysis"><p>{ai.summary}</p><p>{ai.marketSearched?"AI có truy vấn web; kiểm tra nguồn và ngày trước khi dùng.":"Không có nguồn thị trường xác minh; giá chỉ là ước tính."} · Đã ghi nhận {ai.used??"—"} lượt chung hôm nay</p>{ai.sources.length>0&&<ul>{ai.sources.map(s=><li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ul>}<button disabled={!!busy||!copyable.length} onClick={()=>{D(old=>({...old,...Object.fromEntries(copyable.map(s=>[s.id,String(s.price)]))}));P(null)}}>Chép {copyable.length} đề xuất vào nháp</button></div>}</div>
 <div className="m40send">{branch==="rem"&&<><label><input type="checkbox" checked={allowSeed} disabled={!!busy} onChange={e=>{Seed(e.target.checked);P(null)}}/> Cho phép khởi tạo giá gốc 0đ ở ô đã xác minh mapping, đóng bán và tồn OTA 0. Kiểm tra từng hạng trước khi gửi phần còn lại.</label><p>{snap.cells.filter(c=>c.seed).length} ô giá 0 đủ mapping khởi tạo · {snap.cells.filter(c=>!c.write&&!c.seed).length} ô mapping / trạng thái chưa đủ. Trong nháp: {snap.cells.filter(c=>draft[cellId(c)]&&!savedFloors[c.room]).length} thiếu sàn · {snap.cells.filter(c=>draft[cellId(c)]&&savedFloors[c.room]&&Number(draft[cellId(c)])/prop.expedia<savedFloors[c.room]).length} dưới sàn · {snap.cells.filter(c=>draft[cellId(c)]&&guestToBase(branch,Number(draft[cellId(c)]))===c.base).length} đã trùng giá. Các nhóm có thể trùng nhau.</p></>}<label><input type="checkbox" checked={closed} disabled={!!busy||!prop.write} onChange={e=>{C(e.target.checked);P(null)}}/> Cho phép cập nhật giá các ngày đang đóng (không mở bán)</label><p>{host&&"Chỉ ô có xác nhận Host và giá đạt sàn mới đủ điều kiện gửi. "}{Object.keys(draft).length} ô nháp · {entries.length} ô đủ điều kiện gửi. {belowFloor>0&&"Có "+belowFloor+" ô dưới sàn Booking, không gửi. "} Giá Booking ước tính từ giá kênh đọc được × hệ số Booking; giá mới dựa trên giá gốc và quy tắc kế thừa hiện tại, không đổi tỷ lệ OTA.</p><button className="m40primary" disabled={!!busy||!entries.length} onClick={()=>void work("prepare")}>{busy==="prepare"?"Đang đối chiếu…":"Kiểm tra trước khi gửi ("+entries.length+")"}</button></div>
 {preview&&<div className="m40review"><h3>Xác nhận giá gốc – {prop.branch}</h3><p>{preview.rows.length} thay đổi. Chỉ gửi rate, không thay đổi tồn, stop_sell hay tỷ lệ kênh. Giá Booking và Expedia kế thừa có thể cùng thay đổi. {viaVps?"Xác nhận trong 85 giây; VPS chia mỗi đợt tối đa 30 ô cho REM.":"Bản đối chiếu có hiệu lực 2 phút."}</p><div className="m40reviewscroll"><table><thead><tr><th>Hạng</th><th>Ngày</th><th>Giá gốc cũ</th><th>Giá gốc mới</th><th>Giá khách Expedia ~</th><th>Thực nhận ~</th><th>Trạng thái</th></tr></thead><tbody>{preview.rows.map(r=><tr key={cellId(r)}><td>{r.room}</td><td>{r.date}</td><td>{fmt(r.old)}</td><td>{fmt(r.rate)}</td><td>{fmt(Math.round(r.rate*prop.expedia))}</td><td>{fmt(netFor(Math.round(r.rate*prop.expedia),r.roomId))}</td><td>{r.stop?"Đóng":"Mở"} · Tồn {r.available}</td></tr>)}</tbody></table></div><button onClick={()=>{if(viaVps)void remoteApi(actor,{op:"cancel",id:preview.token}).catch(e=>E(e.message));P(null)}} disabled={!!busy}>Hủy</button> <button className="m40primary" disabled={!!busy||!preview.rows.length} onClick={()=>void work("commit")}>{busy==="commit"?"Đang gửi…":"Gửi giá hàng loạt đã xác nhận"}</button></div>}
 </>}
 </section>
}
