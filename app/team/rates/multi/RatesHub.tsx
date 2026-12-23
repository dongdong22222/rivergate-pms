"use client";
import {useEffect,useState} from "react";
import {rememberedChoice,rememberChoice} from "../../navigationMemory";
import Rates from "../Rates";
import MultiRates from "./MultiRates";
import type {Board} from "../../model";
import type {Branch} from "../../branches";
import "./multi.css";
export default function RatesHub(props:{today:string;initialBranch:Branch;actor:string;board:Board}){
 const [mode,M]=useState(()=>rememberedChoice(props.actor,"ratesMode",["legacy","multi"],"legacy"));
 useEffect(()=>{rememberChoice(props.actor,"ratesMode",mode)},[props.actor,mode]);
 return <><div className="m40hub" aria-label="Nhóm quản lý giá OTA"><button aria-pressed={mode==="legacy"} onClick={()=>mode!=="legacy"&&confirm("Đóng bảng giá đa cơ sở? Bản nháp chưa gửi sẽ mất.")&&M("legacy")}>REM / Refined</button><button aria-pressed={mode==="multi"} onClick={()=>mode!=="multi"&&M("multi")}>Bến Thành · Vinhomes · Phan Thiết · Hikari</button></div>{mode==="legacy"?<Rates {...props}/>:<MultiRates today={props.today} actor={props.actor} initial="benthanh"/>}</>
}
