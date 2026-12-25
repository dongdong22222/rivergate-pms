import type {Board,Room} from "./model";
import type {Order,Stay,Unit} from "../schedule";

export type Branch="rem"|"refined";
export type BranchView=Branch|"all";
export const BRANCH_NAMES:Record<BranchView,string>={rem:"REM",refined:"Refined Saigon",all:"Tất cả chi nhánh"};
export const REFINED_ROOMS=[
 {code:"B12.24",type:"Studio"},{code:"B11.17",type:"Studio"},{code:"B12.25",type:"Studio"},
 {code:"B5.47",type:"Studio sofa"},{code:"B12.29",type:"Studio sofa"},{code:"B19.12",type:"Studio sofa"},{code:"B19.13",type:"Studio sofa"}
] as const;
export function normCode(s:string){
 const raw=String(s||"").trim().toUpperCase();
 const dotted=raw.match(/^([AB])0*(\d{1,3})[ .-]0*(\d{1,3})$/);
 if(dotted)return dotted[1]+Number(dotted[2])+String(Number(dotted[3])).padStart(2,"0");
 const compact=raw.match(/^([AB])(\d{3,6})$/);
 if(compact)return compact[1]+Number(compact[2].slice(0,-2))+compact[2].slice(-2);
 return raw.replace(/[^A-Z0-9]/g,"");
}
const specs=new Map(REFINED_ROOMS.map(r=>[normCode(r.code),r]));
export function roomBranch(r:Unit|undefined):Branch{return r?.kind==="internal"&&specs.has(normCode(r.code))?"refined":"rem";}
export const isBranch=(v:unknown):v is Branch=>v==="rem"||v==="refined";
export function orderBranch(o:Order,rooms:Unit[]):Branch{
 // V6.5: new REM/Refined imports have an explicit owner. Legacy Noburi imports were Refined only.
 if(isBranch(o.branch))return o.branch;
 if(o.noburi)return "refined";
 const assigned=o.stays.filter(s=>s.room).map(s=>rooms.find(r=>r.id===s.room)).filter(r=>r?.kind==="internal");
 return assigned.length>0&&assigned.every(r=>r&&roomBranch(r)==="refined")?"refined":"rem";
}
export function stayBranch(s:Stay,o:Order,rooms:Unit[]):Branch{
 const r=s.room?rooms.find(r=>r.id===s.room):undefined;
 return r?.kind==="internal"?roomBranch(r):orderBranch(o,rooms);
}
export function crossOrder(o:Order,rooms:Unit[]){
 const owner=orderBranch(o,rooms);return o.stays.some(s=>stayBranch(s,o,rooms)!==owner);
}
// Host units are shared inventory. Other-branch Host stays are visible in the
// calendar as read-only occupancy, never as another reservation in the queue.
export function scopedBoard(b:Board,view:BranchView,showSharedOccupancy=true):Board{
 if(view==="all")return b;
 const rooms=b.rooms.filter(r=>r.kind==="external"||roomBranch(r)===view);
 const shared=new Set(rooms.filter(r=>r.kind==="external").map(r=>r.id));
 const orders=b.orders.flatMap((o):Order[]=>{
   const owner=orderBranch(o,b.rooms);
   const own=o.stays.filter(s=>stayBranch(s,o,b.rooms)===view);
   const other=showSharedOccupancy&&owner!==view?o.stays.filter(s=>shared.has(s.room)):[];
   const stays=[...own,...other];
   if(!stays.length)return [];
   if(!own.length)return [{...o,locked:true,branchProjection:true,sharedHostBlock:owner,stays}];
   return stays.length!==o.stays.length||crossOrder(o,b.rooms)||other.length?[{...o,locked:true,branchProjection:true,stays}]:[o];
 });
 return {...b,rooms,orders};
}
export function refinedSetup(rooms:Room[]){
 const missing:typeof REFINED_ROOMS[number][]=[];const issues:string[]=[];
 for(const s of REFINED_ROOMS){
  const matches=rooms.filter(r=>normCode(r.code)===normCode(s.code));
  if(!matches.length){missing.push(s);continue}
  if(matches.length!==1||matches[0].kind!=="internal"||matches[0].type!==s.type)
   issues.push(s.code+" · trùng mã hoặc khác loại/phân loại căn");
 }
 return {missing,issues,ready:!missing.length&&!issues.length};
}
export function nextOrderNo(orders:Order[],reserved=0){
 return "RG"+String(1+orders.reduce((n,o)=>Math.max(n,Number(o.id.match(/^RG(\d+)$/)?.[1])||0),Math.max(orders.length,reserved))).padStart(5,"0");
}
