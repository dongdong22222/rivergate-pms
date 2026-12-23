"use client";
import {db} from "../../../Access";
import type {RemoteBranch} from "./model";
export type Job={id:string;branch:RemoteBranch;kind:"read"|"prepare"|"commit";status:string;deadline:string;updated_at:string;created_at:string;result?:any;payload?:any;worker?:string;count?:number;note?:string};
export type History={jobs:Job[];online:boolean};
export const labels:Record<string,string>={refined:"Refined Saigon",rem:"REM Rivergate",benthanh:"Bến Thành",hikari:"Hikari",vinhome:"Vinhomes",phanthiet:"Phan Thiết"};
export const stateLabels:Record<string,string>={queued:"Đang chờ VPS",running:"VPS đang xử lý",prepared:"Chờ bạn xác nhận",done:"Hoàn thành",failed:"Đã dừng",expired:"Hết hạn",cancelled:"Đã hủy",uncertain:"Chưa xác định kết quả",acknowledged:"Đã kiểm tra trực tiếp"};
export const errorText:Record<string,string>={price_floor:"Giá dưới sàn hoặc chưa đặt giá sàn của hạng. Kiểm tra cấu hình Autopilot.",closed:"Có ngày đóng bán hoặc chưa rõ trạng thái. Kiểm tra lịch; nếu chỉ muốn cập nhật giá mà không mở bán, bật tùy chọn cho phép ngày đóng.",offline:"Chưa nhận tín hiệu VPS. Mở REM trên VPS và bật nhận lệnh từ xa.",busy:"Đang có lệnh xử lý hoặc chờ xác nhận. Xem lịch sử gửi từ xa.",expired:"Lệnh hết hạn hoặc VPS mất phiên. Kiểm tra lại trước khi gửi.",invalid:"Dữ liệu hoặc phản hồi không hợp lệ.",uncertain:"Chưa xác định kết quả. Kiểm tra trực tiếp Noburi, không gửi lặp.",timeout:"Hết thời gian chờ. Kiểm tra lịch sử gửi từ xa.",network:"Không kết nối được Noburi.",changed:"Giá hoặc tồn đã thay đổi. Đọc/kiểm tra lại.",login:"Phiên Noburi hết hạn.",mapping:"Mapping không đủ điều kiện.",locked:"Chưa được phép ghi giá.",host:"Cần xác nhận Host và giá sàn.",approve:"VPS chưa cấp quyền đọc.",writeApprove:"VPS chưa cấp quyền ghi.",consent:"VPS chưa cấp quyền đọc.",actor:"VPS liên kết tài khoản khác.",other:"VPS liên kết tài khoản khác.",rate:"Noburi giới hạn lượt gọi.",wait:"Chờ ít nhất 25 giây để đọc lại.",branch:"Không xác minh được cơ sở.",format:"API trả cấu trúc không hợp lệ."};
export async function remoteApi<T>(actor:string,p:object):Promise<T>{
 const s=(await db().auth.getSession()).data.session;
 if(!s||s.user.id!==actor)throw Error("Đăng nhập lại cùng tài khoản Admin.");
 const res=await fetch("/api/rem-remote-price",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+s.access_token},body:JSON.stringify(p),signal:AbortSignal.timeout(20000)});
 const body=await res.json();
 if(!res.ok)throw Error(errorText[body.error]||body.error||"Lệnh từ xa chưa hoàn thành.");
 return body.data as T;
}
const delay=(n:number)=>new Promise<void>(r=>setTimeout(r,n));
export async function remoteExchange(actor:string,branch:RemoteBranch,cmd:string,extra:any):Promise<any>{
 let id:string;
 const kind=cmd==="read"?"read":cmd==="prepare"||cmd==="prepareRates"?"prepare":"commit";
 if(kind==="commit"){
  id=extra.token;
  await remoteApi<Job>(actor,{op:"commit",id});
 }else{
  id=crypto.randomUUID();
  const dates=Array.isArray(extra.rows)?extra.rows.map((r:any)=>r.date).sort():[];
  await remoteApi<Job>(actor,{op:"enqueue",id,kind,payload:{branch,...extra,from:extra.from??dates[0],to:extra.to??dates.at(-1)}});
 }
 // Poll only; never re-enqueue/re-commit if connection is lost.
 const start=Date.now();
 while(Date.now()-start<(kind==="commit"?390000:190000)){
  await delay(2000);
  const j=await remoteApi<Job>(actor,{op:"get",id});
  if(j.status==="prepared"&&kind==="prepare")return {...j.result,token:id};
  if(j.status==="done")return kind==="prepare"?{...j.result,token:id}:j.result;
  if(["failed","expired","cancelled","uncertain","acknowledged"].includes(j.status)){
   if(j.status==="uncertain"&&typeof j.result?.total==="number")return j.result;
   if(j.status==="uncertain")throw Error(errorText.uncertain);
   throw Error(errorText[j.result?.note]||stateLabels[j.status]||"Lệnh đã dừng.");
  }
 }
 throw Error("Chưa rõ kết quả. Xem lịch sử gửi từ xa; không gửi lại.");
}
