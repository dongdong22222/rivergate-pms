import type {AiReply,Cell,PropertyKey} from "./model";
export function aiBatches(branch:PropertyKey,dates:string[],cells:Cell[]){
 const size=branch==="hikari"?10:dates.length||1;
 const batches:{from:string;to:string;cells:Cell[]}[]=[];
 for(let i=0;i<dates.length;i+=size){
  const days=dates.slice(i,i+size),set=new Set(days);
  batches.push({from:days[0],to:days[days.length-1],cells:cells.filter(c=>set.has(c.date))});
 }
 return batches;
}
export function mergeAi(parts:AiReply[],total:number):AiReply{
 if(!parts.length)throw Error("Chưa có kết quả AI.");
 const sources=new Map(parts.flatMap(p=>p.sources).map(s=>[s.url,s]));
 const suggestions=new Map(parts.flatMap(p=>p.suggestions).map(s=>[s.id,s]));
 return {suggestions:[...suggestions.values()],summary:(parts.length<total?"Đã hoàn thành "+parts.length+"/"+total+" khoảng; kết quả còn thiếu. ":"")+parts.map((p,i)=>total>1?"Đợt "+(i+1)+": "+p.summary:p.summary).join("\n"),sources:[...sources.values()],marketSearched:parts.some(p=>p.marketSearched),used:parts[parts.length-1].used};
}
