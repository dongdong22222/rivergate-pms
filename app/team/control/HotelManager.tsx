"use client";
import {useEffect,useState} from "react";
import {controlRequest} from "./client";
type Room={room:string;free:number|null;unit:string;action:string;price:number|null;stage:number;note:string};
type Plan={at:string;today:string;branches:{branch:string;name:string;rows:Room[];status:string;verified:string|null}[]};
const stamp=(s:string|null|undefined)=>s?new Date(s).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"}):"—";
export default function HotelManager({go}:{go:(tab:string)=>void}){
 const [data,D]=useState<Plan|null>(null),[error,E]=useState(""),[busy,B]=useState(false),[refresh,R]=useState(0);
 useEffect(()=>{let active=true,running=false;async function read(){if(running)return;running=true;B(true);try{const p=await controlRequest<Plan>({op:"manager"});if(active){D(p);E("")}}catch(e){if(active)E(e instanceof Error?e.message:"Chưa đọc được kế hoạch.")}finally{running=false;if(active)B(false)}}void read();const t=setInterval(()=>{if(document.visibilityState==="visible")void read()},60000);return()=>{active=false;clearInterval(t)}},[refresh]);
 return <div className="c50panel"><div className="c50row"><div><h3>AI General Manager · V6.0</h3><p>Kế hoạch bán hôm nay · {data?.today||"—"} · {stamp(data?.at)}</p></div><button disabled={busy} onClick={()=>R(v=>v+1)}>{busy?"Đang đọc":"Làm mới"}</button></div>
 <p>Autopilot hiện hữu thực thi và xác minh giá; trung tâm đọc trạng thái, phân loại việc cần xử lý. Không gọi AI thêm cho mỗi lần theo dõi.</p>
 {error&&<p className="c50alert">{error} · Không dùng dữ liệu cũ để quyết định.</p>}
 {!error&&data?.branches.map(b=><div className="c50panel" key={b.branch}><div className="c50row"><strong>{b.name}</strong><small>{b.status}</small></div><small>Sự kiện giá gần nhất: {stamp(b.verified)} · không chứng minh giá public OTA.</small>
 <div className="c50table"><table style={{minWidth:600}}><thead><tr><th>Hạng</th><th>Trống PMS</th><th>Việc ưu tiên</th><th>Giá (nếu có)</th><th>Điều kiện</th></tr></thead><tbody>{b.rows.map(r=><tr key={r.room}><td>{r.room}</td><td>{r.free===null?"—":r.free+" "+r.unit}</td><td>{r.action}{r.stage>0&&<small>Khung giảm {r.stage}%</small>}</td><td>{r.price===null?"—":r.price.toLocaleString("vi-VN")+" đ"}</td><td>{r.note}</td></tr>)}</tbody></table></div></div>)}
 <p>Refined: giá đề xuất của kế hoạch gần nhất. Bến Thành/Hikari: giá khách ước tính từ lịch đọc, không phải giá đích; quyền xả phòng và mốc riêng ở Chrome VPS. Host: chỉ theo dõi, không tự giảm hoặc mở bán.</p><button onClick={()=>go("Giá OTA")}>Mở cấu hình giá và Autopilot</button></div>
}
