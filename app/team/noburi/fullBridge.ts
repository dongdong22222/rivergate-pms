"use client";
import {isSnapshot,type FullSnapshot} from "./fullSync";
const EXT="lmcllpbmnlgkhlanggpjcdkibiklcikm";
const messages:Record<string,string>={approve:"Mở tiện ích REM Giá OTA và cho phép kết nối.",other:"Tiện ích liên kết với Admin khác.",login:"Đăng nhập Noburi cùng Chrome.",wait:"Chờ ít nhất 60 giây giữa các lượt đọc.",busy:"Tiện ích đang chạy tác vụ khác.",rate:"Noburi đang giới hạn truy cập.",moved:"Danh sách vừa thay đổi. Đọc lại.",format:"Cấu trúc nguồn khác mẫu.",limit:"Vượt giới hạn đọc.",branch:"Không xác nhận được Refined.",network:"Chưa đọc được Noburi."};
export function scan(actor:string):Promise<FullSnapshot>{
 return new Promise((resolve,reject)=>{
  if(location.origin!=="https://rivergate-pms.vercel.app")return reject(Error("Mở REM chính thức trên Vercel."));
  const c=(globalThis as any).chrome?.runtime;
  if(!c?.sendMessage)return reject(Error("Cần REM Giá OTA V2.3."));
  const timer=setTimeout(()=>reject(Error("Tiện ích hết thời gian phản hồi.")),190000);
  try{c.sendMessage(EXT,{v:32,cmd:"readSchedule",actor},(r:{schedule?:FullSnapshot;note?:string})=>{
   clearTimeout(timer);if(c.lastError||!r)return reject(Error("Cần nạp lại REM Giá OTA V2.3 trong Chrome."));
   if(!r.schedule)return reject(Error(messages[r.note||"network"]||messages.network));
   if(!isSnapshot(r.schedule))return reject(Error("Cần phiên bản V2.3 hoặc đọc lại lịch."));
   resolve(r.schedule);
  })}catch{clearTimeout(timer);reject(Error("Chưa kết nối tiện ích V2.3."))}
 });
}
export const autoKey=(actor:string)=>"rem.refined.schedule.auto.v34b."+actor;
export const autoStatus=(actor:string)=>autoKey(actor)+".status";
