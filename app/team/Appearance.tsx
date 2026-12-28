"use client";
import {useEffect,useRef,useState} from "react";
export const looks={emerald:"Ngọc bích",midnight:"Xanh đêm",sand:"Cát vàng"} as const;
type Look=keyof typeof looks;
type Appearance={theme:Look;motion:boolean};
function read(user:string):Appearance {
 let theme:Look="emerald",motion=true;
 try{
 const old=JSON.parse(localStorage.getItem("rem:dashboard:v69:"+user)||"{}");
 const pref=JSON.parse(localStorage.getItem("rem:look:71:"+user)||"{}");
 const v=pref?.theme??old?.theme;
 if(Object.hasOwn(looks,v))theme=v;
 motion=pref?.motion!==false;
 }catch{}
 return {theme,motion};
}
export function useLook(user:string){
 const [value,set]=useState<Appearance>({theme:"emerald",motion:true});
 useEffect(()=>{
  if(!user)return;
  const update=()=>set(read(user));
  const receive=(e:Event)=>{const d=(e as CustomEvent).detail;if(d?.user===user)set(d.value)};
  update();window.addEventListener("rem-look",receive);window.addEventListener("storage",update);
  return()=>{window.removeEventListener("rem-look",receive);window.removeEventListener("storage",update)};
 },[user]);
 function change(p:Partial<Appearance>){
  const next={...value,...p};set(next);
  try{localStorage.setItem("rem:look:71:"+user,JSON.stringify(next));localStorage.setItem("rem:look:gate",next.theme)}catch{}
  window.dispatchEvent(new CustomEvent("rem-look",{detail:{user,value:next}}));
 }
 return {...value,change};
}
export default function Appearance({look}:{look:ReturnType<typeof useLook>}){
 const ref=useRef<HTMLDialogElement>(null);
 return <div className="look71">
 <button aria-label="Giao diện REM" title="Giao diện REM" onClick={()=>ref.current?.showModal()}><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M12 3a9 9 0 0 0 0 18c4 0 0-5 4-5h1C25 16 21 3 12 3Z"/><circle cx="7" cy="12" r="1"/><circle cx="10" cy="8" r="1"/><circle cx="15" cy="8" r="1"/></svg></button>
 <dialog ref={ref} aria-label="Giao diện chung" onClick={e=>{if(e.target===ref.current)ref.current.close()}}><div>
 <div className="lookTitle"><strong>Giao diện chung</strong><button aria-label="Đóng" onClick={()=>ref.current?.close()}>×</button></div>
 <p>Áp dụng cho mọi mục trong REM trên trình duyệt này.</p>
 { (Object.keys(looks) as Look[]).map(k=><button key={k} aria-pressed={look.theme===k} onClick={()=>look.change({theme:k})}><i style={{backgroundImage:"url(/rem/dashboard/"+k+".webp)"}}/>{looks[k]}<b>{look.theme===k?"✓":""}</b></button>)}
 <label><input type="checkbox" checked={look.motion} onChange={e=>look.change({motion:e.target.checked})}/> Hiệu ứng chuyển động</label>
 </div></dialog></div>
}
