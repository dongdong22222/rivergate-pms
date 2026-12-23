"use client";
import {useEffect,useState} from "react";
import {db} from "../../../Access";
import {MULTI_EXTENSION} from "./extension";
import {notify,testNotify,type NotifyEvent} from "../notify";
import {aiBatches} from "./aiBatch";
import {dateRange,type Snapshot,type PropertyKey,type AiReply} from "./model";
type AutoBranch={pmsAt?:number;events?:NotifyEvent[];at:number;message:string;slot:string;aiAt:number;coverage:number;count:number;sent:number;proposals:{room:string;date:string;price:number}[]};
type AutoStatus={sellout?:boolean;on:boolean;write:boolean;writeHikari?:boolean;branches:Record<string,AutoBranch>};
type Reply={feed?:{branch:string;kind:string;at:number;today:string}[];note?:string;auto?:AutoStatus;autoClaim?:{token:string;snapshot:Snapshot}};
function ask(actor:string,cmd:string,extra:object={}):Promise<Reply>{
 return new Promise((resolve,reject)=>{
  if(location.origin!=="https://rivergate-pms.vercel.app")return reject(Error("Mở REM chính thức."));
  const runtime=(globalThis as unknown as {chrome?:{runtime?:{sendMessage:(id:string,m:unknown,cb:(r:Reply)=>void)=>void;lastError?:unknown}}}).chrome?.runtime;
  if(!runtime?.sendMessage)return reject(Error("Chưa có tiện ích."));
  const timer=setTimeout(()=>reject(Error("Tiện ích chưa phản hồi.")),35000);
  try{runtime.sendMessage(MULTI_EXTENSION,{v:41,actor,cmd,...extra},r=>{clearTimeout(timer);if(runtime.lastError||!r||r.note)reject(Error(r?.note||"Chưa kết nối V4.5B."));else resolve(r)})}catch(e){clearTimeout(timer);reject(e)}
 });
}
export default function AutoRevenue({actor,show}:{actor:string;show:boolean}){
 const [status,S]=useState<AutoStatus|null>(null);
 const [notifyStatus,N]=useState("");
 const [syncStatus,SS]=useState("Chờ đồng bộ lịch V5.2.");
 useEffect(()=>{
  let active=true,running=false;
  async function cycle(){
   if(!active||running)return;running=true;
   try{
    const r=await ask(actor,"auto_status");if(!active)return;S(r.auto??null);
    if(r.auto){
     const a=r.auto;
     void Promise.all((["benthanh","hikari"] as const).map(k=>{
      const b=a.branches[k];
      return notify(k,a.on,!!b?.pmsAt&&Date.now()-b.pmsAt<10*60000,b?.events||[]);
     }));
    }
    if(!r.auto?.on)return;
    const session=(await db().auth.getSession()).data.session;
    if(!session?.access_token||session.user.id!==actor||!active)return;
    for(const branch of ["benthanh","hikari"] as PropertyKey[]){
     if(!active)break;
     let claim:Reply["autoClaim"];
     try{claim=(await ask(actor,"auto_claim",{branch})).autoClaim}catch{continue}
     if(!claim)continue;
     const s=claim.snapshot,dates=dateRange(s.from,s.to)||[],suggestions:AiReply["suggestions"]=[];
     try{
      if(!dates.length||(branch==="hikari"&&s.cells.length>90))throw Error("Phạm vi không hợp lệ.");
      for(const batch of aiBatches(branch,dates,s.cells)){
       if(!active)throw Error("Đã đóng phiên.");
       const response=await fetch("/api/multi-rate-ai",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({branch,...batch,web:true,hostQuotes:[]}),signal:AbortSignal.timeout(65000)});
       const data=await response.json();if(!response.ok||!Array.isArray(data.suggestions))throw Error("AI chưa hoàn thành.");
       suggestions.push(...data.suggestions);
      }
      if(!active)break;
      const done=await ask(actor,"auto_finish",{branch,token:claim.token,suggestions:suggestions.slice(0,branch==="hikari"?90:180)});
      if(active&&done.auto)S(done.auto);
     }catch{
      if(active)try{await ask(actor,"auto_finish",{branch,token:claim.token,suggestions:[]})}catch{}
     }
    }
   }catch{if(active)S(null)}finally{running=false}
  }
  void cycle();const id=setInterval(()=>void cycle(),60000);
  return ()=>{active=false;clearInterval(id)};
 },[actor]);
 // Independent, read-only upload; never delays the existing price cycle.
 useEffect(()=>{
  let active=true,running=false;const sent=new Map<string,number>();
  async function sync(){
   if(!active||running)return;running=true;
   try{
    const r=await ask(actor,"revenue_feed");
    if(!active)return;
    const now=Date.now(),feeds=(r.feed||[]).filter(f=>Number.isFinite(f.at)&&now-f.at<48*3600000&&f.at>=(sent.get(f.branch+"|"+f.kind)||0)+1);
    if(!feeds.length){SS(r.feed?.length?"Lịch đã đồng bộ; đang chờ bản mới.":"Đợi tiện ích đọc lịch Noburi lần đầu.");return}
    const session=(await db().auth.getSession()).data.session;
    if(!session?.access_token||session.user.id!==actor||!active)return;
    const res=await fetch("/api/rem-revenue-sync",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({feeds}),signal:AbortSignal.timeout(30000)});
    const body=await res.json();if(!res.ok||!body.ok)throw Error(body.error||"Chưa đồng bộ lịch.");
    for(const f of feeds)sent.set(f.branch+"|"+f.kind,f.at);
    if(active)SS("Đã đồng bộ "+feeds.length+" nguồn lịch/đơn · "+new Date().toLocaleTimeString("vi-VN"));
   }catch(e){if(active)SS(e instanceof Error?e.message:"Chưa kết nối lịch V5.2.")}
   finally{running=false}
  }
  void sync();const timer=setInterval(()=>void sync(),60000);
  return()=>{active=false;clearInterval(timer)};
 },[actor]);
 if(!show)return null;
 return <section style={{margin:"12px",padding:"14px",background:"#eff7f4",border:"1px solid #c4dad4",borderRadius:"10px",color:"#174942"}}>
 <b>Revenue Autopilot · V6.0</b><p>{status?.on?((status.write||status.writeHikari)?"Tự gửi có giới hạn: "+[status.write?"Bến Thành":"",status.writeHikari?"Hikari":""].filter(Boolean).join(" · "):"Đang theo dõi · chỉ lập đề xuất"):"Chưa bật theo dõi. Mở tiện ích REM V5.2 để bật."}</p>
 <p>Auto Sell-Out: {status?.sellout===undefined?"Cần tiện ích 1.5.0 để xác nhận":status.sellout?"Bật tại Chrome này":"Tắt"} · chỉ hôm nay, giữ giá sàn.</p>
 <div><button type="button" onClick={async()=>{N("Đang kiểm tra…");N(await testNotify())}}>Gửi thử Telegram</button> <small role="status">{notifyStatus}</small></div>
 <small role="status">{syncStatus} · Không tốn token AI.</small><br/><small>Kiểm tra lịch 5 phút khi Chrome hoạt động. AI 08h và 17h khi REM còn đăng nhập/mở; Hikari tối đa 90 ô/đợt (15 ngày), tự gửi 4 hạng đã map nếu bật riêng; tối đa 60 ô. Không tự mở bán hay thay đổi tồn.</small>
 {status?.on&&Object.entries(status.branches).map(([k,b])=><details key={k} style={{marginTop:"8px"}}><summary>{k==="hikari"?"Hikari":"Bến Thành"} · {b.message} · PMS {b.coverage}/{b.count}</summary><p>Kiểm tra: {b.at?new Date(b.at).toLocaleString("vi-VN"):"—"} · AI: {b.aiAt?new Date(b.aiAt).toLocaleString("vi-VN"):"—"}</p>{b.proposals?.length>0&&<div style={{maxHeight:"200px",overflow:"auto"}}>{b.proposals.map(p=><div key={p.room+"|"+p.date}>{p.date} · {p.room} · {p.price.toLocaleString("vi-VN")} đ</div>)}</div>}</details>)}
 </section>
}
