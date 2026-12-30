"use client";
import {useState} from "react";
type Row={room:string;date:string;free:number|null;stock:string;available?:number;base?:number;rate:number|null;ota?:number;noburi?:number;why:string[]};
export type Audit75={report?:Row[];notes?:string[];note?:string};
const money=(v?:number|null)=>v?.toLocaleString("vi-VN")??"—";
export function Panel75({check}:{check:()=>Promise<Audit75>}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[rows,setRows]=useState<Row[]>([]),[filter,setFilter]=useState("all");
 async function go(){
  setBusy(true);setRows([]);setMessage("Đang đọc Noburi…");
  try{
   const a=await check();
   if(!a.report?.length)throw Error(a.note||"Cập nhật tiện ích V7.5 trên VPS.");
   setRows(a.report);
   setMessage(new Date().toLocaleTimeString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"})+" giờ VN · "+a.report.filter(r=>!r.why.length).length+"/"+a.report.length+" ô qua kiểm tra giá tại tiện ích. Máy chủ còn kiểm tra riêng. "+(a.notes||[]).join(" "));
  }catch(e){setMessage(e instanceof Error?e.message:"Chưa đọc được lịch.")}
  finally{setBusy(false)}
 }
 const visible=rows.filter(r=>filter==="all"||(filter==="stock"?!["Giữ tồn","Giữ đóng"].includes(r.stock):filter==="blocked"?r.why.length:!r.why.length));
 return <section style={{margin:"12px",padding:14,border:"1px solid #8daea8",borderRadius:14}}>
 <strong>REM Rivergate · Đối chiếu 30 ngày</strong>
 <p>Tồn theo kế hoạch PMS gồm đơn chờ, trực tiếp và gia hạn. Số OTA đối chiếu theo tổng từng hạng/ngày. Chỉ đề xuất tồn, không ghi hay mở bán.</p>
 <button type="button" className="p26-btn" disabled={busy} onClick={go}>Đối chiếu PMS và Noburi</button>
 <p role="status">{message}</p>
 {!!rows.length&&<><select aria-label="Lọc kết quả đối chiếu" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tất cả</option><option value="stock">Tồn cần xem</option><option value="blocked">Giá bị chặn</option><option value="pass">Giá qua kiểm tra</option></select>
 <div style={{overflow:"auto",maxHeight:390}}><table style={{minWidth:890,width:"100%",textAlign:"left",fontSize:13}}>
 <thead><tr>{["Ngày","Hạng","Trống REM","Tồn OTA","Đơn OTA REM / Noburi","Xử lý tồn","Giá gốc","Gốc đề xuất","Kiểm tra giá"].map(h=><th style={{padding:7}} key={h}>{h}</th>)}</tr></thead>
 <tbody>{visible.map(r=><tr key={r.date+r.room}>{[r.date,r.room,r.free??"—",r.available??"—",(r.ota??"—")+" / "+(r.noburi??"—"),r.stock,money(r.base),money(r.rate),r.why.join(" · ")||"Qua kiểm tra"].map((s,i)=><td key={i} style={{padding:7,borderTop:"1px solid #899a9938",fontWeight:i===5?700:400}}>{s}</td>)}</tr>)}</tbody>
 </table></div></>}
 </section>
}
