"use client";
import {useState} from "react";
import {channelKey,validChannels,defaults,type SalesChannel} from "./salesChannels";
export default function ChannelSettings({initial,close,save,busy}:{initial:SalesChannel[];close:()=>void;save:(v:SalesChannel[])=>Promise<boolean>;busy:boolean}){
 const [rows,set]=useState(initial),[name,N]=useState(""),[color,C]=useState("#b5ded8"),[err,E]=useState("");
 function add(){
  const n=name.trim();if(!n||rows.some(c=>channelKey(c.name)===channelKey(n))){E("Nhập tên kênh mới, không trùng.");return}
  const next=[...rows,{name:n,color}];if(!validChannels(next)){E("Tên hoặc màu không hợp lệ.");return}
  set(next);N("");E("");
 }
 return <div className="shade"><div className="channelSettings" role="dialog" aria-label="Kênh bán và màu lịch">
  <header><strong>Kênh bán & màu lịch</strong><button type="button" onClick={close}>Đóng</button></header>
  <p>Chọn màu kênh, thêm kênh theo ý bạn. Áp dụng lịch và Chờ xếp trên mọi thiết bị.</p>
  <div className="channelSettingsRows">{rows.map((c,i)=><div key={channelKey(c.name)}>
   <span style={{background:c.color}} className="colorSample"/><strong>{c.name}</strong><input aria-label={"Màu "+c.name} type="color" value={c.color} onChange={e=>set(rows.map((r,k)=>k===i?{...r,color:e.target.value}:r))}/>
  </div>)}</div>
  <div className="channelAdd"><input aria-label="Tên kênh mới" value={name} onChange={e=>N(e.target.value)} placeholder="Tên kênh mới" maxLength={60}/><input aria-label="Màu kênh mới" type="color" value={color} onChange={e=>C(e.target.value)}/><button type="button" onClick={add}>+ Thêm kênh</button></div>
  {err&&<p role="alert">{err}</p>}
  <footer><button type="button" onClick={()=>set(rows.map(c=>defaults.find(d=>channelKey(d.name)===channelKey(c.name))||c))}>Màu mặc định</button><button type="button" className="primary" disabled={busy} onClick={async()=>{if(!validChannels(rows)){E("Kiểm tra danh mục kênh.");return}if(await save(rows))close();else E("Chưa lưu được. Kiểm tra thông báo REM.")}}>Lưu cấu hình</button></footer>
 </div></div>
}
