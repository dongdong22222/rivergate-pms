"use client";
import {useEffect,useMemo,useState,useRef,type CSSProperties,type ReactNode} from "react";
import type {State} from "./model";
import {businessNames,externalKeys,isLocal,businessMetrics,dates,type BusinessKey,type BusinessPeriod,type ExternalKey} from "./businessMetrics";
import type {combine52} from "./control/revenue52";
import {controlRequest} from "./control/client";
import {channelList,channelKey} from "./salesChannels";
import {add} from "../schedule";
import "./businessDashboard.css";
import {useLook} from "./Appearance";
type Schedule=ReturnType<typeof combine52>;
type Status={at:string;heartbeats:{source:string;seen_at:string;expected:boolean;offline:boolean;health:boolean}[]|null;events:{source:string;kind:string;message:string;created_at:string;delivery:string}[]|null;policies:Record<string,{enabled:boolean;autoSend:boolean}>|null;runs:Record<string,{status:string;finished_at:string|null;started_at:string}|null>};
const themes={emerald:"Emerald Resort",midnight:"Night Skyline",sand:"Royal Suite"} as const;
type Theme=keyof typeof themes;
const defs=[["trend","Doanh thu & dòng tiền",7],["channel","Doanh thu theo kênh",5],["branches","Hiệu quả chi nhánh",7],["finance","Tài chính & công nợ",5],["bookings","Đơn mới cập nhật",8],["monitor","AI & đồng bộ",4],["noburi","Lịch Noburi theo cơ sở",12]] as const;
type Widget={key:typeof defs[number][0];span:number;show:boolean};
type Pref={theme:Theme;accent:string;photo:string;widgets:Widget[]};
const initial=():Pref=>({theme:"emerald",accent:"",photo:"",widgets:defs.map(([key,,span])=>({key,span,show:true}))});
function readPref(key:string):Pref{try{const v=JSON.parse(localStorage.getItem(key)||"null"),d=initial();if(!v)return d;
 const widgets=Array.isArray(v.widgets)?v.widgets.filter((x:Widget)=>defs.some(([k])=>x?.key===k)&&[4,5,6,7,8,12].includes(x.span)&&typeof x.show==="boolean"):[];const seen=new Set();d.widgets=[...widgets.filter((w:Widget)=>!seen.has(w.key)&&seen.add(w.key)),...d.widgets.filter(w=>!seen.has(w.key))];
 return {...d,theme:Object.hasOwn(themes,v.theme)?v.theme:"emerald",accent:/^#[0-9a-f]{6}$/i.test(v.accent)?v.accent:"",photo:typeof v.photo==="string"&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v.photo)&&v.photo.length<1500000?v.photo:""};
 }catch{return initial()}}
const money=(n:number|null|undefined)=>n==null?"—":n.toLocaleString("vi-VN")+" ₫";
const short=(n:number|null|undefined)=>n==null?"—":Math.abs(n)>=1e6?(n/1e6).toLocaleString("vi-VN",{maximumFractionDigits:1})+" tr":money(n);
const pct=(n:number|null|undefined)=>n==null?"—":n.toLocaleString("vi-VN",{maximumFractionDigits:1})+"%";
const stamp=(v:string|number|null|undefined)=>v?new Date(v).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"}):"—";
const defaults=["#267ac1","#e8aa43","#108579","#d36c94","#8b72cb","#6b8b8b"];
function PanelTitle({title,sub}:{title:string;sub?:string}){return <header className="bd69-panelhead"><h3>{title}</h3>{sub&&<small>{sub}</small>}</header>}
function Metric({label,value,sub,index}:{label:string;value:ReactNode;sub:string;index:number}){return <article className={"bd69-kpi k"+index}><span><i aria-hidden="true">{["₫","✓","▲","▦","+","◷"][index]}</i>{label}</span><strong>{value}</strong><small>{sub}</small></article>}
function occupancyRemote(s:Schedule|undefined,today:string,unit:string){
 const cells=s?.cells.filter(c=>c.date===today&&c.unit===unit)||[];
 if(!s?.live||!cells.length||cells.some(c=>!c.pms))return null;
 const booked=cells.reduce((n,c)=>n+c.pms!.booked,0),total=cells.reduce((n,c)=>n+c.pms!.total,0);return total?{booked,total,pct:100*booked/total}:null;
}
function remoteGross(s:Schedule|undefined,today:string){
 const cells=s?.cells.filter(c=>c.date>=today&&c.date<add(today,7))||[];
 if(!s?.recent||!cells.length||s.bookingMeta?.uncertainFuture||cells.some(c=>c.gross===null||c.bookings===null||c.known!==c.bookings)||new Set(cells.map(c=>c.date)).size!==7)return null;
 return cells.reduce((n,c)=>n+(c.gross??0),0);
}
export default function BusinessDashboard({state,go,stale}:{state:State;go:(tab:string)=>void;stale:boolean}){
 const look=useLook(state.me.user_id);
 const key="rem:dashboard:v69:"+state.me.user_id;
 const [prefs,P]=useState<Pref>(initial),[loaded,L]=useState(""),[edit,E]=useState(false),[selected,S]=useState<BusinessKey>("all"),[period,T]=useState<BusinessPeriod>("month"),[settingsError,SE]=useState("");
 const [remote,R]=useState<Partial<Record<ExternalKey,Schedule>>>({}),[failed,F]=useState<ExternalKey[]>([]),[status,ST]=useState<Status|null>(null),[statusError,SX]=useState(false),[loading,U]=useState(true),[refreshCount,Q]=useState(0);
 const epoch=useRef(0);
 useEffect(()=>{P(readPref(key));L(key)},[key]);
 useEffect(()=>{if(loaded!==key)return;try{localStorage.setItem(key,JSON.stringify(prefs));SE("")}catch{SE("Không lưu được giao diện trên thiết bị này.")}},[prefs,key,loaded]);
 useEffect(()=>{
  const id=++epoch.current;let running=false;
  async function read(){if(running)return;running=true;U(true);
   const [s,...results]=await Promise.allSettled([controlRequest<Status>({op:"status"}),...externalKeys.map(branch=>controlRequest<{schedule:Schedule}>({op:"intelligence",branch},35000))]);
   if(epoch.current!==id)return;
   ST(s.status==="fulfilled"?s.value as Status:null);SX(s.status==="rejected");
   const ok:Partial<Record<ExternalKey,Schedule>>={},bad:ExternalKey[]=[];
   results.forEach((v,i)=>{const branch=externalKeys[i];if(v.status==="fulfilled"&&"schedule" in v.value)ok[branch]=v.value.schedule;else bad.push(branch)});
   R(ok);F(bad);U(false);running=false;
  }
  void read();const timer=setInterval(()=>{if(document.visibilityState==="visible")void read()},300000);
  return()=>{clearInterval(timer);epoch.current++}
 },[key,refreshCount]);
 const p=dates(state.today,period);
 const metrics=useMemo(()=>({all:businessMetrics(state.board,"all",p),rem:businessMetrics(state.board,"rem",p),refined:businessMetrics(state.board,"refined",p)}),[state.board,p.start,p.end]);
 const local=isLocal(selected),m=local?metrics[selected]:null;
 const scoped=selected==="all"?externalKeys:externalKeys.filter(k=>k===selected);
 const schedule=local?undefined:remote[selected];
 const roomOcc=local?null:occupancyRemote(schedule,state.today,"phòng"),bedOcc=local?null:occupancyRemote(schedule,state.today,"giường");
 const localColors=channelList(state.board.salesChannels,m?.channels.map(c=>c.name)||[]);
 const mix=m?.channels.map((c,i)=>({name:c.name,value:c.gross,color:localColors.find(x=>channelKey(x.name)===channelKey(c.name))?.color||defaults[i%defaults.length]}))||[];
 const totalMix=mix.reduce((n,c)=>n+c.value,0);let offset=0;const gradient=mix.filter(c=>c.value>0).map(c=>{const a=offset;offset+=c.value/totalMix*100;return c.color+" "+a+"% "+offset+"%"}).join(",");
 const max=Math.max(1,...(m?.days.flatMap(d=>[d.gross,d.cash])||[]));
 const style={"--bd-photo":prefs.photo?"url("+prefs.photo+")":"url(/rem/dashboard/"+look.theme+".webp)",...(prefs.accent?{"--bd-accent":prefs.accent}:{})} as CSSProperties;
 const change=(v:Partial<Pref>)=>P(old=>({...old,...v}));
 function widget(key:Widget["key"],v:Partial<Widget>){P(old=>({...old,widgets:old.widgets.map(w=>w.key===key?{...w,...v}:w)}))}
 function move(i:number,by:number){P(old=>{const w=[...old.widgets],j=i+by;if(j<0||j>=w.length)return old;[w[i],w[j]]=[w[j],w[i]];return {...old,widgets:w}})}
 async function photo(file:File|undefined){if(!file)return;SE("");if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>12000000){SE("Chọn ảnh JPG, PNG hoặc WebP dưới 12 MB.");return}try{const img=await createImageBitmap(file),c=document.createElement("canvas"),scale=Math.min(1,1600/img.width,800/img.height);c.width=Math.max(1,Math.round(img.width*scale));c.height=Math.max(1,Math.round(img.height*scale));c.getContext("2d")!.drawImage(img,0,0,c.width,c.height);img.close();const url=c.toDataURL("image/jpeg",.75);if(url.length>1400000)throw Error();change({photo:url})}catch{SE("Không đọc hoặc lưu được ảnh.")}}
 const unavailable=<p className="bd69-note">Chưa có nguồn kế toán riêng cho cơ sở này. Xem lịch Noburi bên dưới; không dùng giá OTA làm doanh thu thực nhận.</p>;
 const panels:Record<Widget["key"],ReactNode>={
 trend:<><PanelTitle title="Doanh thu & dòng tiền" sub={p.start+" → "+add(p.end,-1)}/>{m?<><div className="bd69-legend"><span><i/>Doanh thu lưu trú</span><span><i/>Tiền thu đã duyệt</span></div><div className="bd69-chart" role="img" aria-label="Biểu đồ doanh thu và tiền thu từng ngày"><div className="bd69-axis"><span>{short(max)}</span><span>{short(max/2)}</span><span>0</span></div><div className="bd69-bars">{m.days.map((d,i)=><div key={d.day} className="bd69-bars-day" title={d.day+" · doanh thu "+money(d.gross)+" · thu "+money(d.cash)}><i style={{height:Math.max(0,d.gross/max*100)+"%"}}/><i style={{height:Math.max(0,d.cash/max*100)+"%"}}/>{(m.days.length<=7||i%5===0||i===m.days.length-1)&&<small>{d.day.slice(8)}</small>}</div>)}</div></div></>:unavailable}</>,
 channel:<><PanelTitle title="Doanh thu theo kênh" sub="Theo đêm ở"/>{m?totalMix>0?<div className="bd69-mix"><div className="bd69-donut" style={{background:"conic-gradient("+gradient+")"}}><div><b>{pct(mix[0].value/totalMix*100)}</b><small>{mix[0].name}</small></div></div><div className="bd69-mixlist">{mix.map(c=><div key={c.name}><span><i style={{background:c.color}}/>{c.name}</span><b>{pct(c.value/totalMix*100)}</b></div>)}</div></div>:<p className="bd69-note">Không có doanh thu lưu trú ghi nhận trong kỳ.</p>:unavailable}</>,
 branches:<><PanelTitle title="Hiệu quả chi nhánh" sub="Doanh thu lưu trú đã ghi nhận"/>{(["rem","refined"] as const).map(b=><button className="bd69-branchrow" key={b} onClick={()=>S(b)}><span>{businessNames[b]}</span><div><i style={{width:Math.max(0,metrics[b].gross)/Math.max(1,metrics.rem.gross,metrics.refined.gross)*100+"%"}}/></div><b>{short(metrics[b].gross)}</b></button>)}{externalKeys.map(b=><button key={b} className="bd69-branchrow" onClick={()=>S(b)}><span>{businessNames[b]}</span><small>{remote[b]?.live?"Có lịch mới":remote[b]?.recent?"Có đơn mới":failed.includes(b)?"Lỗi đọc":"Chờ lịch"}</small><b>—</b></button>)}<p className="bd69-note">Tổng kế toán chỉ REM + Refined; phiếu chi chung chỉ tính tổng.</p></>,
 finance:<><PanelTitle title="Tài chính & công nợ" sub="Kỳ đã chọn / dư hiện tại"/>{m?<div className="bd69-lines">{[["Chi phí ghi nhận & ước tính",money(m.cost)],["Phí phiếu thu đã duyệt (riêng)",money(m.receiptFees)],["OTA chưa đối soát (Gross hiện tại)",money(m.otaDueGross)],["Chênh lệch thu nhập – chi phí PMS",money(m.profit)],["Khách còn phải thu (hiện tại)",money(m.collect)],["Nợ Host (hiện tại)",money(m.hostDue)]].map(([l,v])=><div key={l}><span>{l}</span><b>{v}</b></div>)}<p className="bd69-note">Chênh lệch PMS chưa trừ đầy đủ hoa hồng OTA nếu chưa ghi chi phí. {m.missing} khoản căn/tháng thiếu tiền thuê; {m.provisional} khoản ước tính. Chi phí không gắn đơn hoặc căn thuộc phần chung.</p></div>:unavailable}</>,
 bookings:<><PanelTitle title="Đơn mới cập nhật" sub="Theo thời điểm tạo từ Noburi"/>{m?<><div className="bd69-table"><table><thead><tr><th>Thời điểm / mã</th><th>Kênh</th><th>Trạng thái</th><th>Giá đơn</th></tr></thead><tbody>{m.created.slice(0,8).map(({o,t})=><tr key={o.id}><td>{stamp(t)}<br/><b>{o.id}</b></td><td>{o.source}</td><td>{o.status}</td><td>{money(o.gross)}</td></tr>)}</tbody></table></div>{!m.created.length&&<p className="bd69-note">Không có đơn có mốc tạo trong kỳ.</p>}<small>{m.knownCreated}/{m.allOrders} đơn có mốc tạo; không suy số đơn mới từ ngày nhận phòng.</small><p><button onClick={()=>go("Nhận đơn OTA")}>Mở đơn OTA</button></p></>:<p className="bd69-note">Nguồn hiện có chỉ cung cấp số liệu tổng hợp theo ngày lưu trú, không có mã từng đơn. Kiểm tra ở Lịch Noburi.</p>}</>,
 monitor:<><PanelTitle title="AI & đồng bộ" sub={stamp(status?.at)}/>{statusError?<p className="bd69-note">Không đọc được trạng thái.</p>:status?<div className="bd69-lines">{(["rem","refined","benthanh","hikari","vinhome","phanthiet"] as const).filter(b=>selected==="all"||selected===b).map(b=>{const h=status.heartbeats?.find(x=>x.source===b),run=status.runs[b],event=status.events?.find(x=>x.source===b&&x.kind==="price");return <div className="bd69-monitor" key={b}><b>{businessNames[b]}</b><small>{h?(!h.expected?"Tạm dừng":h.offline||Date.parse(status.at)-Date.parse(h.seen_at)>900000?"Mất tín hiệu":h.health?"Có tín hiệu":"Đọc chưa khỏe")+" · "+stamp(h.seen_at):"Chưa có tín hiệu"}</small><small>{run?"AI: "+run.status+" · "+stamp(run.finished_at||run.started_at):"Chưa có lượt AI máy chủ"} · Giá xác minh: {stamp(event?.created_at)}</small></div>})}</div>:<p>Đang đọc…</p>}<p className="bd69-note">Tín hiệu PMS không phải trạng thái bật/tắt VPS.</p><button onClick={()=>go("Trung tâm điều hành")}>Chi tiết điều hành</button></>,
 noburi:<><PanelTitle title="Lịch Noburi theo cơ sở" sub="Hiện tại và 7 ngày tới · không phải doanh thu đã thu"/>{!scoped.length?<p>REM và Refined dùng lịch PMS trực tiếp, không cộng lại dữ liệu Noburi.</p>:<div className="bd69-external">{scoped.map(b=>{const s=remote[b],room=occupancyRemote(s,state.today,"phòng"),bed=occupancyRemote(s,state.today,"giường");return <article key={b}><h4>{businessNames[b]}</h4><small>{failed.includes(b)?"Lỗi đọc nguồn":s?.live?"Lịch mới":"Chưa có / lịch cũ"} · {stamp(s?.calendarAt)}</small><div><span>Phòng đã đặt hôm nay</span><b>{room?room.booked+"/"+room.total+" · "+pct(room.pct):"—"}</b></div>{b==="hikari"&&<div><span>Giường dorm đã đặt</span><b>{bed?bed.booked+"/"+bed.total+" · "+pct(bed.pct):"—"}</b></div>}<div><span>Gross đặt 7 ngày (chưa thu)</span><b>{money(remoteGross(s,state.today))}</b></div><small>Đơn: {s?.recent?"Có nguồn mới":"Thiếu / cũ"} · {stamp(s?.bookingAt)}. Không cộng vào tổng kế toán.</small></article>})}</div>}</>
 };
 return <section className="bd69" data-theme={look.theme} style={style}>
 <div className="bd69-top"><div><h2>Dashboard điều hành</h2><small>PMS bản {state.rev}{stale?" · Dữ liệu PMS cũ":""} · {state.today}</small></div><div className="bd69-tools"><select aria-label="Chi nhánh" value={selected} onChange={e=>S(e.target.value as BusinessKey)}>{Object.entries(businessNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><select aria-label="Kỳ báo cáo" value={period} onChange={e=>T(e.target.value as BusinessPeriod)}><option value="month">Tháng này</option><option value="week">7 ngày qua</option><option value="day">Hôm nay</option></select><button disabled={loading} onClick={()=>Q(x=>x+1)}>{loading?"Đang đọc…":"↻ Làm mới"}</button><button onClick={()=>E(x=>!x)} aria-expanded={edit}>⚙ Tùy chỉnh</button></div></div>
 <div className="bd69-themes">{Object.entries(themes).map(([v,name])=><button key={v} aria-pressed={look.theme===v} onClick={()=>{look.change({theme:v as Theme});change({theme:v as Theme,accent:"",photo:""})}}><i data-color={v}/>{name}</button>)}</div>
 <div className="bd69-hero"><div><h2>Xin chào, {state.me.display_name.split(" ").at(-1)}</h2><p>{businessNames[selected]} · Theo dõi hiệu quả kinh doanh</p></div><strong>REM Group<br/><small>REVENUE MANAGEMENT</small></strong></div>
 {edit&&<div className="bd69-settings"><PanelTitle title="Cá nhân hóa Dashboard" sub="Lưu riêng trên trình duyệt theo tài khoản"/><div className="bd69-tools"><label>Màu nhấn <input type="color" value={prefs.accent||({emerald:"#158867",midnight:"#39cfc7",sand:"#ac7937"})[look.theme]} onChange={e=>change({accent:e.target.value})}/></label><label>Ảnh nền <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>void photo(e.target.files?.[0])}/></label><button onClick={()=>change({photo:""})}>Ảnh chủ đề</button><button onClick={()=>P(initial())}>Khôi phục</button><button onClick={()=>E(false)}>Xong</button></div>{settingsError&&<p role="alert">{settingsError}</p>}{prefs.widgets.map((w,i)=><div className="bd69-editrow" key={w.key}><label><input type="checkbox" checked={w.show} onChange={e=>widget(w.key,{show:e.target.checked})}/>{defs.find(d=>d[0]===w.key)?.[1]}</label><select aria-label="Chiều rộng bảng" value={w.span} onChange={e=>widget(w.key,{span:+e.target.value})}>{[4,5,6,7,8,12].map(x=><option key={x} value={x}>{x}/12</option>)}</select><button disabled={i===0} onClick={()=>move(i,-1)} aria-label="Đưa lên">↑</button><button disabled={i===prefs.widgets.length-1} onClick={()=>move(i,1)} aria-label="Đưa xuống">↓</button></div>)}</div>}
 <div className="bd69-scope">{local?selected==="all"?"Tổng kế toán: REM + Refined. Bốn cơ sở khác xem dữ liệu Noburi riêng.": "Kế toán theo chủ đơn; công suất theo căn vật lý.": "Nguồn Noburi: lịch đặt, không có số tiền thực thu / chi phí. Kỳ kế toán không áp dụng nguồn dự kiến."}</div>
 <div className="bd69-kpis">{[
 ["Doanh thu lưu trú",short(m?.gross),"Đã check-in/out · phân bổ theo đêm"],
 ["Tiền đã thu",short(m?.cash),"Phiếu thu đã duyệt · không gồm OTA thu hộ"],
 ["Chênh lệch PMS",short(m?.profit),"Gross trừ chi phí PMS · chưa đầy đủ phí OTA"],
 ["Công suất phòng",pct(m?.occ??roomOcc?.pct),"Phòng nội bộ"+(local?" · đêm đã ở":" · hôm nay")+(bedOcc?" · giường "+pct(bedOcc.pct):"")],
 ["Đơn mới",m?String(m.created.filter(({o})=>o.status!=="Đã hủy").length):"—",m?"Có mốc tạo, không gồm hủy":"Chưa có chi tiết đơn"],
 ["Khách còn phải thu",short(m?.collect),"Dư hiện tại, không theo kỳ"]
 ].map(([label,value,sub],i)=><Metric key={label} label={label} value={value} sub={sub} index={i}/>)}</div>
 <div className="bd69-grid">{prefs.widgets.filter(w=>w.show).map(w=><article key={w.key} className="bd69-panel" style={{gridColumn:"span "+w.span}}>{panels[w.key]}</article>)}</div>
 </section>
}
