import type {Unit} from "../schedule";
export type RentalDraft={id:string;hostId:string;hostName:string;newHost:boolean;code:string;type:string};
export const rentalUnit=(r:RentalDraft):Unit=>({id:r.id,code:r.code,kind:"external",hostId:r.hostId,type:r.type,active:true});
export const rentalId=(s:unknown):s is string=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
