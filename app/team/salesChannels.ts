export type SalesChannel = {name:string;color:string};
export const defaults:SalesChannel[] = [
 {name:"Booking",color:"#c9e2ff"},{name:"Agoda",color:"#a9efe9"},{name:"Expedia",color:"#105b3b"},
 {name:"Airbnb",color:"#ffd5e7"},{name:"Trip.com",color:"#d6dafa"},{name:"TikTok",color:"#bfe3ed"},
 {name:"Direct",color:"#e4d6ff"},{name:"Khách cũ",color:"#d3f2c1"},{name:"Sale",color:"#f4d9b9"},{name:"Host",color:"#ffe58b"}
];
export const channelKey=(s:string)=>s.trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/đ/g,"d").replace(/[^a-z0-9]/g,"");
const alias=(s:string)=>{
 const k=channelKey(s);
 if(/^(booking(com)?|bkg|bdc)\d*$/.test(k))return "booking";
 if(/^(expedia|epx|exp|epedia)(com|group|collect|hotelcollect|otacollect)?\d*$/.test(k))return "expedia";
 if(/^(agoda(com|collect)?)\d*$/.test(k))return "agoda";
 if(/^(airbnb|airb|aibnb|bnb)(com|collect)?\d*$/.test(k))return "airbnb";
 if(/^(host|canhost|nhahost|thuengoai)\d*$/.test(k))return "host";
 if(/^(direct|tructiep|walkin|khachle|khachtructiep)\d*$/.test(k))return "direct";
 return k;
};
export function channelList(settings:SalesChannel[]|undefined,sources:string[]=[]){
 const m=new Map(defaults.map(c=>[channelKey(c.name),c]));
 for(const c of settings||[])if(validChannel(c))m.set(channelKey(c.name),c);
 for(const name of sources)if(channelKey(name)&&!m.has(channelKey(name))&&!m.has(alias(name)))m.set(channelKey(name),{name,color:"#f4f7fa"});
 return [...m.values()];
}
function validChannel(x:unknown):x is SalesChannel {
 if(!x||typeof x!=="object")return false;
 const c=x as SalesChannel; return typeof c.name==="string"&&c.name===c.name.trim()&&c.name.length<=60&&!!channelKey(c.name)&&typeof c.color==="string"&&/^#[a-fA-F0-9]{6}$/.test(c.color);
}
export function validChannels(x:unknown):x is SalesChannel[]{
 return Array.isArray(x)&&x.length<=100&&x.every(validChannel)&&new Set(x.map(c=>channelKey(c.name))).size===x.length;
}
export function colorStyle(name:string,status:string,channels:SalesChannel[]){
 if(status==="Đã check-out")return {};
 const c=channels.find(c=>channelKey(c.name)===channelKey(name))||channels.find(c=>channelKey(c.name)===alias(name));
 if(!c||!validChannel(c))return {};
 const rgb=[1,3,5].map(i=>parseInt(c.color.slice(i,i+2),16));
 const linear=rgb.map(v=>v/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
 const lum=0.2126*linear[0]+0.7152*linear[1]+0.0722*linear[2];
 return {"--tint":c.color,"--edge":lum>.35?"#37736f":c.color,"--fg":lum>.179?"#132b32":"#ffffff"} as React.CSSProperties;
}
