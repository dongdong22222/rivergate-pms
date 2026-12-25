"use client";
import {useState} from "react";
import type {State} from "./model";
import {summary,type TrashRow} from "./trashModel";
import {BRANCH_NAMES,type Branch} from "./branches";
import "./testTrash.css";
const money=(n:number)=>n.toLocaleString("vi-VN")+" đ";
export default function TestTrash({state,disabled,send}:{state:State;disabled:boolean;send:(p:Record<string,unknown>)=>Promise<boolean>}){
 const [branch,B]=useState<Branch>("rem"),[mode,M]=useState<"active"|"trash">("active"),[query,Q]=useState(""),[selected,S]=useState<string[]>([]),[reason,R]=useState(""),[ack,A]=useState(false),[finance,F]=useState(false);
 const rows=(mode==="trash"?state.testTrash||[]:state.board.orders.map(o=>summary(state.board,o))).filter(r=>r.branch===branch);
 const visible=rows.filter(r=>[r.id,r.name,r.rooms,r.source,r.dates,r.status].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
 const picked=rows.filter(r=>selected.includes(r.id)&&!r.reason),needsFinance=mode==="active"&&picked.some(r=>r.finance);
 const eligible=visible.filter(r=>!r.reason);
 function reset(){S([]);A(false);F(false)}
 function select(id:string,checked:boolean){A(false);F(false);S(old=>checked?[...new Set([...old,id])].slice(0,100):old.filter(x=>x!==id))}
 async function apply(){
  if(!picked.length||!ack||(mode==="active"&&(reason.trim().length<5||(needsFinance&&!finance))))return;
  if(!confirm((mode==="active"?"Đưa ":"Khôi phục ")+picked.length+" đơn "+BRANCH_NAMES[branch]+"? "+(mode==="active"?"Chỉ dữ liệu TEST trong REM; không hủy OTA.":"Kiểm tra trùng lịch trước khi lưu.")))return;
  if(await send({op:mode==="active"?"testTrash":"testRestore",branch,ids:picked.map(r=>r.id),reason,confirm:true,confirmFinance:finance})){reset();R("")}
 }
 function row(r:TrashRow){return <tr key={r.id}>
  <td><input type="checkbox" aria-label={"Chọn "+r.id} disabled={disabled||!!r.reason||(!selected.includes(r.id)&&selected.length>=100)} checked={selected.includes(r.id)} onChange={e=>select(r.id,e.target.checked)}/></td>
  <td><b>{r.name}</b><small>{r.id} · {r.source}</small></td><td>{r.rooms}<small>{r.dates}</small></td>
  <td>{r.status}</td><td>{money(r.gross)}<small>Đã thu: {money(r.paid)}</small></td>
  <td>{r.receiptCount} thu · {r.paymentCount} chi{r.finance&&<small> Có dữ liệu tiền</small>}</td>
  <td>{r.reason?<span className="trashBlock">{r.reason}</span>:r.mark?<><b>{r.mark.by}</b><small>{new Date(r.mark.at).toLocaleString("vi-VN")} · {r.mark.reason}</small></>:<span>Chọn nếu là đơn test</span>}</td></tr>}
 return <section className="trash66">
 <header><h2>Quản lý đơn test</h2><p>Chỉ chọn đơn ảo do bạn tạo để thử nghiệm. Không gửi lệnh xóa hoặc hủy sang Noburi / OTA.</p></header>
 <div className="trashBar"><label>Chi nhánh <select value={branch} onChange={e=>{B(e.target.value as Branch);reset()}} disabled={disabled}><option value="rem">REM Rivergate</option><option value="refined">Refined Saigon</option></select></label>
 <button aria-pressed={mode==="active"} onClick={()=>{M("active");reset()}}>Đơn trong PMS</button><button aria-pressed={mode==="trash"} onClick={()=>{M("trash");reset()}}>Thùng rác ({(state.testTrash||[]).filter(r=>r.branch===branch).length})</button>
 <input aria-label="Tìm đơn" placeholder="Tìm tên, mã đơn, căn, nguồn…" value={query} onChange={e=>{Q(e.target.value);reset()}}/></div>
 <p className="trashNote">Đơn liên kết OTA, có giao dịch Host, có lịch sử đăng ký lưu trú hoặc thu/chi ngày đã chốt được bảo vệ. Không tự nhận diện đơn test theo số tiền.</p>
 <div className="trashBar"><span>{visible.length} đơn · {eligible.length} có thể chọn · {picked.length}/100 đã chọn</span><button disabled={disabled||!eligible.length||!query.trim()} title="Nhập từ khóa trước khi chọn hàng loạt" onClick={()=>{S(eligible.slice(0,100).map(r=>r.id));A(false);F(false)}}>Chọn tối đa 100 kết quả tìm kiếm</button><button disabled={disabled||!selected.length} onClick={reset}>Bỏ chọn</button></div>
 <div className="trashTable"><table><thead><tr><th>Chọn</th><th>Đơn / khách</th><th>Căn / lịch</th><th>Trạng thái</th><th>Gross / đã thu</th><th>Phiếu liên quan</th><th>Kiểm tra</th></tr></thead><tbody>{visible.map(row)}</tbody></table>{!visible.length&&<p>Không có đơn phù hợp.</p>}</div>
 {picked.length>0&&<div className="trashConfirm"><strong>{picked.length} đơn · Tổng Gross {money(picked.reduce((n,r)=>n+r.gross,0))}</strong>
 {mode==="active"&&<label>Lý do <input maxLength={300} value={reason} onChange={e=>R(e.target.value)} placeholder="Ví dụ: đơn ảo tạo để kiểm thử"/></label>}
 <label><input type="checkbox" checked={ack} onChange={e=>A(e.target.checked)}/>{mode==="active"?"Tôi xác nhận toàn bộ đơn đã chọn là dữ liệu thử nghiệm, không phải khách thật.":"Tôi xác nhận khôi phục toàn bộ đơn đã chọn và dữ liệu tiền gắn với chúng."}</label>
 {needsFinance&&<label><input type="checkbox" checked={finance} onChange={e=>F(e.target.checked)}/>Tôi xác nhận các khoản tiền và phiếu thu/chi đi kèm đều là dữ liệu test. Loại khỏi báo cáo tới khi khôi phục.</label>}
 <button className={mode==="active"?"trashDanger":"go"} disabled={disabled||!ack||(mode==="active"&&(reason.trim().length<5||(needsFinance&&!finance)))} onClick={()=>void apply()}>{mode==="active"?"Đưa vào thùng rác":"Khôi phục"} {picked.length} đơn</button></div>}
 </section>
}
