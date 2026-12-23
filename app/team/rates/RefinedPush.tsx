"use client";
import {useEffect,useState} from "react";
import {remoteApi,remoteExchange} from "./remote/client";
import {bulkFloors,bulkSummary,type BulkReport} from "./bulkPolicy";
import {notify} from "./notify";
import {dateAdd,type PriceRoom} from "./priceModel";
const EXT="lmcllpbmnlgkhlanggpjcdkibiklcikm";
type Row={room:PriceRoom;date:string;rate:number};
type Preview=Row&{old:number;booking:number|null;expAmazing:number|null;expRefined:number|null;stop?:boolean|null;available?:number|null};
type Reply=Partial<BulkReport>&{blocked?:number;note?:string;detail?:string;token?:string;preview?:Preview[];changes?:number;accepted?:boolean;verified?:boolean;unchanged?:boolean;count?:number;tasks?:string[]};
const messages:Record<string,string>={
 approve:"Mở tiện ích REM • Giá OTA Noburi và cho phép đọc giá.",
 writeApprove:"Mở tiện ích REM • Giá OTA Noburi và bấm Cho phép cập nhật giá Refined.",
 other:"Tiện ích đang liên kết tài khoản khác. Ngắt kết nối và cấp lại quyền.",
 login:"Noburi chưa cho phép phiên đăng nhập này đọc API. Kiểm tra đăng nhập và quyền Setup OTA.",
 branch:"Property không khớp Refined Saigon Rivergate. Đã dừng.",
 mapping:"Chưa xác minh được giá gốc và mapping của tất cả hạng cần gửi. Đã dừng.",
 format:"Dữ liệu giá không hợp lệ hoặc cấu trúc Noburi đã thay đổi. Đã dừng.",
 date:"Chọn tối đa 31 ngày liên tiếp, 124 ô, không có ngày đã qua.",
 wait:"Đợi ít nhất 25 giây rồi kiểm tra lại.",busy:"Tiện ích đang xử lý.",
 expired:"Bản kiểm tra đã hết hạn. Bấm kiểm tra lại.",
 changed:"Giá hoặc mapping Noburi vừa thay đổi. Kiểm tra lại trước khi gửi.",
 rate:"Noburi giới hạn lượt gọi. Hãy đợi và kiểm tra sau.",
 network:"Không kết nối được Noburi. Kiểm tra phiên đăng nhập."
};
const fmt=(v:number|null)=>v===null?"—":v.toLocaleString("vi-VN")+" ₫";
function exchange(actor:string,cmd:string,extra:object):Promise<Reply>{
 return new Promise((resolve,reject)=>{
  if(window.location.origin!=="https://rivergate-pms.vercel.app"){reject(Error("Mở REM chính thức trên Vercel."));return}
  const runtime=(globalThis as unknown as {chrome?:{runtime?:{sendMessage:(id:string,body:unknown,cb:(r:Reply)=>void)=>void;lastError?:unknown}}}).chrome?.runtime;
  if(!runtime?.sendMessage){reject(Error("Chưa cài tiện ích REM • Giá OTA Noburi V2.0."));return}
  const timer=setTimeout(()=>reject(Error("Tiện ích chưa phản hồi. Nếu vừa gửi giá, kiểm tra Noburi trước khi gửi lại.")),cmd==="commitRates"?275000:85000);
  try{runtime.sendMessage(EXT,{v:32,cmd,actor,...extra},r=>{clearTimeout(timer);if(runtime.lastError||!r){reject(Error("Chưa kết nối tiện ích V2.0. Kiểm tra ở chrome://extensions."));return}resolve(r)})}catch{clearTimeout(timer);reject(Error("Không kết nối được tiện ích."))}
 });
}
// Keep every draft cell; group by at most 30 calendar days per request.
export function priceBatches(rows:Row[]){
 const sorted=[...rows].sort((a,b)=>a.date.localeCompare(b.date)||a.room.localeCompare(b.room));
 const batches:{from:string;to:string;rows:Row[]}[]=[];
 for(const r of sorted){
  const last=batches.at(-1);
  if(!last||r.date>dateAdd(last.from,29))batches.push({from:r.date,to:r.date,rows:[r]});
  else {last.rows.push(r);last.to=r.date}
 }
 return batches;
}
export default function RefinedPush({actor,rows,disabled}:{actor:string;rows:Row[];disabled:boolean}){
 const [batchIndex,setBatchIndex]=useState(0);
 const [viaVps,VPS]=useState(false),[allowClosed,C]=useState(false),[allowSeed,Seed]=useState(false);
 useEffect(()=>{try{VPS(sessionStorage.getItem("rem53-vps:"+actor)!=="yes"&&(!((globalThis as any).chrome?.runtime?.sendMessage)||matchMedia("(max-width: 720px)").matches))}catch{}},[actor]);
 const batches=priceBatches(rows),batch=batches[batchIndex]??batches[0],selectedRows=batch?.rows??[];
 const [busy,setBusy]=useState(""),[prepared,setPrepared]=useState<Reply|null>(null),[notice,setNotice]=useState(""),[error,setError]=useState("");
 async function doAction(cmd:"prepareRates"|"commitRates"){
  if(busy||disabled||!selectedRows.length||selectedRows.length>124)return;
  if(cmd==="commitRates"&&!confirm("Xác nhận gửi "+(prepared?.changes??0)+" giá gốc Refined qua VPS? Không đổi tồn hoặc mở bán."))return;
  setBusy(cmd);setError("");setNotice("");
  const token=prepared?.token;setPrepared(null);
  try{
   const floors=await bulkFloors("refined");
   const eligible=selectedRows.filter(r=>!!floors[r.room]&&r.rate>=floors[r.room]);
   if(cmd==="prepareRates"&&!eligible.length)throw Error("Chưa có ô đạt giá sàn Refined. Nhập giá sàn trong Autopilot và kiểm tra giá nháp.");
   if(cmd==="commitRates"&&prepared?.preview?.some(r=>!floors[r.room]||r.rate<floors[r.room]))throw Error("Giá sàn đã đổi; kiểm tra lại.");
   const args=cmd==="prepareRates"?{rows:eligible,allowClosed,allowSeed,floors}:{token};
   const r:Reply=viaVps?await remoteExchange(actor,"refined",cmd,args):await exchange(actor,cmd,args);
   if(r.note==="uncertain"){setError("Chưa xác định kết quả ghi giá. Kiểm tra giá trực tiếp trên Noburi trước khi gửi lại. Hệ thống không tự thử lại.");return}
   if(r.note)throw Error(messages[r.note]||"Chưa hoàn thành.");
   if(cmd==="prepareRates"){
    if(!r.token||!Array.isArray(r.preview)||r.preview.length>eligible.length||!Number.isInteger(r.changes))throw Error("Bản kiểm tra không hợp lệ.");
    if(!r.changes){setNotice("Không có giá cần gửi. "+(selectedRows.length-r.preview.length)+" ô bị bỏ qua do thiếu sàn, đóng bán hoặc mapping.");return}
    setPrepared({...r,blocked:selectedRows.length-r.preview.length});
   }else if(typeof r.total==="number"){setNotice(bulkSummary(r as BulkReport));if(!viaVps)void notify("refined",true,true,[{id:crypto.randomUUID(),kind:r.verified?"price":"error",count:r.count??0}]);
   }else if(r.accepted||r.unchanged){
    setNotice(r.unchanged?"Giá đã trùng với Noburi. Không cần gửi.":r.verified?"Noburi đã tiếp nhận "+r.count+" ô. Giá gốc đọc lại khớp; chờ OTA xử lý tác vụ.":"Noburi đã tiếp nhận "+r.count+" ô. Giá đọc lại chưa khớp hoặc chưa xác minh được; kiểm tra Noburi, không gửi lặp.");
    if(r.tasks?.length)setNotice(v=>v+" Mã tác vụ: "+r.tasks!.join(", "));
   }else throw Error("Phản hồi chưa xác định.");
  }catch(e){setError(e instanceof Error?e.message:"Chưa hoàn thành.")}finally{setBusy("")}
 }
 return <div className="p26-panel" style={{padding:16,marginTop:12}}>
  <div className="p26-sectiontop"><div><h3>Đẩy giá Refined qua Noburi</h3><p>Gửi giá gốc theo ngày. Không sửa tồn, đóng/mở bán hoặc cấu hình kênh. Chọn Chrome tại máy hoặc qua VPS đang đăng nhập Noburi.</p></div></div>
  <div className="remote53mode"><label>Phương thức kết nối <select disabled={!!busy||!!prepared} value={viaVps?"vps":"local"} onChange={e=>VPS(e.target.value==="vps")}><option value="vps">Qua VPS (điện thoại)</option><option value="local">Chrome này</option></select></label></div>
  {<label className="remote53toggle"><input type="checkbox" checked={allowClosed} disabled={!!busy||!!prepared} onChange={e=>C(e.target.checked)}/> Cho phép cập nhật ngày đóng bán (không mở bán)</label>}
  <label className="remote53toggle"><input type="checkbox" checked={allowSeed} disabled={!!busy||!!prepared} onChange={e=>Seed(e.target.checked)}/> Cho phép khởi tạo giá gốc 0đ ở ngày đóng bán, tồn 0 và mapping xác minh.</label>
  <div className="p26-bulkfoot"><label className="p26-field">Khoảng gửi giá
   <select aria-label="Khoảng gửi giá" disabled={!!busy||!!prepared||!batches.length} value={batchIndex} onChange={e=>{setBatchIndex(Number(e.target.value));setPrepared(null);setError("");setNotice("")}}>
    {!batches.length&&<option value={0}>Chưa có giá</option>}
    {batches.map((b,i)=><option key={b.from} value={i}>Đợt {i+1}/{batches.length} · {b.from} – {b.to} · {b.rows.length} ô</option>)}
   </select></label><span>Đang chọn {selectedRows.length}/{rows.length} ô giá. {batches.length>1?"Chọn từng đợt để kiểm tra và gửi; các giá còn lại vẫn giữ nguyên.":"Tối đa 30 ngày; VPS/Chrome tự chia tối đa 30 ô/lần gửi."}</span></div>
  {notice&&<p className="p26-message p26-success" role="status">{notice}</p>}{error&&<p className="p26-message p26-warn" role="alert">{error}</p>}
  {prepared&&<><div className="p26-reviewscroll"><table><thead><tr><th>Ngày</th><th>Hạng</th><th>Giá gốc hiện tại</th><th>Giá gốc mới</th></tr></thead><tbody>{prepared.preview!.map(p=><tr key={p.room+"|"+p.date}><td>{p.date}</td><td>{p.room}</td><td>{fmt(p.old)}</td><td><b>{fmt(p.rate)}</b>{viaVps&&<small> · {p.stop===true?"Đóng":p.stop===false?"Mở":"Chưa rõ trạng thái"}</small>}</td></tr>)}</tbody></table></div><p>{prepared.changes} ô khác giá hiện tại · {prepared.blocked??0} ô bị loại do sàn, trạng thái hoặc mapping. {viaVps?"Xác nhận ngay (lệnh từ xa tối đa 85 giây).":"Bản kiểm tra có hiệu lực 5 phút."}</p></>}
  <div className="p26-topactions">{prepared&&<button disabled={!!busy} onClick={()=>{if(viaVps&&prepared.token)void remoteApi(actor,{op:"cancel",id:prepared.token}).catch(e=>setError(e.message));setPrepared(null)}}>Hủy đối chiếu</button>}<button disabled={disabled||!!busy||!!prepared||!selectedRows.length||selectedRows.length>124} onClick={()=>doAction("prepareRates")}>{busy==="prepareRates"?"Đang kiểm tra Noburi…":"Kiểm tra giá & kết nối Noburi"}</button><button className="p26-primary" disabled={disabled||!!busy||!prepared?.changes||!selectedRows.length} onClick={()=>doAction("commitRates")}>{busy==="commitRates"?"Đang cập nhật…":"Gửi "+(prepared?.changes??0)+" giá lên Refined"}</button></div>
 </div>
}
