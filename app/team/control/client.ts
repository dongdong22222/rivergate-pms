import {db} from "../../Access";
export async function controlRequest<T>(payload:object,timeout=20000):Promise<T>{
 const token=(await db().auth.getSession()).data.session?.access_token;
 if(!token)throw Error("Phiên đã hết hạn.");
 const r=await fetch("/api/rem-control",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(payload),signal:AbortSignal.timeout(timeout)});
 const v=await r.json();if(!r.ok)throw Error(v.error||"Chưa kết nối được REM.");
 return v as T;
}
function b64(b:ArrayBuffer|Uint8Array):string{
 const bytes=b instanceof Uint8Array?b:new Uint8Array(b);
 let out="";for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(out);
}
export async function encryptedBackup(data:unknown,password:string){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),iterations=310000;
 const material=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveKey"]);
 const secret=await crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt"]);
 const sealed=await crypto.subtle.encrypt({name:"AES-GCM",iv},secret,new TextEncoder().encode(JSON.stringify(data)));
 return {format:"REM-ENCRYPTED-BACKUP-50",algorithm:"AES-256-GCM/PBKDF2-SHA256",iterations,salt:b64(salt),iv:b64(iv),ciphertext:b64(sealed)};
}
export function downloadBackup(data:unknown){
 const blob=new Blob([JSON.stringify(data)],{type:"application/json"}),url=URL.createObjectURL(blob);
 const a=document.createElement("a");a.href=url;a.download="REM-backup-"+new Date().toISOString().slice(0,10)+".rembackup.json";
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
