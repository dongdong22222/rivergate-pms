// Demand planning windows, not a promise of increased demand or a statutory leave calendar.
// 2027 dates: https://en.baochinhphu.vn/viet-nam-announces-2027-public-holiday-schedule-111261012155048477.htm
export type Season={name:string;points:number;official:boolean;source?:string};
const official="https://en.baochinhphu.vn/viet-nam-announces-2027-public-holiday-schedule-111261012155048477.htm";
const annual=[
 ["12-24","12-25","Giáng sinh",10,false],["12-31","12-31","Countdown cuối năm",15,false],
 ["01-01","01-03","Tết Dương lịch (khung nhu cầu)",10,true],
 ["02-14","02-14","Valentine",5,false],["04-30","05-01","30/4 – 1/5",10,true],
 ["09-01","09-03","Quốc khánh (khung nhu cầu)",10,true],["03-08","03-08","Quốc tế Phụ nữ",5,false]
] as const;
const special=[
 ["2027-02-04","2027-02-10","Tết Nguyên đán 2027",15],
 ["2027-04-16","2027-04-18","Giỗ Tổ Hùng Vương 2027",10],
 ["2027-04-30","2027-05-03","30/4 – 1/5 năm 2027",10],
 ["2027-09-02","2027-09-05","Quốc khánh 2027",10],
 ["2027-11-24","2027-11-24","Ngày Văn hóa Việt Nam 2027",5]
] as const;
export function seasonFor(date:string):Season|null{
 const exact=special.find(([a,b])=>date>=a&&date<=b);
 if(exact)return {name:exact[2],points:exact[3],official:true,source:official};
 const mm=date.slice(5),generic=annual.find(([a,b])=>mm>=a&&mm<=b);
 return generic?{name:generic[2],points:generic[3],official:generic[4]}:null;
}
// Prefer protecting advance rates for known events, then respond to unsold inventory near arrival.
export function seasonalPoints(s:Season|null,lead:number,ratio:number|null){
 if(!s)return 0;
 if(ratio===null)return Math.min(5,s.points);
 if(lead<=1&&ratio<.3)return Math.min(5,s.points);
 if(lead<=3&&ratio<.5)return Math.min(10,s.points);
 return s.points;
}
