"use client";
import {useState,useMemo} from "react";
import {add} from "../../schedule";
import {BRANCH_NAMES,type Branch} from "../branches";
const channels=["Booking","Expedia"] as const;
type Channel=typeof channels[number];
const rooms={rem:["Studio","Studio sofa","2PN","3PN"],refined:["Studio","Studio sofa","2PN","3PN"]};
const vnd=(n:number)=>n.toLocaleString("vi-VN")+" ₫";
const factorDefault={rem:{Booking:"",Expedia:""},refined:{Booking:"0.478",Expedia:"0.6"}};
const key=(b:Branch,c:Channel,r:string,d:string)=>[b,c,r,d].join("|");
const good=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=100000000;
const day=(d:string)=>/^20\d\d-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d));
const extranet=(n:number,f:string)=>Number(f)>0&&Number(f)<=1&&good(n)?Math.round(n/Number(f)):0;
export default function Rates({today,initialBranch}:{today:string;initialBranch:Branch}){
 const [branch,setBranch]=useState(initialBranch),[from,setFrom]=useState(today),[count,setCount]=useState(14);
 const [factor,setFactor]=useState(factorDefault),[draft,setDraft]=useState<Record<string,string>>({});
 const [batchRoom,setBatchRoom]=useState("all"),[batchChannel,setBatchChannel]=useState("all"),[batchStart,setBatchStart]=useState(today),[batchEnd,setBatchEnd]=useState(add(today,6)),[batchPrice,setBatchPrice]=useState("1000000");
 const [review,setReview]=useState(false),[err,error]=useState("");
 const days=useMemo(()=>Array.from({length:count},(_,i)=>add(from,i)),[from,count]);
 const list=useMemo(()=>Object.entries(draft).flatMap(([k,v])=>{
   if(!v)return [];const [b,c,r,d]=k.split("|") as [Branch,Channel,string,string];
   if(b!==branch)return [];
   return [{k,c,r,d,price:Number(v),push:extranet(Number(v),factor[b][c])}];
 }).sort((a,b)=>a.d.localeCompare(b.d)||a.c.localeCompare(b.c)||a.r.localeCompare(b.r)),[draft,branch,factor]);
 const ready=list.length>0&&list.every(x=>good(x.price)&&good(x.push));
 const set=(k:string,v:string)=>{setDraft(old=>({...old,[k]:v}));setReview(false)};
 const changeBranch=(b:Branch)=>{setBranch(b);setBatchRoom("all");setReview(false);error("")};
 function batch(){
   const amount=Number(batchPrice),nb=(Date.parse(batchEnd)-Date.parse(batchStart))/86400000;
   if(!good(amount)||!day(batchStart)||!day(batchEnd)||batchStart<today||nb<0||nb>90){error("Kiểm tra giá và khoảng ngày (từ hôm nay, tối đa 91 ngày).");return}
   setDraft(old=>{const next={...old};for(let i=0;i<=nb;i++)for(const r of rooms[branch])for(const c of channels)
        if((batchRoom==="all"||r===batchRoom)&&(batchChannel==="all"||c===batchChannel))next[key(branch,c,r,add(batchStart,i))]=String(amount);return next;});
   setFrom(batchStart);setReview(false);error("");
 }
 return <section className="rates24">
   <div className="rate24heading"><div><h1>Quản lý giá OTA</h1><p>{BRANCH_NAMES[branch]} · Giá khách nhìn thấy → Giá Extranet</p></div><span className="rate24badge">BẢN NHÁP · Chưa kết nối ghi giá</span></div>
   <div className="branchTabs">{(["rem","refined"] as const).map(b=><button key={b} aria-pressed={branch===b} onClick={()=>changeBranch(b)}>{BRANCH_NAMES[b]}</button>)}</div>
   <div className="rate24controls">
    {channels.map(c=><label key={c}>{c==="Booking"?"Booking.com":c} · Hệ số quy đổi<input aria-label={"Hệ số "+c} type="number" min=".001" max="1" step=".001" value={factor[branch][c]} onChange={e=>{setFactor(x=>({...x,[branch]:{...x[branch],[c]:e.target.value}}));setReview(false)}}/></label>)}
    <label>Ngày bắt đầu<input type="date" min={today} value={from} onChange={e=>{if(day(e.target.value)&&e.target.value>=today)setFrom(e.target.value)}}/></label>
    <label>Khoảng xem<select value={count} onChange={e=>setCount(+e.target.value)}>{[7,14,31].map(n=><option key={n} value={n}>{n} ngày</option>)}</select></label>
    <button onClick={()=>setFrom(add(from,count))}>Ngày tiếp →</button><button onClick={()=>setFrom(add(from,-count)<today?today:add(from,-count))}>← Trước</button><button onClick={()=>setFrom(today)}>Hôm nay</button>
   </div>
   <div className="rate24metrics"><div><small>Booking.com · khách thấy 1 triệu</small><strong>{extranet(1000000,factor[branch].Booking)?vnd(extranet(1000000,factor[branch].Booking)):"Hệ số sai"}</strong></div><div><small>Expedia · khách thấy 1 triệu</small><strong>{extranet(1000000,factor[branch].Expedia)?vnd(extranet(1000000,factor[branch].Expedia)):"Hệ số sai"}</strong></div><div><small>Ô giá đang soạn</small><strong>{list.length}</strong></div></div>
   <div className="rate24batch"><h2>Chỉnh giá hàng loạt</h2><div className="rate24controls">
    <label>Hạng căn<select value={batchRoom} onChange={e=>setBatchRoom(e.target.value)}><option value="all">Tất cả hạng</option>{rooms[branch].map(r=><option key={r}>{r}</option>)}</select></label>
    <label>Kênh<select value={batchChannel} onChange={e=>setBatchChannel(e.target.value)}><option value="all">Booking + Expedia</option>{channels.map(c=><option key={c}>{c}</option>)}</select></label>
    <label>Từ ngày<input type="date" min={today} value={batchStart} onChange={e=>setBatchStart(e.target.value)}/></label>
    <label>Đến ngày<input type="date" min={batchStart} value={batchEnd} onChange={e=>setBatchEnd(e.target.value)}/></label>
    <label>Giá khách thấy (VNĐ)<input type="number" min="1" value={batchPrice} onChange={e=>setBatchPrice(e.target.value)}/></label>
    <button className="primary" onClick={batch}>Áp dụng vào bản nháp</button>
   </div>{err&&<div role="alert" className="branchWarning">{err}</div>}</div>
   <p>{branch==="refined"&&"2PN và 3PN vẫn bán OTA; không có căn nội bộ, xếp bằng Host. "}Bản nháp chỉ giữ trên màn hình này. Nhập giá theo từng ngày. Dòng xanh bên dưới ô là mức giá Extranet quy đổi, không phải doanh thu NET.</p>
   <div className="rate24scroll"><table className="rate24table"><thead><tr><th>Hạng căn / Kênh</th>{days.map(d=><th key={d} className={[0,6].includes(new Date(d+"T00:00:00Z").getUTCDay())?"wk":""}>{new Date(d+"T00:00:00Z").toLocaleDateString("vi-VN",{weekday:"short",day:"2-digit",month:"2-digit",timeZone:"UTC"})}</th>)}</tr></thead><tbody>{rooms[branch].flatMap(r=>channels.map(c=><tr key={r+c}><td><b>{r}</b>{branch==="refined"&&["2PN","3PN"].includes(r)&&<small> · Nguồn Host</small>}<br/><small>{c==="Booking"?"Booking.com":c}</small></td>{days.map(d=>{const k=key(branch,c,r,d),val=draft[k]||"",p=extranet(Number(val),factor[branch][c]);return <td key={d}><input type="number" min="1" aria-label={r+" "+c+" "+d} value={val} placeholder="—" onChange={e=>set(k,e.target.value)}/><small>{p?vnd(p):"—"}</small></td>})}</tr>))}</tbody></table></div>
   <div className="rate24foot"><span>{branch==="refined"?"Noburi: nhận đơn đã kết nối.":"REM: chờ API OTA riêng của chi nhánh."} API ghi giá chưa xác minh.</span><div><button disabled={!list.length} onClick={()=>{if(confirm("Xóa toàn bộ bản nháp của chi nhánh này?")){setDraft(x=>Object.fromEntries(Object.entries(x).filter(([k])=>!k.startsWith(branch+"|"))));setReview(false)}}}>Xóa bản nháp</button> <button className="primary" disabled={!ready} onClick={()=>setReview(true)}>Xem trước giá sẽ gửi ({list.length})</button></div></div>
   {review&&<div className="rate24report"><h2>Xem trước · {BRANCH_NAMES[branch]}</h2><p>Chưa gửi API. Kiểm tra mã rate plan, tiền tệ, ngày, giá và quyền ghi trước khi bật chức năng đẩy giá thật.</p><div className="summary"><table><thead><tr><th>Ngày</th><th>Hạng</th><th>Kênh</th><th>Khách thấy</th><th>Extranet</th></tr></thead><tbody>{list.map(x=><tr key={x.k}><td>{x.d}</td><td>{x.r}</td><td>{x.c}</td><td>{vnd(x.price)}</td><td>{vnd(x.push)}</td></tr>)}</tbody></table></div><button disabled>Đẩy giá OTA (chưa kết nối)</button></div>}
   <div className="rate24report"><h2>AI phân tích thị trường</h2><p>Đề xuất giá khách nhìn thấy theo công suất từng chi nhánh, giá đối thủ cùng ngày và loại căn. Chỉ phân tích theo yêu cầu; không tự đổi giá. Chưa có dữ liệu thị trường xác minh hoặc tích hợp AI.</p><button disabled>Phân tích thị trường (chờ nguồn dữ liệu)</button></div>
 </section>
}
