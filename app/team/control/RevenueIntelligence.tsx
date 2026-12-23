"use client";
import {useEffect,useRef,useState} from "react";
import {controlRequest} from "./client";
import type {forecast} from "../rates/intelligence";
import type {summarizeObservations} from "./multiHistory";
import LiveRevenueBoard from "./LiveRevenueBoard";
import type {combine52} from "./revenue52";
type Pms=ReturnType<typeof forecast>&{mode:"pms";revision:number;at:string;source?:{at:number;seen:number;uncertain:number;excluded:number;historyStart:string|null}|null};
type Multi={mode:"multi";branch:string;today:string;at:string;rows:ReturnType<typeof summarizeObservations>;schedule:ReturnType<typeof combine52>};
const branches=[["refined","Refined Saigon"],["rem","REM Rivergate"],["benthanh","Bến Thành"],["hikari","Hikari Bùi Viện"],["vinhome","Vinhomes Central Park"],["phanthiet","Novaworld Phan Thiết"]];
const money=(v:number|null|undefined)=>typeof v==="number"?v.toLocaleString("vi-VN")+" đ":"—";
const stamp=(v:string|null)=>v?new Date(v).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"}):"—";
const pct=(v:number|null)=>v===null?"—":v+"%";
function Metric({label,value,help}:{label:string;value:string;help:string}){return <div className="c50metric"><span>{label}</span><strong>{value}</strong><small>{help}</small></div>}
export default function RevenueIntelligence({go}:{go:(tab:string)=>void}){
 const [branch,B]=useState("refined"),[data,D]=useState<Pms|Multi|null>(null),[err,E]=useState(""),[busy,U]=useState(false),[room,R]=useState("all");
 const seq=useRef(0);
 async function load(key:string){
  const id=++seq.current;U(true);E("");
  try{const v=await controlRequest<Pms|Multi>({op:"intelligence",branch:key},35000);if(seq.current===id)D(v)}
  catch(e){if(seq.current===id){E(e instanceof Error?e.message:"Không đọc được dữ liệu.");D(null)}}
  finally{if(seq.current===id)U(false)}
 }
 useEffect(()=>{D(null);R("all");void load(branch);return()=>{seq.current++}},[branch]);
 return <>
 <div className="c50panel"><div className="c50row"><div><h3>Revenue Intelligence · 30 ngày</h3><p>Học từ đơn thực tế và ảnh chụp giá / PMS. Đọc dữ liệu không tốn lượt AI.</p></div><button className="c50primary" onClick={()=>void load(branch)} disabled={busy}>{busy?"Đang đọc…":"Làm mới"}</button></div>
 <div className="c50actions"><select aria-label="Chọn cơ sở" value={branch} onChange={e=>B(e.target.value)}>{branches.map(([k,n])=><option value={k} key={k}>{n}</option>)}</select><button onClick={()=>go("Giá OTA")}>Mở giá OTA</button></div>
 {err&&<p role="alert" className="c50alert">{err}</p>}{data&&<small>Đọc máy chủ: {stamp(data.at)} · Không phải xác minh giá public OTA</small>}
 </div>
 {data?.mode==="pms"&&<>
 {(branch==="refined"||branch==="rem")&&<div className="c50panel"><h3>Đối chiếu nguồn Noburi</h3><p>{data.source?("Đọc "+stamp(new Date(data.source.at).toISOString())+" · "+data.source.seen+" bản ghi · "+data.source.excluded+" loại trừ · "+data.source.uncertain+" chưa xác định"+(Date.now()-data.source.at>90*60000?" · Dữ liệu cũ":"")):"Đợi tiện ích V1.4.0 đọc đơn Noburi."} Lịch dưới đây lấy từ PMS nội bộ Refined; không cộng hai nguồn để tránh đếm trùng.</p></div>}
 <div className="c50metrics">
 <Metric label="Gross đã đặt · 30 ngày" value={money(data.bookedGross)} help="Chỉ đơn một dòng lưu trú có Gross; không phải tiền thực nhận"/>
 <Metric label="Kịch bản Gross · 30 ngày" value={money(data.scenarioGross)} help="Mô hình lịch sử; không phải cam kết doanh thu"/>
 <Metric label="Đêm có dự báo" value={data.days.filter(d=>d.forecast!==null).length+"/30"} help="Chỉ khi đủ dữ liệu mọi hạng nội bộ"/>
 <Metric label="Đêm đặt chưa tính Gross" value={String(data.excluded)} help="Đơn nhiều hạng hoặc thiếu Gross"/>
 </div>
 <div className="c50panel"><h3>Công suất nội bộ theo ngày</h3><p><span className="ri51legend current"/> Đã đặt (xếp + chờ) <span className="ri51legend estimate"/> Ước tính từ lịch sử</p>
 <div className="ri51chart">{data.days.map(d=><div className="ri51day" key={d.date} title={d.date+" · đã đặt "+pct(d.bookedPct)+" · dự báo "+pct(d.forecast)}><div className="ri51bars">{d.forecast!==null&&<i className="ri51estimate" style={{height:Math.min(100,d.forecast)+"%"}}/>}{d.bookedPct!==null&&<i className="ri51booked" style={{height:Math.min(100,d.bookedPct)+"%"}}/>}</div><small>{d.date.slice(8)}</small></div>)}</div>
 <div className="c50table"><table style={{minWidth:680}}><thead><tr><th>Ngày</th><th>Đã đặt / tổng</th><th>Dự báo</th><th>Gross đã đặt</th><th>Gross tăng thêm (kịch bản)</th></tr></thead><tbody>{data.days.map(d=><tr key={d.date}><td>{d.date}</td><td>{d.capacity?d.booked+"/"+d.capacity:"—"}</td><td>{pct(d.forecast)}</td><td>{money(d.bookedGross)}</td><td>{money(d.extraGross)}</td></tr>)}</tbody></table></div>
 <p>Ước tính từ số đêm lịch sử 56 ngày đã check-out, cùng nhóm ngày thường/cuối tuần và thời điểm tạo đơn. Không giả định đủ dữ liệu khi thiếu mốc tạo đơn; không dự báo hạng thuê Host. Tồn nội bộ hiện tại dùng làm giới hạn, không phải công suất lịch sử.</p></div>
 <div className="c50panel"><h3>Dữ liệu đã học</h3><div className="c50table"><table style={{minWidth:620}}><thead><tr><th>Hạng</th><th>Đêm lịch sử</th><th>Có mốc tạo</th><th>Gross/đêm thường</th><th>Gross/đêm cuối tuần</th></tr></thead><tbody>{data.rooms.map(r=><tr key={r.room}><td>{r.room}</td><td>{r.nights}</td><td>{r.known}/{r.nights}</td><td>{money(r.weekday)}</td><td>{money(r.weekend)}</td></tr>)}</tbody></table></div><p>Autopilot V5.1 tăng tối đa 5 điểm % khi công suất 60–99%, còn trong 14 ngày, có ít nhất 2 booking mới trong 24h, đủ mốc tạo và có giá sàn. Vẫn giới hạn giá theo cấu hình; không tăng cộng dồn.</p></div>
 </>}
 {data?.mode==="multi"&&<><LiveRevenueBoard key={branch} data={data.schedule}/><div className="c50panel"><h3>Ảnh chụp từ phân tích giá đã hoàn thành</h3>
 <p>Thu thập khi AI hiện hữu chạy, không gọi thêm AI. Các ngày/hạng chưa có ảnh chụp không được coi là trống.</p>
 {!data.rows.length?<p className="c50alert">Chưa có ảnh chụp AI. Đợi lần phân tích AI kế tiếp trên VPS hoặc phân tích thủ công trong Giá OTA.</p>:<>
 <div className="c50metrics"><Metric label="Ô đã quan sát" value={String(data.rows.length)} help="Không phải số ô đã gửi"/><Metric label="Có PMS" value={String(data.rows.filter(r=>r.pms_total!==null).length)} help="Dorm tính theo giường, không gộp với phòng"/><Metric label="Có đối chiếu lịch" value={String(data.rows.filter(r=>r.deltaBooked!==null).length)} help="Chênh lệch số đơn vị đặt giữa 2 ảnh"/><Metric label="Có đề xuất" value={String(data.rows.filter(r=>r.proposed_price!==null).length)} help="Chưa xác minh ghi OTA"/></div>
 <div className="c50actions"><select value={room} onChange={e=>R(e.target.value)} aria-label="Hạng phòng"><option value="all">Tất cả hạng</option>{[...new Set(data.rows.map(r=>r.room))].map(r=><option key={r}>{r}</option>)}</select></div>
 <div className="c50table"><table style={{minWidth:850}}><thead><tr><th>Ngày / hạng</th><th>PMS đã đặt</th><th>Chênh lệch đơn vị đặt</th><th>Giá public ước tính khi đọc</th><th>AI đề xuất</th><th>Giá sàn Host</th><th>Thời điểm</th></tr></thead><tbody>{data.rows.filter(r=>room==="all"||r.room===room).map(r=><tr key={r.cell}><td>{r.stay_day}<br/>{r.room}</td><td>{r.pms_total===null?"—":r.pms_booked+"/"+r.pms_total}{r.closed===true&&<small>Đóng bán</small>}</td><td>{r.deltaBooked===null?"—":r.deltaBooked>0?"+"+r.deltaBooked:r.deltaBooked}</td><td>{money(r.public_price)}</td><td>{money(r.proposed_price)}</td><td>{money(r.host_floor)}{r.host_floor!==null&&<small>{r.host_confirmed?"Có xác nhận tại lúc phân tích":"Chưa xác nhận"} · Không phải xác nhận hiện tại</small>}</td><td>{stamp(r.observed_at)}{Date.now()-Date.parse(r.observed_at)>24*3600000&&<small>Dữ liệu cũ</small>}</td></tr>)}</tbody></table></div>
 <p>Không suy doanh thu/công suất tương lai khi chưa có lịch sử đủ. Chênh lệch booking có thể do hủy hoặc chuyển lịch, không chứng minh tác động của giá. Vinhomes và Phan Thiết không tự gửi khi chưa xác minh Host.</p></>}
 </div></>}
 </>;
}
