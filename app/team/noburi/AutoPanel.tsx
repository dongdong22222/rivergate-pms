"use client";
import {useEffect,useState,useRef} from "react";
import {bridge,reason,type Status} from "./chrome";
const clock=(n:number|string)=>n?new Date(n).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"}):"—";
export default function AutoPanel({actor,review}:{actor:string;review:()=>void}){
 const [v,set]=useState<Status>(),[err,error]=useState(""),[mins,select]=useState(5),[busy,wait]=useState(false);
 const lock=useRef(false),initial=useRef(true);
 async function run(cmd="status"){
  if(lock.current)return;
  lock.current=true;if(cmd!=="status")wait(true);
  try{
    if(cmd==="start"&&!confirm("Bật nhận đơn Booking và Expedia mới vào Chờ xếp? Không tạo phiếu thu. Khi mở lại Chrome sẽ quét bù từ mốc đã lưu."))return;
    if(cmd==="pause"&&!confirm("Tạm dừng? Giữ mốc và đơn đã nhập để có thể tiếp tục sau."))return;
    const x=await bridge(actor,cmd,{period:mins,at:new Date().toISOString()});
    if(!x.state)throw Error(reason[x.note||""]||"Chưa nhận được trạng thái.");
    set(x.state);error(reason[x.note||x.state.err]||"");
    if(initial.current){select(x.state.period);initial.current=false;}
  }catch(e){error(e instanceof Error?e.message:"Chưa kết nối Chrome.");set(undefined)}
  finally{lock.current=false;wait(false)}
 }
 useEffect(()=>{void run();const id=setInterval(()=>void run(),5000);return()=>clearInterval(id)},[actor]);
 const on=v?.enabled,ready=v?.approved&&(!!v.since||Date.now()-v.proof<3600000);
 return <section className="riBot" aria-label="Tự động nhận đơn">
  <div className="riTop"><div><small>REM · CHROME</small><h2>Tự động nhận đơn <span data-on={!!on}>{v?.busy?"Đang đọc…":on?"Đang bật":v?.approved?"Đã kết nối · Tạm dừng":"Chưa bật"}</span></h2></div>
  <div className="riActions"><button disabled={busy} onClick={()=>void run()}>Làm mới</button>
  {ready&&<><select aria-label="Chu kỳ nhận đơn" value={mins} onChange={e=>select(+e.target.value)}>{[5,10,15,30,60].map(m=><option key={m} value={m}>{m} phút</option>)}</select>
  {on?<><button disabled={busy||mins===v.period} onClick={()=>void run("period")}>Lưu chu kỳ</button><button disabled={busy} onClick={()=>void run("pause")}>Tạm dừng</button></>:<button className="riPrimary" disabled={busy} onClick={()=>void run("start")}>Bật tự động</button>}</>}</div></div>
  <p>{on?"Chrome và REM phải đang mở, đăng nhập Admin. Mở lại Chrome sẽ quét bù từ mốc "+clock(v.since)+".":"Đăng nhập Noburi, mở tiện ích REM Chrome, bấm Kiểm tra Noburi → Cho phép kết nối. Sau đó bật tại đây."}</p>
  {err&&<div className="riCaution" role="alert">{err}</div>}
  {v?.busy&&<div className="riCaution">Đang đọc trang {v.cur} / {v.pagesNow||"…"}</div>}
  {v&&v.proof>0&&<div className="riFigures">
    <div>Lần lưu thành công<strong>{clock(v.last)}</strong></div><div>Đã nhập<strong>{v.total}</strong></div>
    <div>Đúng bộ lọc<strong>{v.matched}</strong></div><div>Đã loại Deluxe<strong>{v.deluxe}</strong></div>
  </div>}
  {v&&v.review+v.changes>0&&<div className="riCaution">Có {v.review+v.changes} đơn cần đối chiếu; không tự chỉnh hoặc hủy đơn đã có. <button onClick={review}>Đọc lại để đối chiếu</button></div>}
 </section>
}
