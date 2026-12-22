"use client";
import {useState} from "react";
import {blankHost,hostFloor,quoteInput,validQuoteOn,type HostInput} from "./host";
const money=(v:number|null)=>v===null?"—":v.toLocaleString("vi-VN")+" đ";
export default function HostPanel({rooms,inputs,from,to,disabled,onChange,onPayout}:{rooms:{id:string;name:string}[];inputs:Record<string,HostInput>;from:string;to:string;disabled:boolean;onChange:(id:string,v:HostInput)=>void;onPayout:(v:string)=>void}){
 const [payout,P]=useState("80");
 return <section className="m41host"><div className="m41top"><div><h3>Host Revenue · Thuê nhà đối tác</h3><p>Không có tồn nhà sở hữu. AI ưu tiên lãi trên giá vốn; không hạ giá để lấp đầy. Nhập giá vốn ước tính để phân tích, hoặc xác nhận giá thuê và nguồn nhà cho đúng khoảng ngày trước khi gửi giá.</p></div><strong className="m40badge">HOST ONLY</strong></div>
 <div className="m41payout"><label>Tỷ lệ thực nhận OTA trên giá khách (%) <input placeholder="80" inputMode="decimal" value={payout} disabled={disabled} onChange={e=>P(e.target.value.replace(/[^\d.]/g,"").slice(0,6))}/></label><button disabled={disabled||!/^\d{1,3}(\.\d{1,2})?$/.test(payout)||Number(payout)<=0||Number(payout)>100} onClick={()=>onPayout(payout)}>Áp dụng cho mọi hạng</button><small>Mặc định thực nhận 80% (hoa hồng 20% trên giá khách). Không phải hệ số 0,6. Sửa nếu đối soát cho thấy tỷ lệ khác.</small></div>
 <div className="m41scroll"><table><thead><tr><th>Hạng</th><th>Giá Host / đêm</th><th>Chi phí thêm / đêm</th><th>Lãi trên giá vốn (%)</th><th>Thực nhận (%)</th><th>Giá khách tối thiểu</th><th>Nguồn Host xác nhận</th></tr></thead><tbody>{rooms.map(r=>{
  const v=inputs[r.id]??blankHost,q=quoteInput(r.id,v),floor=hostFloor(q),yes=validQuoteOn(q,from)&&validQuoteOn(q,to);
  const edit=(field:"cost"|"extra"|"markup"|"payout",value:string)=>onChange(r.id,{...v,[field]:field==="cost"||field==="extra"?value.replace(/[^0-9]/g,"").slice(0,9):value.replace(/[^\d.]/g,"").slice(0,6),proof:null});
  return <tr key={r.id}><th>{r.name}</th><td><input aria-label={r.name+" giá Host"} inputMode="numeric" value={v.cost} placeholder="Chưa có" disabled={disabled} onChange={e=>edit("cost",e.target.value)}/></td><td><input aria-label={r.name+" chi phí thêm"} inputMode="numeric" value={v.extra} disabled={disabled} onChange={e=>edit("extra",e.target.value)}/></td><td><input aria-label={r.name+" lợi nhuận %"} inputMode="decimal" value={v.markup} disabled={disabled} onChange={e=>edit("markup",e.target.value)}/></td><td><input aria-label={r.name+" tỷ lệ thực nhận"} inputMode="decimal" value={v.payout} placeholder="Chưa có" disabled={disabled} onChange={e=>edit("payout",e.target.value)}/></td><td><b>{money(floor)}</b><small>{floor===null?"Thiếu chi phí / thực nhận":yes?"Đã xác nhận":"Sàn ước tính"}</small></td><td><label className="m41check"><input type="checkbox" checked={yes} disabled={disabled||floor===null} onChange={e=>{
   if(e.target.checked&&!confirm("Bạn đã xác minh giá thuê, nguồn nhà Host và tỷ lệ thực nhận OTA cho toàn bộ "+from+" – "+to+" của "+r.name+"? Chỉ xác nhận nếu Host có thể cung cấp nhà ở các ngày này."))return;
   onChange(r.id,{...v,proof:e.target.checked?{from,to,at:Date.now()}:null});
  }}/> {yes?"Đã xác nhận":"Chưa xác nhận"}</label></td></tr>
 })}</tbody></table></div>
 <p>Lãi mục tiêu mặc định 20% trên tổng giá vốn (khác với hoa hồng OTA 20%, có thể sửa). Xác nhận chỉ có hiệu lực trong phạm vi ngày đã chọn, tối đa 4 giờ và không lưu qua phiên trang. Chưa có giá vốn vẫn có thể phân tích AI, nhưng không được gửi giá Host. Giá cũ thấp hơn sàn có thể nâng lên sàn.</p></section>
}
