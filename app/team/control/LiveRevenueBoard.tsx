"use client";
import {useState} from "react";
import type {combine52} from "./revenue52";
type Schedule=ReturnType<typeof combine52>;
const cash=(v:number|null)=>v===null?"—":v.toLocaleString("vi-VN")+" đ";
const time=(v:number|null)=>v===null?"Chưa đọc":new Date(v).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"});
export default function LiveRevenueBoard({data}:{data:Schedule}){
 const [range,S]=useState(30),[room,R]=useState("all");
 const dates=[...new Set(data.cells.map(c=>c.date))].slice(0,range),rows=data.cells.filter(c=>dates.includes(c.date)&&(room==="all"||c.roomId===room));
 return <div className="c50panel">
 <h3>Lịch Noburi · dữ liệu thật theo ngày</h3>
 <div className="c50metrics">
 <div className="c50metric"><span>Lịch giá và tồn · 15 phút</span><strong>{data.live?"Mới":"Chưa có / cũ"}</strong><small>{time(data.calendarAt)}</small></div>
 <div className="c50metric"><span>Đơn đặt · mỗi giờ</span><strong>{data.recent?"Mới":"Chưa có / cũ"}</strong><small>{time(data.bookingAt)}</small></div>
 <div className="c50metric"><span>Ô có PMS</span><strong>{data.live?data.cells.filter(c=>c.pms).length:"—"}/{data.cells.length}</strong><small>Phòng và giường không gộp công suất</small></div>
 <div className="c50metric"><span>Ô đủ điều kiện dự báo</span><strong>{data.cells.filter(c=>c.estimatedOccupancy!==null).length}/{data.cells.length}</strong><small>Không tính khi thiếu lịch sử hoặc lệch PMS</small></div>
 </div>
 {(!data.live||!data.recent)&&<p className="c50alert">Đợi tiện ích V1.4.0 trên VPS đọc lịch và gửi về REM. Dữ liệu cũ không dùng để dự báo; không coi là phòng trống.</p>}
 {data.host&&<p className="c50alert">Nhà thuê đối tác: số đơn và tồn OTA không xác nhận có nhà thuê thực tế. Không dự báo công suất, không mở bán hoặc tự gửi giá Host.</p>}
 {data.bookingMeta&&<p>Đã nhận {data.bookingMeta.seen} bản ghi thuộc cơ sở · {data.bookingMeta.excluded} loại trừ · {data.bookingMeta.uncertain} chưa xác định ({data.bookingMeta.uncertainFuture} liên quan tương lai). Dữ liệu Gross chỉ từ đơn phân loại được, không phải thực nhận.</p>}
 <div className="c50actions"><select value={room} onChange={e=>R(e.target.value)} aria-label="Hạng phòng"><option value="all">Tất cả hạng</option>{data.rooms.map(r=><option key={r.roomId} value={r.roomId}>{r.room}</option>)}</select>{[7,15,30].map(n=><button key={n} className={range===n?"c50primary":""} onClick={()=>S(n)}>{n} ngày</button>)}</div>
 <div className="c50table"><table style={{minWidth:1110}}><thead><tr><th>Ngày / hạng</th><th>PMS đặt / tổng</th><th>Trống PMS</th><th>Tồn OTA</th><th>Giá khách Expedia ước tính</th><th>Đơn / 24h / 7d</th><th>Gross đã đặt*</th><th>Công suất dự báo</th><th>Gross tăng thêm*</th></tr></thead><tbody>{rows.map(c=><tr key={c.roomId+c.date}><td>{c.date}<br/>{c.room}<small>{c.unit}</small></td><td>{data.live&&c.pms?c.pms.booked+"/"+c.pms.total:"—"}</td><td>{data.live&&c.pms?c.pms.free:"—"}</td><td>{data.live?c.available??"—":"—"}{data.live&&c.closed===true&&<small>Đóng bán</small>}</td><td>{cash(data.live?c.price:null)}</td><td>{data.recent&&c.bookings!==null?c.bookings+" / "+c.h24+" / "+c.d7:"—"}{data.recent&&c.known!==null&&<small>{c.known}/{c.bookings} có ngày tạo</small>}</td><td>{cash(data.recent?c.gross:null)}</td><td>{c.estimatedOccupancy===null?"—":c.estimatedOccupancy+"%"}</td><td>{cash(c.extraGross)}</td></tr>)}</tbody></table></div>
 <h4>Lịch sử 56 ngày</h4>
 <div className="c50table"><table><thead><tr><th>Hạng</th><th>Đêm đã ghi nhận</th><th>Có mốc tạo đơn</th><th>Gross/đêm thường</th><th>Gross/đêm cuối tuần</th></tr></thead><tbody>{data.rooms.map(r=><tr key={r.roomId}><td>{r.room}</td><td>{data.recent?r.history?.nights??"—":"—"}</td><td>{data.recent?r.history?.known??"—":"—"}</td><td>{cash(data.recent?r.history?.weekday??null:null)}</td><td>{cash(data.recent?r.history?.weekend??null:null)}</td></tr>)}</tbody></table></div>
 <p>* Gross ghi nhận phân bổ theo đêm, chưa trừ phí; có thể thiếu đơn nhiều hạng hoặc thiếu giá. Đơn tạo mới là đơn còn hiệu lực, không phải pickup ròng. Dorm không dùng số đơn để dự báo số giường. Giá khách là giá gốc × hệ số, không xác nhận giá đang hiển thị OTA. Không gọi thêm AI.</p>
 </div>
}
