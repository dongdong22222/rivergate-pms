"use client";
import {useEffect,useRef,useState} from "react";
import {remoteApi,type Job,type History,labels,stateLabels,errorText} from "./client";
import {MULTI_EXTENSION} from "../multi/extension";
import {validateRequest} from "./model";
import "./remote.css";
const REFINED="lmcllpbmnlgkhlanggpjcdkibiklcikm";
const runtime=()=> (globalThis as any).chrome?.runtime;
function ext(actor:string,branch:string,cmd:string,extra:object):Promise<any>{
 return new Promise((resolve,reject)=>{
  const rt=runtime();if(!rt?.sendMessage||location.origin!=="https://rivergate-pms.vercel.app")return reject(Error("offline"));
  const timer=setTimeout(()=>reject(Error("timeout")),cmd==="commit"||cmd==="commitRates"?275000:85000);
  try{rt.sendMessage(branch==="refined"?REFINED:MULTI_EXTENSION,{v:branch==="refined"?32:41,actor,cmd,...extra},(r:any)=>{
   clearTimeout(timer);if(rt.lastError||!r)reject(Error("offline"));else resolve(r);
  })}catch{clearTimeout(timer);reject(Error("offline"))}
 });
}
export default function RemotePanel({actor,show}:{actor:string;show:boolean}){
 const [enable,E]=useState(false),[ready,R]=useState(false),[history,H]=useState<History|null>(null),[msg,M]=useState(""),[working,W]=useState(false),[loaded,L]=useState(false);
 const worker=useRef(""),running=useRef(false),tokens=useRef(new Map<string,{token:string;until:number;branch:string}>());
 const key="rem53-vps:"+actor;
 useEffect(()=>{worker.current=crypto.randomUUID();try{E(sessionStorage.getItem(key)==="yes");R(!!runtime()?.sendMessage)}catch{}L(true);return()=>{tokens.current.clear()}},[key]);
 useEffect(()=>{
  if(!loaded||!enable||!ready)return;
  const id=worker.current;let active=true;
  async function run(){
   if(!active||running.current)return;
   running.current=true;
   try{
    // Claims are bound to this tab. A local browser without permission cannot silently send.
    const j=await remoteApi<Job|null>(actor,{op:"claim",worker:id});
    if(!j)return;
    if(!active){await remoteApi(actor,{op:"finish",id:j.id,worker:id,result:{note:"offline"}});return}
    W(true);M("VPS đang "+(j.kind==="commit"?"gửi giá":"đối chiếu")+" · "+labels[j.branch]);
    let reply:any;
    try{
     const p=validateRequest(j.payload,j.kind==="read"?"read":"prepare");
     if(!p)reply={note:"invalid"};
     else if(j.kind==="commit"){
      const t=tokens.current.get(j.id);tokens.current.delete(j.id);
      if(!t||t.branch!==j.branch||t.until<Date.now())reply={note:"expired"};
      else reply=await ext(actor,j.branch,j.branch==="refined"?"commitRates":"commit",{branch:j.branch,token:t.token});
     }else if(j.kind==="prepare"){
      reply=await ext(actor,j.branch,j.branch==="refined"?"prepareRates":"prepare",p);
      if(!reply.note&&typeof reply.token==="string"){
       tokens.current.clear();tokens.current.set(j.id,{token:reply.token,until:Date.now()+100000,branch:j.branch});
      }
     }else reply=await ext(actor,j.branch,"read",p);
    }catch(e){reply={note:e instanceof Error?e.message:"offline"}}
    // Do not send the private extension token to the server or phone.
    const {token:_,...result}=reply||{};
    const done=await remoteApi<Job>(actor,{op:"finish",id:j.id,worker:id,result});
    if(done.status!=="prepared")tokens.current.delete(j.id);
    M(labels[j.branch]+" · "+stateLabels[done.status]);
   }catch(e){M(e instanceof Error?e.message:"VPS chưa kết nối")}
   finally{running.current=false;W(false)}
  }
  void run();const timer=setInterval(()=>void run(),15000);
  return()=>{active=false;clearInterval(timer);void remoteApi(actor,{op:"stop",worker:id}).catch(()=>{})};
 },[actor,enable,ready,loaded]);
 async function refresh(){try{H(await remoteApi<History>(actor,{op:"history"}))}catch(e){M(e instanceof Error?e.message:"Chưa đọc được lịch sử.")}}
 useEffect(()=>{if(!show)return;void refresh();const id=setInterval(()=>{if(document.visibilityState==="visible")void refresh()},25000);return()=>clearInterval(id)},[actor,show]);
 async function change(on:boolean){
  if(working)return;
  if(on&&!confirm("Chỉ bật trên Chrome VPS đang đăng nhập Noburi. Cùng tài khoản Admin có thể gửi lệnh giá đã xác nhận từ điện thoại. Không thay đổi tồn hay mở bán. Bật?"))return;
  try{sessionStorage.setItem(key,on?"yes":"no")}catch{}
  E(on);if(!on)tokens.current.clear();M(on?"Đang bật nhận lệnh…":"Đã tắt nhận lệnh trên tab này.");
 }
 async function action(j:Job,op:"cancel"|"ack"){
  if(op==="ack"&&!confirm("Bạn đã kiểm tra trực tiếp giá trên Noburi và xác định kết quả lệnh? Xác nhận chỉ mở khóa lệnh mới, không gửi lại giá."))return;
  try{await remoteApi(actor,{op,id:j.id,confirm:op==="ack"});await refresh()}catch(e){M(e instanceof Error?e.message:"Chưa hoàn thành.")}
 }
 if(!show)return null;
 return <section className="remote53"><div className="remote53head"><div><h3>Gửi giá từ xa · VPS</h3><p>{history?.online?"Có tín hiệu VPS (chưa xác minh Noburi)":"Chưa có tín hiệu VPS"} · Không gọi AI</p></div><button onClick={()=>void refresh()}>Làm mới</button></div>
 {ready&&<label className="remote53toggle"><input type="checkbox" checked={enable} disabled={working||!loaded} onChange={e=>void change(e.target.checked)}/> Bật nhận lệnh trên tab Chrome VPS này</label>}
 <p>Trên điện thoại, chọn gửi qua VPS trong bảng giá. Dùng cùng tài khoản Admin. Trên VPS giữ REM và Noburi đăng nhập; chỉ bật một tab nhận lệnh.</p>
 <p role="status">{msg}</p>
 <details><summary>Lịch sử lệnh từ xa ({history?.jobs.length??0})</summary>
 {!history?.jobs.length?<p>Chưa có lệnh.</p>:history.jobs.map(j=><div className="remote53job" key={j.id}><div><b>{labels[j.branch]} · {j.kind==="read"?"Đọc lịch":j.kind==="prepare"?"Đối chiếu":"Gửi giá"} </b><small>{new Date(j.updated_at).toLocaleString("vi-VN")} · {stateLabels[j.status]??j.status}{typeof j.count==="number"?" · "+j.count+" ô":""}</small>{j.note&&<small>{errorText[j.note]||j.note}</small>}</div>{["queued","prepared"].includes(j.status)&&<button onClick={()=>void action(j,"cancel")}>Hủy</button>}{j.status==="uncertain"&&<button onClick={()=>void action(j,"ack")}>Đã kiểm tra Noburi</button>}</div>)}</details>
 </section>
}
