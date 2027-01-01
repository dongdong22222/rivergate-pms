import {useState} from "react";
import {kinds,type Stay,type Unit} from "../schedule";
import {normCode} from "./branches";
type Opt={unit:Unit,host:string,busy:boolean};
export function Pick77({stay,current,locked,options,pick}:{stay:Stay,current?:Unit,locked:boolean,options:Opt[],pick:(id:string)=>void}){
 const [q,setQ]=useState(""),[kind,setKind]=useState("");
 const groups=[stay.type,...kinds.filter(k=>k!==stay.type),"Host"];
 const match=(o:Opt)=>o.unit.kind==="external"?"Host":o.unit.type;
 const free=options.filter(o=>!o.busy);
 const filtered=free.filter(o=>(!kind||match(o)===kind)&&(!q.trim()||normCode(o.unit.code).includes(normCode(q))));
 const changed=current&&current.type!==stay.type;
 return <>
 <label className="actual77">Căn thực tế
 <select aria-label="Căn thực tế" disabled={locked} value={stay.room} onChange={e=>pick(e.target.value)}>
 <option value="">Chờ xếp</option>
 {current&&!options.some(o=>o.unit.id===current.id)&&<option value={current.id}>{current.code} · {current.type}</option>}
 {groups.map(g=>{
 const list=options.filter(o=>match(o)===g);
 return list.length?<optgroup key={g} label={g+" · "+list.filter(o=>!o.busy).length+" trống"}>{list.map(({unit:u,host,busy})=><option key={u.id} value={u.id} disabled={busy}>{u.code} · {u.type}{g==="Host"?" · "+host:""}{busy?" · Bận":""}</option>)}</optgroup>:null
 })}
 </select></label>
 {changed&&<div className="swap77" role="status"><b>Đặt {stay.type} → ở {current.type}</b> · Giữ giá đã đặt. Kiểm tra số khách và giường.</div>}
 {!locked&&<details className="picker77">
 <summary>Chọn nhanh · {free.length} căn khả dụng</summary>
 <div className="pickTools77">
 <input aria-label="Tìm mã căn" placeholder="Tìm mã căn…" value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")e.preventDefault()}}/>
 {["",...groups].filter(g=>!g||options.some(o=>match(o)===g)).map(g=><button key={g} type="button" aria-pressed={kind===g} onClick={()=>setKind(g)}>{g||"Tất cả"}</button>)}
 </div>
 <div className="units77">
 {groups.map(g=>{const list=filtered.filter(o=>match(o)===g);return list.length?<div key={g}><strong>{g} · {list.length}</strong>{list.map(o=><button type="button" key={o.unit.id} aria-pressed={o.unit.id===stay.room} onClick={e=>{pick(o.unit.id);e.currentTarget.closest("details")?.removeAttribute("open");setQ("");setKind("")}}>{o.unit.code}{g==="Host"?" · "+o.host:""}</button>)}</div>:null})}
 {!filtered.length&&<p>Không có căn phù hợp trong khoảng ngày này.</p>}
 </div>
 </details>}
 </>
}
