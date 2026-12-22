"use client";
import {useState} from "react";
import type {PriceRoom} from "./priceModel";
const EXT="lmcllpbmnlgkhlanggpjcdkibiklcikm";
type Row={room:PriceRoom;date:string;rate:number};
type Preview=Row&{old:number;booking:number|null;expAmazing:number|null;expRefined:number|null};
type Reply={note?:string;detail?:string;token?:string;preview?:Preview[];changes?:number;accepted?:boolean;verified?:boolean;unchanged?:boolean;count?:number;tasks?:string[]};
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
  const timer=setTimeout(()=>reject(Error("Tiện ích chưa phản hồi. Nếu vừa gửi giá, kiểm tra Noburi trước khi gửi lại.")),85000);
  try{runtime.sendMessage(EXT,{v:32,cmd,actor,...extra},r=>{clearTimeout(timer);if(runtime.lastError||!r){reject(Error("Chưa kết nối tiện ích V2.0. Kiểm tra ở chrome://extensions."));return}resolve(r)})}catch{clearTimeout(timer);reject(Error("Không kết nối được tiện ích."))}
 });
}
export default function RefinedPush({actor,rows,disabled}:{actor:string;rows:Row[];disabled:boolean}){
 const [busy,setBusy]=useState(""),[prepared,setPrepared]=useState<Reply|null>(null),[notice,setNotice]=useState(""),[error,setError]=useState("");
 async function doAction(cmd:"prepareRates"|"commitRates"){
  if(busy||disabled)return;
  setBusy(cmd);setError("");setNotice("");
  const token=prepared?.token;setPrepared(null);
  try{
   const r=await exchange(actor,cmd,cmd==="prepareRates"?{rows}:{token});
   if(r.note==="uncertain"){setError("Chưa xác định kết quả ghi giá. Kiểm tra giá trực tiếp trên Noburi trước khi gửi lại. Hệ thống không tự thử lại.");return}
   if(r.note)throw Error(messages[r.note]||"Chưa hoàn thành.");
   if(cmd==="prepareRates"){
    if(!r.token||!Array.isArray(r.preview)||r.preview.length!==rows.length||!Number.isInteger(r.changes))throw Error("Bản kiểm tra không hợp lệ.");
    setPrepared(r);
   }else if(r.accepted||r.unchanged){
    setNotice(r.unchanged?"Giá đã trùng với Noburi. Không cần gửi.":r.verified?"Noburi đã tiếp nhận "+r.count+" ô. Giá gốc đọc lại khớp; chờ OTA xử lý tác vụ.":"Noburi đã tiếp nhận "+r.count+" ô. Giá đọc lại chưa khớp hoặc chưa xác minh được; kiểm tra Noburi, không gửi lặp.");
    if(r.tasks?.length)setNotice(v=>v+" Mã tác vụ: "+r.tasks!.join(", "));
   }else throw Error("Phản hồi chưa xác định.");
  }catch(e){setError(e instanceof Error?e.message:"Chưa hoàn thành.")}finally{setBusy("")}
 }
 return <div className="p26-panel" style={{padding:16,marginTop:12}}>
  <div className="p26-sectiontop"><div><h3>Đẩy giá Refined qua Noburi</h3><p>Gửi giá gốc theo ngày. Không sửa tồn, đóng/mở bán hoặc cấu hình kênh. Chỉ hoạt động trong Chrome đã đăng nhập Noburi.</p></div></div>
  {notice&&<p className="p26-message p26-success" role="status">{notice}</p>}{error&&<p className="p26-message p26-warn" role="alert">{error}</p>}
  {prepared&&<><div className="p26-reviewscroll"><table><thead><tr><th>Ngày</th><th>Hạng</th><th>Giá gốc hiện tại</th><th>Giá gốc mới</th></tr></thead><tbody>{prepared.preview!.map(p=><tr key={p.room+"|"+p.date}><td>{p.date}</td><td>{p.room}</td><td>{fmt(p.old)}</td><td><b>{fmt(p.rate)}</b></td></tr>)}</tbody></table></div><p>{prepared.changes} ô khác giá hiện tại. Bản kiểm tra có hiệu lực 5 phút.</p></>}
  <div className="p26-topactions"><button disabled={disabled||!!busy||!rows.length||rows.length>124} onClick={()=>doAction("prepareRates")}>{busy==="prepareRates"?"Đang kiểm tra Noburi…":"Kiểm tra giá & kết nối Noburi"}</button><button className="p26-primary" disabled={disabled||!!busy||!prepared?.changes} onClick={()=>doAction("commitRates")}>{busy==="commitRates"?"Đang cập nhật…":"Gửi "+(prepared?.changes??0)+" giá lên Refined"}</button></div>
 </div>
}
