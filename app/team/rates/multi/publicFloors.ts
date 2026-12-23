import policy from "./publicFloors.json";
export const pricePolicy=policy;
export function bookingFloor(branch:string,room:string):number|null{
 const p=policy[branch as keyof typeof policy];
 return p?(p.floors as Record<string,number>)[room]??null:null;
}
export function bookingBaseFloor(branch:string,room:string):number|null{
 const p=policy[branch as keyof typeof policy],f=bookingFloor(branch,room);
 return p&&f!==null?Math.ceil(f/(p.bookingFactor*1.2839)):null;
}
export function expediaFloor(branch:string,room:string,factor:number):number|null{
 const base=bookingBaseFloor(branch,room);
 return base===null?null:Math.ceil(base*factor);
}
