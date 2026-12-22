"use client";
import {useState} from "react";
import type {Board} from "../model";
import {orderBranch} from "../branches";
import {active,validate} from "../../schedule";
import {compare,linked,type Snapshot} from "./syncModel";
import "./scheduleSync.css";
const EXT="lmcllpbmnlgkhlanggpjcdkibiklcikm";
const messages:Record<string,string>={approve:"Mở tiện ích REM Giá OTA và cho phép kết nối.",other:"Tiện ích liên kết với Admin khác.",login:"Đăng nhập Noburi trong Chrome.",wait:"Chờ ít nhất 60 giây giữa các lượt đọc.",busy:"Tiện ích đang chạy đồng bộ giá. Thử lại sau.",rate:"Noburi đang giới hạn truy cập.",moved:"Danh sách Noburi vừa thay đổi. Đọc lại.",format:"Cấu trúc nguồn khác mẫu.",limit:"Vượt giới hạn đọc.",branch:"Không xác nhận được Refined.",network:"Chưa đọc được Noburi."};
function scan(actor:string):Promise<Snapshot>{
 return new Promise((resolve,reject)=>{
  if(location.origin!=="https://rivergate-pms.vercel.app")return reject(Error("Mở REM chính thức trên Vercel."));
  const c=(globalThis as any).chrome?.runtime;
  if(!c?.sendMessage)return reject(Error("Cần REM Giá OTA V2.2."));
  const timer=setTimeout(()=>reject(Error("Tiện ích hết thời gian phản hồi.")),190000);
  try{c.sendMessage(EXT,{v:32,cmd:"readSchedule",actor},(r:{schedule?:Snapshot;note?:string})=>{
   clearTimeout(timer);if(c.lastError||!r)return reject(Error("Cần nạp lại REM Giá OTA V2.2 trong Chrome."));
   if(!r.schedule||!Array.isArray(r.schedule.items))return reject(Error(messages[r.note||"network"]||messages.network));
   resolve(r.schedule);
  })}catch{clearTimeout(timer);reject(Error("Chưa kết nối tiện ích V2.2."))}
 });
}
export default function ScheduleSync({actor,board,today,disabled,send}:{actor:string;board:Board;today:string;disabled:boolean;send:(p:Record<string,unknown>)=>Promise<boolean>}){
 const [snapshot,S]=useState<Snapshot|null>(null),[busy,B]=useState(false),[msg,M]=useState(""),[selected,Q]=useState<string[]>([]),[open,O]=useState(true),[filter,F]=useState("diff");
 const rows=(snapshot?.items||[]).flatMap(r=>{
  const o=linked(board.orders,r);
  if(!o)return [];
  if(r.end<=today&&o.stays.every(s=>s.end<=today))return [];
  return [{r,o,c:compare(o,r,board.orders,board.rooms,today)}];
 });
 const different=rows.filter(x=>!x.c.same||x.c.reason);
 const safe=different.filter(x=>x.c.next);
 const unlinked=(snapshot?.items||[]).filter(r=>r.end>today&&r.status==="ACTIVE"&&!linked(board.orders,r));
 const localOnly=board.orders.filter(o=>active(o)&&orderBranch(o,board.rooms)==="refined"&&o.stays.some(s=>s.end>today)&&!o.noburi);
 const missing=board.orders.filter(o=>active(o)&&o.noburi&&o.stays.some(s=>s.end>today)&&snapshot&&!snapshot.items.some(r=>r.id===o.noburi?.id&&r.key===o.noburi?.key));
 async function read(){B(true);M("");S(null);Q([]);try{S(await scan(actor));M("Đã đọc lịch Noburi. Chọn dòng cần lấy về REM.")}catch(e){M((e as Error).message)}finally{B(false)}}
 async function apply(){
  if(!snapshot||Date.now()-snapshot.at>300000){M("Bản đọc quá 5 phút. Hãy đọc lại trước khi lưu.");return}
  const changes=safe.filter(x=>selected.includes(x.o.id)).map(x=>x.c.next!);
  if(!changes.length)return;
  const byId=new Map(changes.map(o=>[o.id,o]));
  const err=validate(board.orders.map(o=>byId.get(o.id)||o),board.rooms);
  if(err){M(err);return}
  if(!confirm("Lấy "+changes.length+" thay đổi lịch Noburi về REM? Không thay đổi tiền, trạng thái hay gửi ngược Noburi."))return;
  B(true);try{const ok=await send({op:"orders",branch:"refined",orders:changes});if(ok){Q([]);M("Đã lưu "+changes.length+" lịch vào REM.")}else M("Chưa lưu được. Kiểm tra thông báo của REM.")}finally{B(false)}
 }
 const show=filter==="all"?rows:different;
 return <section className="sync34">
  <div className="sync34head"><div><span className="sync34tag">REFINED SAIGON RIVERGATE</span><h2>Đồng bộ lịch căn hộ</h2><p>Ghép bằng mã căn và ID đơn. Giữ danh mục căn của REM.</p></div><button onClick={()=>O(!open)}>{open?"Thu gọn":"Mở rộng"}</button></div>
  {open&&<><div className="sync34bar"><button className="sync34primary" disabled={busy||disabled} onClick={()=>void read()}>{busy?"Đang xử lý…":"Đọc lịch Noburi"}</button><a href="https://pms.noburi.vn/index.html" target="_blank" rel="noreferrer">Mở Noburi ↗</a><span>Chỉ đọc / đối chiếu · Chưa có API ghi lịch ngược</span></div>
  {msg&&<p role="status" className="sync34message">{msg}</p>}
  {snapshot&&<><div className="sync34stats"><div><strong>{rows.length}</strong>Đã liên kết</div><div><strong>{safe.length}</strong>Có thể lấy về</div><div><strong>{different.length-safe.length}</strong>Cần kiểm tra</div><div><strong>{localOnly.length}</strong>Đơn REM chưa liên kết</div></div>
  <div className="sync34bar"><label><input type="checkbox" checked={safe.length>0&&safe.every(x=>selected.includes(x.o.id))} onChange={e=>Q(e.target.checked?safe.map(x=>x.o.id):[])} disabled={busy||disabled||!safe.length}/> Chọn tất cả dòng hợp lệ</label><select value={filter} onChange={e=>F(e.target.value)}><option value="diff">Có khác biệt</option><option value="all">Tất cả đã liên kết</option></select><button className="sync34primary" onClick={()=>void apply()} disabled={busy||disabled||!safe.some(x=>selected.includes(x.o.id))}>Lấy {safe.filter(x=>selected.includes(x.o.id)).length} lịch về REM</button></div>
  <div className="sync34scroll"><table><thead><tr><th></th><th>Đơn REM</th><th>Lịch REM</th><th>Lịch Noburi</th><th>Đối chiếu</th></tr></thead><tbody>{show.map(({o,r,c})=><tr key={o.id}><td><input aria-label={"Chọn "+o.id} type="checkbox" disabled={!c.next||busy||disabled} checked={!!c.next&&selected.includes(o.id)} onChange={e=>Q(e.target.checked?[...selected,o.id]:selected.filter(id=>id!==o.id))}/></td><td><b>{o.id}</b></td><td>{c.local}<small>{o.stays[0]?.start} → {o.stays[0]?.end}</small></td><td>{r.room}<small>{r.start} → {r.end}</small></td><td>{c.reason|| (c.same?"Khớp":"Có thể lấy về REM (chỉ lịch)")}</td></tr>)}</tbody></table>{!show.length&&<p>Không có dòng khác biệt đã liên kết.</p>}</div>
  <details><summary>Đơn chưa liên kết · Noburi {unlinked.length} / REM {localOnly.length} / không tìm thấy nguồn {missing.length}</summary><p>Không tự tạo đơn trùng, không tự hủy và không ghép bằng tên khách. Đơn OTA mới vẫn theo luồng nhận đơn hiện tại.</p><div className="sync34scroll"><table><thead><tr><th>Nguồn</th><th>ID / mã đơn</th><th>Lịch / căn</th></tr></thead><tbody>{unlinked.map(r=><tr key={"n"+r.id}><td>Noburi</td><td>{r.id}</td><td>{r.room} · {r.start} → {r.end}</td></tr>)}{[...localOnly,...missing].map(o=><tr key={"o"+o.id}><td>REM</td><td>{o.id}</td><td>{o.stays.map(s=>(board.rooms.find(r=>r.id===s.room)?.code||"Chờ xếp")+" · "+s.start+" → "+s.end).join("; ")}</td></tr>)}</tbody></table></div></details>
  <p className="sync34foot">Đọc {snapshot.pages} trang · bỏ qua {snapshot.excluded} dòng Deluxe / thiếu ID. Đơn đã nhận khách, khóa, Host, nhiều chặng, hủy hoặc trùng lịch không được tự sửa.</p></>}
  </>}
 </section>
}
