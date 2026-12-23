// Only UI preferences, scoped to the verified user and the browser tab.
export function rememberedChoice<T extends string>(actor:string,field:string,allowed:readonly T[],fallback:T):T {
 try {
  const v=sessionStorage.getItem("rem47-nav:"+actor+":"+field);
  return allowed.find(x=>x===v)??fallback;
 } catch {return fallback;}
}
export function rememberChoice(actor:string,field:string,value:string) {
 try {sessionStorage.setItem("rem47-nav:"+actor+":"+field,value)} catch {}
}
