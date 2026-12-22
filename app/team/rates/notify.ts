"use client";
import {db} from "../../Access";
export type NotifySource="refined"|"benthanh"|"hikari";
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
  return !r.ok?"Kiểm tra SQL hoặc biến Telegram.":data.sent>0?"Đã gửi Telegram; kiểm tra điện thoại.":data.failed>0?"Gửi lỗi hoặc chưa chắc chắn; kiểm tra Telegram/SQL.":"Không có tin mới trong hàng đợi; đợi 1 phút rồi thử.";
 }catch{return "Chưa xác định được kết quả."}
}
