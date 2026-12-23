"use client";
import {db} from "../../Access";
export type NotifySource="refined"|"benthanh"|"hikari"|"rem";
export type NotifyEvent={id:string;kind:"price"|"error"|"occupancy"|"ai";count?:number;up?:number;down?:number;samples?:{room:string;date:string;old:number;rate:number}[]};
export async function notify(source:NotifySource,expected:boolean,health:boolean,events:NotifyEvent[]=[]){
 try{
  const token=(await db().auth.getSession()).data.session?.access_token;
  if(!token)return false;
  const r=await fetch("/api/rem-notify",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({op:"heartbeat",source,expected,health,events}),signal:AbortSignal.timeout(10000)});
  return r.ok;
 }catch{return false}
}
export async function testNotify(){
 try{
  const token=(await db().auth.getSession()).data.session?.access_token;if(!token)return "Hãy đăng nhập Admin.";
  const r=await fetch("/api/rem-notify",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({op:"test"}),signal:AbortSignal.timeout(45000)});
  const data=await r.json();
  if(!r.ok)return "Kiểm tra SQL/biến Telegram: "+(typeof data.code==="string"?data.code:"lỗi kết nối");
  const rows=Array.isArray(data.destinations)?data.destinations:[];
  if(rows.length){
   const summary=rows.map((d:{destination:string;sent:number;failed:number;uncertain:number})=>(d.destination==="group"?"Nhóm":"Chat chính")+": "+(d.sent?"đã gửi":d.failed?"lỗi gửi":d.uncertain?"chưa rõ":"không có tin mới")).join(" · ");
   return summary+(data.groupConfigured?"":data.groupIssue==="invalid"?" · ID nhóm sai định dạng.":data.groupIssue==="same_chat"?" · Hai ID trùng nhau.":" · Chưa cấu hình nhóm riêng.");
  }
  return "Chưa có kết quả từng nơi nhận; kiểm tra bản deploy.";
 }catch{return "Chưa xác định được kết quả."}
}
