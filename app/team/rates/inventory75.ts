import {active} from "../../schedule";
import {roomBranch,orderBranch} from "../branches";
import type {Board} from "../model";
import type {PriceRoom,Demand} from "./priceModel";

// Actual occupied units take precedence over a reservation's original category.
export function remDemand(b:Board,kind:PriceRoom,day:string):Demand{
 const rooms=new Map(b.rooms.map(r=>[r.id,r]));
 const pool=b.rooms.filter(r=>r.kind==="internal"&&r.active&&!r.maintenance&&roomBranch(r)==="rem"&&r.type===kind);
 const used=new Set<string>(),keys=new Set<string>(),issues=new Set<string>();
 let pending=0,outside=0,ota=0;
 for(const o of b.orders){
  if(!active(o))continue;
  const owner=orderBranch(o,b.rooms);
  let counted=false;
  for(const s of o.stays){
   if(s.start>day||s.end<=day)continue;
   const u=rooms.get(s.room);
   const internal=u?.kind==="internal";
   const actual=internal?u.type:s.type;
   if(actual!==kind&&s.type!==kind)continue;
   if(o.noburi&&!o.branch){issues.add("Chưa rõ chủ đơn");continue}
   if(internal&&roomBranch(u)!==owner){issues.add("Sai chi nhánh");continue}
   if(owner!=="rem")continue;
   if(o.noburi&&s.type===kind){
    ota++;
    if(!counted){
     counted=true;
     const a=o.noburi;
     for(const k of [a.key&&"k"+a.key,a.id&&"i"+a.id,a.code&&"c"+a.channel+"|"+a.code].filter(Boolean).map(String)){
      if(keys.has(k))issues.add("Trùng đơn OTA");
      keys.add(k);
     }
    }
   }
   if(actual!==kind)continue;
   if(!s.room){pending++;continue}
   if(u?.kind==="external"){outside++;continue}
   if(!u||!internal||!u.active||u.maintenance){issues.add("Căn không khả dụng");continue}
   if(used.has(u.id))issues.add("Trùng căn");
   used.add(u.id);
  }
 }
 return {capacity:pool.length,assigned:used.size,pending,outside,ota75:ota,issue75:[...issues].join(", ")};
}
