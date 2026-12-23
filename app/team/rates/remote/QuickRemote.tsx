"use client";
import {useState} from "react";
import {dateOK,dateAdd,PRICE_ROOMS,fromEntry} from "../priceModel";
import {properties,guestToBase,validPrice} from "../multi/model";
import {isHost,blankHost,quoteInput,hostFloor,validQuoteOn,type HostInput} from "../multi/host";
import {bulkSummary} from "../bulkPolicy";
import {remoteApi,remoteExchange,labels} from "./client";
import {keys,type RemoteBranch} from "./model";
import "./remote.css";
type PreviewRow={room:string;date:string;rate:number;old:number;stop?:boolean;available?:number};
const money=(v:number)=>v.toLocaleString("vi-VN")+" đ";
export default function QuickRemote({actor,today}:{actor:string;today:string}){
 const [branch,B]=useState<RemoteBranch>("refined"),[room,R]=useState("Studio"),[from,F]=useState(today),[to,T]=useState(today),[price,P]=useState(""),[allow,C]=useState(false),[host,H]=useState<HostInput>({...blankHost}),[busy,U]=useState(""),[msg,M]=useState(""),[review,V]=useState<{token:string;preview:PreviewRow[];changes:number}|null>(null);
 const ref=branch==="refined",prop=ref?null:properties[branch],hostBranch=isHost(branch),factor=ref ? .6 : prop!.expedia;
 const rooms=ref?PRICE_ROOMS.map(x=>({id:x,name:x})):prop!.rooms.filter(r=>branch!=="hikari"||/^(Bed\/2 Bed Single|Bunk Bed A|Standard Family)/i.test(r.name));
 const maxDays=branch==="hikari"?15:30;
 const days=dateOK(from)&&dateOK(to)&&from>=today&&to>=from&&to<=dateAdd(from,maxDays-1)&&to<=dateAdd(today,365)?Array.from({length:Math.round((Date.parse(to)-Date.parse(from))/86400000)+1},(_,i)=>dateAdd(from,i)):[];
 const guest=Number(price),base=ref?fromEntry("refined","expedia",guest)?.base??null:hostBranch?Math.ceil(guest*1000/Math.round(factor*1000)):guestToBase(branch,guest);
 const q=hostBranch?quoteInput(room,host):null,floor=hostFloor(q);
 const valid=!!days.length&&rooms.some(r=>r.id===room)&&validPrice(guest)&&validPrice(base)&&(!hostBranch||!!q&&floor!==null&&validQuoteOn(q,from)&&validQuoteOn(q,to)&&Math.floor(base*Math.round(factor*1000)/1000)>=floor);
 const locked=!!busy||!!review;
 function changeBranch(k:RemoteBranch){B(k);R(k==="refined"?"Studio":properties[k].rooms[0].id);T(from);H({...blankHost});C(false);M("")}
 function setDate(f:string,t:string){F(f);T(t);H(v=>({...v,proof:null}));M("")}
 function hostEdit(k:"cost"|"extra"|"markup"|"payout",v:string){H(h=>({...h,[k]:v.replace(k==="cost"||k==="extra"?/[^0-9]/g:/[^0-9.]/g,"").slice(0,9),proof:null}))}
 async function prepare(){
  if(!valid||locked)return;U("prepare");M("");
  try{
   const rows=days.map(date=>ref?{room,date,rate:base}:{roomId:room,date,rate:base});
   const r=await remoteExchange(actor,branch,ref?"prepareRates":"prepare",{from,to,rows,hostQuotes:q?[q]:[],allowClosed:allow});
   if(!Array.isArray(r.preview)||!r.token)throw Error("Không có bản đối chiếu.");
   if(!r.changes){M("Giá đã khớp Noburi. Không cần gửi.");return}
   V(r);
  }catch(e){M(e instanceof Error?e.message:"Chưa hoàn thành. Xem lịch sử lệnh.")}
  finally{U("")}
 }
 async function commit(){
  if(!review||busy||!confirm("Gửi "+review.changes+" giá gốc "+labels[branch]+"? Các kênh kế thừa có thể đổi. Không thay đổi tồn hoặc mở bán."))return;
  if(hostBranch&&(!q||!validQuoteOn(q,from)||!validQuoteOn(q,to))){M("Xác nhận Host hết hạn. Hủy và đối chiếu lại.");return}
  U("commit");M("");
  try{
   const r=await remoteExchange(actor,branch,ref?"commitRates":"commit",{token:review.token});
   M(typeof r.total==="number"?bulkSummary(r):r.unchanged?"Giá đã khớp, không cần gửi.":r.verified?"Đã đọc lại khớp "+r.count+" giá gốc Noburi. Chờ OTA xử lý; chưa xác minh giá public.":"Chưa rõ kết quả. Kiểm tra trực tiếp Noburi.");
  }catch(e){M(e instanceof Error?e.message:"Chưa xác định kết quả. Không gửi lặp.")}
  finally{U("");V(null)}
 }
 async function cancel(){if(!review||busy)return;U("cancel");try{await remoteApi(actor,{op:"cancel",id:review.token});M("Đã hủy lệnh.")}catch(e){M(e instanceof Error?e.message:"Lệnh đã hết hạn.")}finally{U("");V(null)}}
 return <section className="remote53 quick53"><h3>Chỉnh giá nhanh từ điện thoại</h3><p>Chọn một hạng và khoảng ngày. VPS đọc giá hiện tại trước khi bạn xác nhận. Không chạy AI.</p>
 <div className="quick53grid">
 <label>Cơ sở<select disabled={locked} value={branch} onChange={e=>changeBranch(e.target.value as RemoteBranch)}>{keys.map(k=><option key={k} value={k}>{labels[k]}</option>)}</select></label>
 <label>Hạng phòng<select disabled={locked} value={room} onChange={e=>{R(e.target.value);H({...blankHost});M("")}}>{rooms.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
 <label>Từ ngày<input type="date" min={today} value={from} disabled={locked} onChange={e=>setDate(e.target.value,e.target.value>to?e.target.value:to)}/></label>
 <label>Đến ngày<input type="date" min={from} max={dateOK(from)?dateAdd(from,maxDays-1):undefined} value={to} disabled={locked} onChange={e=>setDate(from,e.target.value)}/></label>
 <label>Giá khách Expedia / đêm (đ)<input inputMode="numeric" value={price} placeholder="VD 900000" disabled={locked} onChange={e=>P(e.target.value.replace(/[^0-9]/g,"").slice(0,9))}/></label>
 </div>
 {hostBranch&&<div className="quick53host"><h4>Chi phí và nguồn Host</h4><div className="quick53grid">{([["cost","Giá thuê/đêm"],["extra","Chi phí thêm/đêm"],["markup","Lãi trên giá vốn (%)"],["payout","Thực nhận (%)"]] as const).map(([k,n])=><label key={k}>{n}<input disabled={locked} inputMode={k==="cost"||k==="extra"?"numeric":"decimal"} value={host[k]} onChange={e=>hostEdit(k,e.target.value)}/></label>)}</div><p>Giá khách tối thiểu: <b>{floor===null?"Chưa đủ chi phí":money(floor)}</b></p><label className="remote53toggle"><input type="checkbox" checked={!!q&&validQuoteOn(q,from)&&validQuoteOn(q,to)} disabled={locked||floor===null||!days.length} onChange={e=>{if(e.target.checked&&!confirm("Đã xác minh giá thuê, nguồn nhà Host và tỷ lệ thực nhận cho tất cả ngày đã chọn?"))return;H(v=>({...v,proof:e.target.checked?{from,to,at:Date.now()}:null}))}}/> Xác nhận nguồn nhà và giá thuê đúng ngày</label></div>}
 {<label className="remote53toggle"><input type="checkbox" checked={allow} disabled={locked} onChange={e=>C(e.target.checked)}/> Cho phép cập nhật giá ngày đóng bán hoặc chưa rõ trạng thái (không mở bán)</label>}
 <p>{days.length} ngày · Giá gốc dự kiến: <b>{validPrice(base)?money(base):"—"}</b> · Thực nhận dự kiến: <b>{validPrice(guest)?money(Math.floor(guest*(q?.payoutBp??8000)/10000)):"—"}</b></p>
 <button className="quick53primary" disabled={!valid||locked} onClick={()=>void prepare()}>{busy==="prepare"?"Đang chờ VPS đối chiếu…":"Kiểm tra giá trên VPS"}</button>
 {review&&<div className="quick53review"><h4>{review.changes} ô thay đổi · Xác nhận ngay</h4><p>Giá gốc cũ → mới. Bản kiểm tra từ xa tối đa 85 giây.</p>{review.preview.map(r=><div className="remote53job" key={r.room+r.date}><div><b>{r.date} · {r.room}</b><small>{r.stop===true?"Đóng bán":r.stop===null?"Chưa rõ trạng thái":""}{typeof r.available==="number"?" · Tồn OTA "+r.available:""}</small></div><div><small>{money(r.old)}</small><b>{money(r.rate)}</b></div></div>)}<div className="remote53mode"><button disabled={!!busy} onClick={()=>void cancel()}>Hủy</button><button className="quick53primary" disabled={!!busy||!review.changes} onClick={()=>void commit()}>{busy==="commit"?"Đang gửi…":"Xác nhận gửi giá qua VPS"}</button></div></div>}
 <p role="status">{msg}</p><small>REM Rivergate chưa có kết nối gửi OTA riêng; không có trong danh sách. Hikari chỉ 4 hạng được phép ghi. Giá công khai OTA cần kiểm tra trên OTA.</small>
 </section>
}
