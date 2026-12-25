"use client";
import {useState} from "react";
import {uid,type Stay,type Unit} from "../schedule";
import {normCode} from "./branches";
import {type RentalDraft} from "./hostRental";
export default function HostRentalFields({stay,rooms,hosts,attach}:{stay:Stay;rooms:Unit[];hosts:{id:string;name:string}[];attach:(room:string,cost:number,draft?:RentalDraft)=>void}){
 const [open,O]=useState(false),[host,H]=useState(""),[name,N]=useState(""),[code,C]=useState(""),[cost,P]=useState(""),[err,E]=useState("");
 const existing=rooms.filter(r=>r.kind==="external"&&r.hostId===host&&r.type===stay.type&&r.active&&!r.maintenance);
 function pick(){
  const c=code.trim().toUpperCase(),n=Number(cost);
  if(!host||host==="new"&&!name.trim()||!c||!Number.isSafeInteger(n)||n<=0){E("Chọn Host, nhập mã căn và tổng tiền thuê hợp lệ.");return}
  const matches=rooms.filter(r=>normCode(r.code)===normCode(c));
  if(matches.length){
   const r=matches[0];
   if(matches.length!==1||r.kind!=="external"||r.hostId!==host||r.type!==stay.type||!r.active||r.maintenance){E("Mã căn đã có hoặc không thuộc Host/hạng này.");return}
   attach(r.id,n);O(false);E("");return;
  }
  if(!/^[AB]\d{1,3}\.\d{1,3}$/.test(c)){E("Mã căn Rivergate ví dụ B18.05.");return}
  const draft:RentalDraft={id:uid(),hostId:host==="new"?uid():host,hostName:host==="new"?name.trim():hosts.find(h=>h.id===host)?.name||"",newHost:host==="new",code:c,type:stay.type};
  attach(draft.id,n,draft);O(false);E("");
 }
 return <div className="calRental"><button type="button" onClick={()=>O(!open)}>{open?"Đóng thuê Host":"＋ Thuê căn Host cho đơn này"}</button>
 {open&&<div className="fields">
  <label>Tên Host<select aria-label="Tên Host" value={host} onChange={e=>{H(e.target.value);C("")}}><option value="">-- Chọn Host --</option>{hosts.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}<option value="new">＋ Host mới</option></select></label>
  {host==="new"&&<label>Tên Host mới<input value={name} maxLength={100} onChange={e=>N(e.target.value)}/></label>}
  <label>Mã căn thuê<input list={"hostrooms-"+stay.id} value={code} onChange={e=>C(e.target.value)} placeholder="B18.05" maxLength={8}/><datalist id={"hostrooms-"+stay.id}>{existing.map(r=><option key={r.id} value={r.code}/>)}</datalist></label>
  <label>Tổng tiền thuê chặng (đ)<input type="number" value={cost} min={1} onChange={e=>P(e.target.value)} placeholder="1.200.000"/></label>
  <button type="button" onClick={pick}>Chọn căn thuê</button>{err&&<p role="alert">{err}</p>}
  <small>Giữ nguyên kênh bán. Căn mới và tiền thuê được lưu khi bấm Lưu đơn.</small>
 </div>}</div>
}
