"use client";
import type {Branch} from "../branches";
import {isSnapshot,type FullSnapshot} from "./fullSync";
const EXT="lmcllpbmnlgkhlanggpjcdkibiklcikm";
const messages:Record<string,string>={approve:"Mở tiện ích REM Giá OTA và cho phép kết nối.",other:"Tiện ích liên kết với Admin khác.",login:"Đăng nhập Noburi cùng Chrome.",wait:"Chờ ít nhất 60 giây giữa các lượt đọc.",busy:"Tiện ích đang chạy tác vụ khác.",rate:"Noburi đang giới hạn truy cập.",moved:"Danh sách vừa thay đổi. Đọc lại.",format:"Cấu trúc nguồn khác mẫu.",limit:"Vượt giới hạn đọc.",branch:"Không xác nhận được chi nhánh.",network:"Chưa đọc được Noburi."};
export function scan(actor:string,branch:Branch="refined"):Promise<FullSnapshot>{
 return new Promise((resolve,reject)=>{
  if(location.origin!=="https://rivergate-pms.vercel.app")return reject(Error("Mở REM chính thức trên Vercel."));
  const c=(globalThis as any).chrome?.runtime;
  if(!c?.sendMessage)return reject(Error("Cần REM Giá OTA V2.4."));
  const timer=setTimeout(()=>reject(Error("Tiện ích hết thời gian phản hồi.")),190000);
  try{c.sendMessage(EXT,{v:32,cmd:branch==="rem"?"readRemSchedule":"readSchedule",actor},(r:{schedule?:FullSnapshot;note?:string})=>{
   clearTimeout(timer);if(c.lastError||!r)return reject(Error("Cần nạp lại REM Giá OTA V2.4 trong Chrome."));
   if(!r.schedule)return reject(Error(messages[r.note||"network"]||messages.network));
   if(!isSnapshot(r.schedule)||(branch==="rem"?r.schedule.branch!=="rem":r.schedule.branch==="rem"))return reject(Error("Cần phiên bản V2.4 hoặc đọc lại lịch."));
   resolve(r.schedule);
  })}catch{clearTimeout(timer);reject(Error("Chưa kết nối tiện ích V2.4."))}
 });
}
export const autoKey=(actor:string,branch:Branch="refined")=>branch==="refined"?"rem.refined.schedule.auto.v34b."+actor:"rem.main.schedule.auto.v63."+actor;
export const autoStatus=(actor:string,branch:Branch="refined")=>autoKey(actor,branch)+".status";
