"use client";
import {useState,useMemo} from "react";
import type {State} from "./model";
import {summary,type TrashRow} from "./trashModel";
import {BRANCH_NAMES,type Branch} from "./branches";
import "./testTrash.css";
const money=(n:number)=>n.toLocaleString("vi-VN")+" đ";
const fold=(s:string)=>s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d");
type Filter="all"|"stay"|"paid"|"waiting"|"cancelled"|"protected";
const filters:Record<Filter,string>={all:"Mọi trạng thái",stay:"Đã lưu trú / có lịch sử",paid:"Có dữ liệu tiền",waiting:"Chờ xếp",cancelled:"Đã hủy",protected:"Được bảo vệ"};
export default function TestTrash({state,disabled,send}:{state:State;disabled:boolean;send:(p:Record<string,unknown>)=>Promise<boolean>}){
 const [branch,B]=useState<Branch>("rem"),[mode,M]=useState<"active"|"trash">("active"),[query,Q]=useState(""),[filter,J]=useState<Filter>("all"),[sort,T]=useState("id"),[selected,S]=useState<string[]>([]),[reason,R]=useState(""),[ack,A]=useState(false),[finance,F]=useState(false),[stay,H]=useState(false),[notice,N]=useState("");
 const all=useMemo(()=>state.board.orders.map(o=>summary(state.board,o)),[state.board]);
 const rows=(mode==="trash"?state.testTrash||[]:all).filter(r=>r.branch===branch);
 const match=(r:TrashRow)=>filter==="all"||filter==="stay"&&r.stayTest||filter==="paid"&&r.finance||filter==="waiting"&&r.rooms.includes("Chờ xếp")||filter==="cancelled"&&r.status==="Đã hủy"||filter==="protected"&&!!r.reason;
 const terms=fold(query.trim()).split(/\s+/).filter(Boolean);
 const visible=rows.filter(r=>match(r)&&terms.every(t=>fold([r.id,r.name,r.rooms,r.source,r.dates,r.status].join(" ")).includes(t))).sort((a,b)=>sort==="gross"?b.gross-a.gross:sort==="paid"?b.paid-a.paid:a.id.localeCompare(b.id,undefined,{numeric:true}));
 const picked=rows.filter(r=>selected.includes(r.id)&&!r.reason),needsFinance=mode==="active"&&picked.some(r=>r.finance),needsStay=mode==="active"&&picked.some(r=>r.stayTest);
 const eligible=visible.filter(r=>!r.reason),canBulk=!!query.trim()||filter!=="all";
 function reset(){S([]);A(false);F(false);H(false);N("")}
 function select(id:string,checked:boolean){A(false);F(false);H(false);N("");S(old=>checked?[...new Set([...old,id])].slice(0,100):old.filter(x=>x!==id))}
 const ready=!!picked.length&&ack&&(mode!=="active"||(reason.trim().length>=5&&(!needsFinance||finance)&&(!needsStay||stay)));
 async function apply(){
  if(!ready)return;
  if(!confirm((mode==="active"?"Đưa ":"Khôi phục ")+picked.length+" đơn "+BRANCH_NAMES[branch]+"? "+(mode==="active"?"Chỉ dữ liệu TEST trong REM; không hủy OTA.":"Kiểm tra trùng lịch trước khi lưu.")))return;
  if(await send({op:mode==="active"?"testTrash":"testRestore",branch,ids:picked.map(r=>r.id),reason,confirm:true,confirmFinance:finance,confirmStay:stay})){const count=picked.length;reset();R("");N(mode==="active"?"Đã đưa "+count+" đơn test vào thùng rác.":"Đã khôi phục "+count+" đơn.")}
 }
 function row(r:TrashRow){return <tr key={r.id} className={selected.includes(r.id)?"trashSelected":undefined}>
  <td><input type="checkbox" aria-label={"Chọn "+r.id} disabled={disabled||!!r.reason||(!selected.includes(r.id)&&selected.length>=100)} checked={selected.includes(r.id)} onChange={e=>select(r.id,e.target.checked)}/></td>
  <td><b>{r.name}</b><small>{r.id} · {r.source}</small></td><td>{r.rooms}<small>{r.dates}</small></td>
  <td>{r.status}{r.stayTest&&<small>{r.stayHistory} mốc lịch sử lưu trú</small>}</td><td>{money(r.gross)}<small>Đã thu: {money(r.paid)}</small></td>
  <td>{r.receiptCount} thu · {r.paymentCount} chi{r.hostCost>0&&<small>Chi phí Host: {money(r.hostCost)}</small>}{r.finance&&<small>Có dữ liệu tiền</small>}</td>
  <td>{r.reason?<span className="trashBlock">{r.reason}</span>:r.mark?<><b>{r.mark.by}</b><small>{new Date(r.mark.at).toLocaleString("vi-VN")} · {r.mark.reason}</small></>:<span>Chọn nếu là đơn test</span>}</td></tr>}
 return <section className="trash66">
 <header><h2>Quản lý đơn test</h2><p>Chỉ chọn đơn ảo do bạn tạo để thử nghiệm. Không gửi lệnh xóa hoặc hủy sang Noburi / OTA hay hệ thống khai báo lưu trú.</p></header>
 <div className="trashBar"><label>Chi nhánh <select value={branch} onChange={e=>{B(e.target.value as Branch);reset()}} disabled={disabled}><option value="rem">REM Rivergate</option><option value="refined">Refined Saigon</option></select></label>
 <button disabled={disabled} aria-pressed={mode==="active"} onClick={()=>{M("active");reset()}}>Đơn trong PMS</button><button disabled={disabled} aria-pressed={mode==="trash"} onClick={()=>{M("trash");reset()}}>Thùng rác ({(state.testTrash||[]).filter(r=>r.branch===branch).length})</button></div>
 <div className="trashBar"><input aria-label="Tìm đơn" placeholder="Tìm tên, mã đơn, căn, nguồn…" value={query} onChange={e=>{Q(e.target.value);reset()}}/>
 <label>Lọc <select value={filter} onChange={e=>{J(e.target.value as Filter);reset()}}>{Object.entries(filters).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
 <label>Sắp xếp <select value={sort} onChange={e=>T(e.target.value)}><option value="id">Mã đơn</option><option value="gross">Gross cao trước</option><option value="paid">Đã thu cao trước</option></select></label></div>
 <p className="trashNote">Cho phép dọn đơn test đã check-in, check-out, có đánh dấu lưu trú nội bộ và chi phí Host chưa chi trả. Bảo vệ đơn liên kết OTA, đã phát sinh phiếu Host, tiền đã chốt quỹ hoặc giao chi nhánh. Không tự nhận diện đơn test theo số tiền.</p>
 {notice&&<p className="trashSuccess" role="status">{notice}</p>}
 <div className="trashBar"><span>{visible.length} đơn · {eligible.length} có thể chọn · {visible.length-eligible.length} được bảo vệ · {picked.length}/100 đã chọn</span><button disabled={disabled||!eligible.length||!canBulk} title="Nhập từ khóa hoặc chọn bộ lọc trước khi chọn hàng loạt" onClick={()=>{S(eligible.slice(0,100).map(r=>r.id));A(false);F(false);H(false)}}>Chọn tối đa 100 kết quả đang lọc</button><button disabled={disabled||!selected.length} onClick={reset}>Bỏ chọn</button></div>
 <div className="trashTable"><table><thead><tr><th>Chọn</th><th>Đơn / khách</th><th>Căn / lịch</th><th>Trạng thái / lưu trú</th><th>Gross / đã thu</th><th>Phiếu liên quan</th><th>Kiểm tra</th></tr></thead><tbody>{visible.map(row)}</tbody></table>{!visible.length&&<p>Không có đơn phù hợp.</p>}</div>
 {picked.length>0&&<div className="trashConfirm"><strong>{picked.length} đơn · Tổng Gross {money(picked.reduce((n,r)=>n+r.gross,0))} · Đã thu {money(picked.reduce((n,r)=>n+r.paid,0))}</strong>
 <details><summary>Kiểm tra danh sách đã chọn ({picked.length})</summary><ul className="trashPicked">{picked.map(r=><li key={r.id}>{r.id} · {r.name} · {r.rooms} · {r.status}</li>)}</ul></details>
 {mode==="active"&&<label>Lý do <input maxLength={300} value={reason} onChange={e=>R(e.target.value)} placeholder="Ví dụ: đơn ảo tạo để kiểm thử"/></label>}
 <label><input type="checkbox" checked={ack} onChange={e=>A(e.target.checked)}/>{mode==="active"?"Tôi xác nhận toàn bộ đơn đã chọn là dữ liệu thử nghiệm, không phải khách thật.":"Tôi xác nhận khôi phục toàn bộ đơn đã chọn, lịch sử lưu trú và dữ liệu tiền gắn với chúng."}</label>
 {needsStay&&<label><input type="checkbox" checked={stay} onChange={e=>H(e.target.checked)}/>Tôi xác nhận các lần check-in/out và đánh dấu lưu trú đã chọn chỉ là TEST, chưa khai báo thật ra bên ngoài.</label>}
 {needsFinance&&<label><input type="checkbox" checked={finance} onChange={e=>F(e.target.checked)}/>Tôi xác nhận các khoản tiền, chi phí Host chưa trả và phiếu thu/chi đi kèm đều là dữ liệu test. Loại khỏi báo cáo tới khi khôi phục.</label>}
 <button className={mode==="active"?"trashDanger":"go"} disabled={disabled||!ready} onClick={()=>void apply()}>{mode==="active"?"Đưa vào thùng rác":"Khôi phục"} {picked.length} đơn</button></div>}
 </section>
}
