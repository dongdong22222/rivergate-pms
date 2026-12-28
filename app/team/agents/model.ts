import {businessMetrics,dates,cleanBoard,businessNames,type BusinessKey} from "../businessMetrics";
import {orderBranch,roomBranch} from "../branches";
import type {Board} from "../model";
import {occupancy} from "../rates/autopilotModel";
import {PRICE_ROOMS} from "../rates/priceModel";
export const roles=[
 {id:"director",name:"Director AI",title:"Điều phối chiến lược",icon:"brain",color:"#7cb4ff",topic:"agent-director"},
 {id:"market",name:"Market AI",title:"Nghiên cứu thị trường",icon:"search",color:"#89b7ff",topic:"agent-market"},
 {id:"revenue",name:"Revenue AI",title:"Hiệu quả doanh thu",icon:"chart",color:"#42d9ad",topic:"agent-revenue"},
 {id:"sales",name:"Sales AI",title:"Cơ hội bán phòng",icon:"bed",color:"#f7bc68",topic:"agent-sales"},
 {id:"operations",name:"Operations AI",title:"Lịch và tồn phòng",icon:"calendar",color:"#93a9ff",topic:"agent-operations"},
 {id:"finance",name:"Finance AI",title:"Tài chính · công nợ",icon:"wallet",color:"#50d4d4",topic:"agent-finance"},
 {id:"ota",name:"OTA AI",title:"Kênh và kết nối",icon:"globe",color:"#62c9ff",topic:"agent-ota"},
 {id:"customer",name:"Customer AI",title:"Chăm sóc khách",icon:"message",color:"#e8a9f3",topic:"agent-customer"},
 {id:"security",name:"Security AI",title:"Kiểm tra rủi ro",icon:"shield",color:"#ff9b95",topic:"agent-security"}
] as const;
export type RoleId=typeof roles[number]["id"];
export type BranchKey=Exclude<BusinessKey,"all">;
export const branches=["rem","refined","benthanh","hikari","vinhome","phanthiet"] as const;
export type ControlStatus={at:string;today:string;warnings:string[];heartbeats:{source:string;seen_at:string;expected:boolean;offline:boolean;health:boolean}[]|null;events:{source:string;kind:string;created_at:string;delivery:string}[]|null;policies:Record<string,{enabled:boolean;autoSend:boolean;market:boolean}>|null;runs:Record<string,{status:string;finished_at:string|null;started_at:string}|null>;jobs:{jobname:string;active:boolean;last_status:string|null}[]|null};
export type Manager={at:string;today:string;branches:{branch:string;name:string;rows:{room:string;free:number|null;unit:string;action:string;price:number|null;stage:number;note:string}[];status:string;verified:string|null}[]};
export type Task={id:string;agent:RoleId;branch:BranchKey;level:"urgent"|"review"|"info";title:string;detail:string;action:string};
export type Report={agent:RoleId;label:string;detail:string;value:string;tone:"good"|"warn"|"neutral"};
export type BranchSummary={branch:BranchKey;name:string;gross:number|null;cash:number|null;cost:number|null;due:number|null;pending:number|null;free:number|null;freeUnit:string;overlap:number|null;arrivals:number|null;source:string;tasks:Task[]};
export const money=(n:number|null|undefined)=>n==null?"—":n.toLocaleString("vi-VN")+" đ";
export const stamp=(v:string|null|undefined)=>v?new Date(v).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"}):"—";
const fresh=(t:string|undefined,today:string,now:number,minutes=10)=>!!t&&Number.isFinite(Date.parse(t))&&Date.parse(t)<=now+60000&&now-Date.parse(t)<=minutes*60000&&new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Ho_Chi_Minh"}).format(new Date(t))===today;
export function buildPlan(board:Board,today:string,now:number,server:ControlStatus|null,manager:Manager|null,stale:boolean,enabled:RoleId[],targets:Partial<Record<BranchKey,number>>){
 const b=cleanBoard(board),current=!!server&&fresh(server.at,today,now),live=!!manager&&fresh(manager.at,today,now);
 const summaries:BranchSummary[]=branches.map(branch=>{
  const local=branch==="rem"||branch==="refined",m=local&&!stale?businessMetrics(b,branch,dates(today,"month")):null;
  const raw=live?manager?.branches.find(v=>v.branch===branch):undefined;
  const tasks:Task[]=[];
  const add=(agent:RoleId,code:string,level:Task["level"],title:string,detail:string,action:string)=>{if(enabled.includes(agent))tasks.push({id:branch+":"+agent+":"+code,agent,branch,level,title,detail,action})};
  let free:number|null=null,unit="phòng",overlap:number|null=null,pending:number|null=null,arrivals:number|null=null;
  if(local&&!stale){
   const demand=PRICE_ROOMS.map(r=>occupancy(b,branch,r,today));const valid=demand.filter(d=>d.capacity>0);
   free=valid.length?valid.reduce((n,d)=>n+Math.max(0,d.capacity-d.assigned-d.pending),0):null;unit="căn";
   const owns=b.orders.filter(o=>o.status!=="Đã hủy"&&orderBranch(o,b.rooms)===branch);
   pending=owns.filter(o=>o.stays.some(s=>!s.room&&s.start<=today&&s.end>today)).length;
   arrivals=owns.filter(o=>o.stays.some(s=>s.start===today)&&o.status==="Đã xác nhận").length;
   const rooms=new Set(b.rooms.filter(r=>r.kind==="internal"&&roomBranch(r)===branch).map(r=>r.id)),counts=new Map<string,number>();
   for(const o of b.orders)if(o.status!=="Đã hủy")for(const s of o.stays)if(rooms.has(s.room)&&s.start<=today&&today<s.end)counts.set(s.room,(counts.get(s.room)||0)+1);
   overlap=[...counts.values()].filter(v=>v>1).length;
   if(overlap)add("operations","overlap","urgent","Kiểm tra trùng căn hôm nay",overlap+" căn có nhiều lượt lưu trú cùng ngày; chưa tự di chuyển đơn.","Lịch");
   if(pending)add("operations","pending","review","Xếp đơn đến đang chờ",pending+" đơn chưa có căn, lưu trú hôm nay.","Lịch");
   if(arrivals)add("customer","arrivals","info","Chuẩn bị khách đến",arrivals+" đơn xác nhận bắt đầu hôm nay. Soạn hỗ trợ tại REM; chưa nhắn khách.","Lưu trú");
   if(m?.collect)add("finance","receivables","review","Đối chiếu công nợ khách","Dư hiện tại "+money(m.collect)+". Không tự thu tiền.","Thu tiền");
   if(m?.otaDueGross)add("finance","ota-due","review","Đối soát OTA","Gross chưa đối soát "+money(m.otaDueGross)+"; chưa phải tiền thực nhận.","Đối soát OTA");
   if(m?.missing)add("finance","missing","review","Kiểm tra chi phí còn thiếu",m.missing+" khoản căn/tháng thiếu tiền thuê; chưa kết luận lợi nhuận.","Chi phí");
   const target=targets[branch];if(m&&!target)add("revenue","goal","info","Thiết lập mục tiêu doanh thu tháng","Gross đã ghi "+money(m.gross)+". Bạn có thể đặt mục tiêu trong Cấu hình; chưa kết luận đạt hay thiếu.","Dashboard");if(m&&target&&m.gross<target)add("revenue","target","info","Theo dõi mục tiêu tháng","Gross đã ghi "+money(m.gross)+" / mục tiêu "+money(target)+". Mục tiêu không phải dự báo.","Dashboard");
  } else if(!local&&raw&&branch!=="vinhome"&&branch!=="phanthiet"){
   const r=raw.rows.filter(x=>x.unit==="phòng");if(r.length&&r.every(x=>x.free!==null))free=r.reduce((n,x)=>n+(x.free??0),0);
   const beds=raw.rows.filter(x=>x.unit==="giường");if(beds.length&&beds.every(x=>x.free!==null)){const n=beds.reduce((sum,x)=>sum+(x.free??0),0);if(n)add("sales","beds","info","Theo dõi giường Dorm còn trống",n+" giường theo dữ liệu PMS mới. Tách riêng phòng.","Giá OTA")}
  }
  if(free===null&&branch!=="vinhome"&&branch!=="phanthiet")add("operations","data","review","Chưa xác minh tồn phòng","Nguồn PMS thiếu hoặc cũ; không coi như trống.","Trung tâm điều hành");
  if(free!==null&&free>0)add("sales","vacant","info","Đánh giá cơ hội bán hôm nay",free+" "+unit+" còn theo PMS/đối chiếu nội bộ. Chưa xác nhận tồn OTA, không tự mở bán.","Giá OTA");
  if(raw?.rows.some(x=>x.stage>0&&x.free!==null&&x.free>0))add("sales","sellout","info","Kiểm tra đề xuất xả phòng","Nguồn manager có khung giảm giá; Autopilot hiện tại kiểm tra sàn và thực thi nếu được cấp quyền.","Giá OTA");
  if(branch==="vinhome"||branch==="phanthiet")add("operations","host","info","Xác nhận nguồn nhà Host","Không suy công suất từ tồn OTA hoặc tự mở bán.","Host");
  if(!local)add("finance","unlinked","info","Nguồn kế toán chưa đầy đủ","Chưa tính doanh thu thực nhận và lợi nhuận riêng khi chưa kết nối chứng từ.","Dashboard");
  if((branch==="rem"||branch==="refined"||branch==="benthanh"||branch==="hikari"))add("market","market","info","Kiểm tra nguồn thị trường","Chưa có xác minh giá public cùng ngày/hạng trong màn hình này. Dùng phân tích chuyên sâu để đánh giá nguồn; không tự gọi API.","Giá OTA");
  if(!current&&(branch==="rem"||branch==="refined"||branch==="benthanh"||branch==="hikari"))add("security","status","review","Chưa đọc được trạng thái hệ thống","Cần kiểm tra kết nối REM; không kết luận VPS hoặc OTA đã dừng.","Trung tâm điều hành");
  if(current){const h=server?.heartbeats?.find(x=>x.source===branch);if(h?.expected&&(h.offline||!h.health||now-Date.parse(h.seen_at)>900000))add("security","heartbeat","urgent","Kiểm tra tín hiệu đồng bộ","Tín hiệu PMS lỗi hoặc cũ; kiểm tra VPS/Noburi; không tự gửi lại giá.","Trung tâm điều hành");
   const e=server?.events?.find(x=>x.source===branch&&x.kind==="price");if(!e)add("ota","verification","review","Chưa thấy sự kiện xác minh giá gần đây","Không đồng nghĩa kênh lỗi; kiểm tra nhật ký giá hiện tại.","Giá OTA");
   const policy=server?.policies?.[branch];if(policy?.enabled&&policy.autoSend)add("ota","policy","info","Theo dõi Autopilot đang được cấp quyền","Đọc cấu hình hiện hữu; không tạo lệnh gửi trùng.","Giá OTA");
  }
  return {branch,name:businessNames[branch],gross:m?.gross??null,cash:m?.cash??null,cost:m?.cost??null,due:m?.collect??null,pending,free,freeUnit:unit,overlap,arrivals,source:local&&!stale?"PMS nội bộ":raw?"Lịch Noburi / manager":"Chưa có nguồn mới",tasks};
 });
 const level={urgent:0,review:1,info:2};
 const all=summaries.flatMap(s=>s.tasks).sort((a,b)=>level[a.level]-level[b.level]);
 return {summaries,tasks:all,current,live};
}
