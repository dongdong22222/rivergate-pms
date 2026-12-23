// Hourly operational report; no AI call, no writes to PMS or OTA.
export const watched=["refined","benthanh","hikari"] as const;
export type Watched=typeof watched[number];
const labels={refined:"Refined Saigon",benthanh:"Bến Thành",hikari:"Hikari Bùi Viện"};
export const tz="Asia/Ho_Chi_Minh";
const hour=3600000;
export function activityWindow(now:number){
 const end=Math.floor(now/hour)*hour,start=end-hour;
 return {start:new Date(start).toISOString(),end:new Date(end).toISOString(),key:new Date(end).toISOString(),today:new Intl.DateTimeFormat("en-CA",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(now))};
}
const clock=(s:string)=>new Date(s).toLocaleString("vi-VN",{timeZone:tz,hour:"2-digit",minute:"2-digit",day:"2-digit",month:"2-digit",hourCycle:"h23"});
type State={source:string;seen_at:string;expected:boolean;offline:boolean;health:boolean};
type Event={source:string;kind:string;message:string;delivery:string};
export type ActivityData={now:number;states:State[]|null;events:Event[]|null;truncated:boolean;inventory:Partial<Record<Watched,string>>;refinedPlan:string|null};
export function activityText(d:ActivityData){
 const w=activityWindow(d.now);
 const lines=["AI ACTIVITY MONITOR · V6.1","Kỳ: "+clock(w.start)+" – "+clock(w.end)+" (giờ VN)","Trạng thái/tồn tại lúc lập báo cáo:"];
 for(const source of watched){
  const s=d.states?.find(v=>v.source===source);
  const age=s?d.now-Date.parse(s.seen_at):Infinity;
  const health=!d.states?"không đọc được trạng thái":!s?"chưa có tín hiệu":!s.expected?"tạm dừng giám sát":s.offline||age>=15*60000||!Number.isFinite(age)?"mất tín hiệu khỏe":!s.health?"đọc chưa khỏe":source==="refined"?"trang REM có tín hiệu":"lịch PMS có tín hiệu";
  const rows=d.events?.filter(e=>e.source===source);
  const price=rows?.filter(e=>e.kind==="price")??[];
  const counts=price.map(e=>e.message.match(/Đã đọc lại khớp (\d+) giá gốc Noburi(?:; tăng (\d+), giảm (\d+))?/));
  const known=counts.every(Boolean),cells=counts.reduce((a,m)=>a+Number(m?.[1]??0),0);
  const split=counts.filter(m=>m?.[2]!==undefined);
  lines.push("",labels[source]+": "+health+(s?" · "+clock(s.seen_at):""),"Tồn hôm nay: "+(d.inventory[source]??"chưa có dữ liệu tin cậy"));
  if(source==="refined")lines.push("Lần lập giá máy chủ: "+(d.refinedPlan??"chưa đọc được"));
  if(!rows){lines.push("Chưa đọc được nhật ký kỳ này.");continue}
  lines.push("Ghi giá xác minh: "+price.length+" lượt"+(known?" / "+cells+" ô (có thể lặp ô)":" / số ô chưa rõ")+(split.length?"; tăng "+split.reduce((a,m)=>a+Number(m?.[2]??0),0)+", giảm "+split.reduce((a,m)=>a+Number(m?.[3]??0),0)+(split.length<price.length?" (một phần có số liệu)":""):""));
  if(source==="refined"){
   const booking=rows.filter(e=>e.kind==="booking");
   const nums=booking.map(e=>e.message.match(/Thay đổi đơn PMS: (\d+) mới\/khôi phục, (\d+) hủy/));
   lines.push("Đơn PMS mới/khôi phục: "+(nums.every(Boolean)?nums.reduce((a,m)=>a+Number(m?.[1]??0),0):"chưa rõ")+" · "+booking.length+" đợt đổi lịch");
  }else lines.push("Đợt đổi công suất: "+rows.filter(e=>e.kind==="occupancy").length+" (không phải số booking)");
  lines.push("AI lưu mốc: "+rows.filter(e=>e.kind==="ai").length+" lượt · Lỗi/mất tín hiệu: "+rows.filter(e=>e.kind==="error"||e.kind==="offline").length);
 }
 if(d.events){
  lines.push("","Toàn hệ thống: "+d.events.filter(e=>e.kind==="error"||e.kind==="offline").length+" sự kiện lỗi/mất tín hiệu; "+d.events.filter(e=>["failed","uncertain","sending"].includes(e.delivery)).length+" sự kiện gửi Telegram lỗi/chưa rõ.");
  if(d.truncated)lines.push("Nhật ký vượt giới hạn đọc: số liệu trên là phần đã đọc, không phải tổng đầy đủ.");
 }
 lines.push("Tín hiệu REM không chứng minh VPS/OTA đang bán; giá xác minh là giá gốc Noburi, chưa xác minh giá public.");
 return lines.join("\n");
}
