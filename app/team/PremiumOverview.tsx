"use client";
import {useMemo,useState,type ReactNode} from "react";
import type {State} from "./model";
import type {Snapshot} from "./dailyStats";
import {BRANCH_NAMES,type BranchView} from "./branches";
import {calculate,cost,profit,mayReport,range,series} from "./insights";
import {add} from "../schedule";
import {vnd} from "./ledger";
const fmt=(n:number)=>n.toLocaleString("vi-VN",{maximumFractionDigits:1});
const display=(n:number)=>Math.abs(n)>=1000000?<>{fmt(n/1000000)} <small>triệu ₫</small></>:vnd(n);
export default function PremiumOverview({state,d,branch,openReport}:{state:State;d:Snapshot;branch:BranchView;openReport:()=>void}){
 const [period,P]=useState<"7"|"14"|"month">("month");
 const allowed=mayReport(state.me);
 const result=useMemo(()=>{
  if(!allowed)return null;
  const bounds=period==="month"?range(state.today,"Tháng",state.today,false).current:{start:add(state.today,-(Number(period)-1)),end:add(state.today,1)};
  const report=calculate(state.board,bounds,false,true);
  return {report,bounds,points:series(report,"Tháng")};
 },[state.board,state.today,allowed,period]);
 const pct=d.count?Math.round(d.used*100/d.count):0;
 const Card=({label,value,foot,tone=""}:{label:string;value:ReactNode;foot:string;tone?:string})=><article className={"p36metric "+tone}><label>{label}</label><strong>{value}</strong><p>{foot}</p></article>;
 return <section className="p36overview">
  <div className="p36overviewHead"><div><h1>Tổng quan vận hành</h1><p>{BRANCH_NAMES[branch]} · {d.day.split("-").reverse().join("/")}</p></div>{allowed&&<button type="button" className="p36report" onClick={openReport}>Báo cáo chi tiết →</button>}</div>
  {result?<><div className="p36filter"><b>Tài chính toàn hệ thống</b><span>Đã ở · gồm chi phí ước tính theo hợp đồng</span><div>{[["7","7 ngày"],["14","14 ngày"],["month","Tháng này"]].map(([v,label])=><button key={v} aria-pressed={period===v} onClick={()=>P(v as typeof period)}>{label}</button>)}</div></div>
  <div className="p36kpis">
   <Card label="Doanh thu Gross" value={display(result.report.total.gross)} foot={result.report.orders+" đơn · chưa trừ hoa hồng OTA"} />
   <Card label="Chi phí vận hành" value={display(cost(result.report.total))} foot="Chi phí đã ghi và phần ước tính" tone="amber"/>
   <Card label="Lợi nhuận tạm tính" value={display(profit(result.report.total))} foot="Gross − chi phí ghi nhận" />
   <Card label="Công suất lịch đã chọn" value={d.percent} foot={d.used+" / "+d.count+" căn nội bộ · "+BRANCH_NAMES[branch]}/>
  </div>
  <div className="p36charts"><article><div className="p36chartHead"><div><h2>Doanh thu & chi phí</h2><p>Toàn hệ thống · {result.bounds.start.split("-").reverse().join("/")} – {add(result.bounds.end,-1).split("-").reverse().join("/")}</p></div><div className="p36legend"><span>Gross</span><span>Chi phí</span></div></div><div className="p36amount">{vnd(result.report.total.gross)}</div>
  <div className="p36graph" aria-label="Doanh thu và chi phí theo ngày">{(()=>{const max=Math.max(1,...result.points.map(([,x])=>Math.max(x.gross,cost(x))));return result.points.map(([label,x],i)=><div key={label} className="p36bars" tabIndex={0} aria-label={label+": "+vnd(x.gross)+" doanh thu; "+vnd(cost(x))+" chi phí"} title={label+": "+vnd(x.gross)+" Gross · "+vnd(cost(x))+" chi phí"}><i style={{height:100*x.gross/max+"%"}}/><i style={{height:100*cost(x)/max+"%"}}/>{(i%Math.max(1,Math.ceil(result.points.length/8))===0||i===result.points.length-1)&&<small>{label}</small>}</div>);})()}</div>
  {result.report.missing||result.report.provisional||result.report.review?<p className="p36warning">Có chi phí thiếu, ước tính hoặc chờ duyệt; kiểm tra báo cáo trước khi chốt.</p>:<p className="p36muted">Kết quả tạm tính, đối chiếu trong Báo cáo.</p>}</article>
  <article><div className="p36chartHead"><div><h2>Công suất phòng</h2><p>{BRANCH_NAMES[branch]} · {d.day.split("-").reverse().join("/")}</p></div></div><div className="p36occ"><div className="p36ring" style={{background:"conic-gradient(#208b76 "+pct+"%, #e7efeb 0)"}}><div><strong>{d.percent}</strong><small>Đã xếp căn</small></div></div><div><b>{d.used} căn</b><p>Đã xếp</p><b>{d.free.length} căn</b><p>Chưa xếp khách</p></div></div><div className="p36occFoot"><span>Còn có thể bán sau đơn chờ</span><b>{d.sellable} căn</b></div><div className="p36occFoot"><span>Chặng chờ xếp</span><b>{d.jobs.wait.length} đơn</b></div></article></div>
  </>:<div className="p36kpis"><Card label="Khách đến" value={d.jobs.in.length} foot="Theo lịch đang xem"/><Card label="Khách đi" value={d.jobs.out.length} foot="Theo lịch đang xem"/><Card label="Chờ xếp" value={d.jobs.wait.length} foot="Đơn chưa có căn"/><Card label="Công suất lịch" value={d.percent} foot={d.used+" / "+d.count+" căn nội bộ"}/></div>}
 </section>
}
