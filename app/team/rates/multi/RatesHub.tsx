"use client";
import { useEffect, useState } from "react";
import Rates from "../Rates";
import MultiRates from "./MultiRates";
import QuickRemote from "../remote/QuickRemote";
import type { Board } from "../../model";
import type { Branch } from "../../branches";
import "./multi.css";
import "../control75.css";
const tabs = {
  rem: "REM Rivergate",
  refined: "Refined Saigon",
  benthanh: "Bến Thành Hideaway",
  hikari: "Hikari Bùi Viện",
  vinhome: "Vinhomes Central Park",
  phanthiet: "Novaworld Phan Thiết",
  quick: "Gửi nhanh VPS",
};
type Tab = keyof typeof tabs;
export default function RatesHub(props: {
  today: string;
  initialBranch: Branch;
  actor: string;
  board: Board;
}) {
  const key = "rem75c:tab:" + props.actor;
  const [mode, M] = useState<Tab>(() => {
    try {
      const k = sessionStorage.getItem(key);
      if (k && Object.hasOwn(tabs, k)) return k as Tab;
    } catch {}
    return props.initialBranch;
  });
  const [manual, S] = useState(false);
  useEffect(() => {
    try {
      sessionStorage.setItem(key, mode);
    } catch {}
  }, [mode, key]);
  function choose(k: Tab, m = false) {
    if (mode === k && manual === m) return;
    if (
      !confirm(
        "Chuyển màn hình sẽ dừng theo dõi giá của tab hiện tại. Hãy lưu các thay đổi trước. Tiếp tục?",
      )
    )
      return;
    S(m);
    M(k);
  }
  return (
    <>
      <nav className="v75nav" aria-label="Chi nhánh giá OTA">
        {(Object.keys(tabs) as Tab[]).map((k) => (
          <button key={k} aria-pressed={mode === k} onClick={() => choose(k)}>
            {tabs[k]}
          </button>
        ))}
      </nav>
      {mode === "rem" && (
        <div className="v75tools">
          <strong>REM Rivergate</strong>
          <button onClick={() => choose("rem", !manual)}>
            {manual ? "Về Autopilot REM" : "Mở bảng giá Noburi thủ công"}
          </button>
        </div>
      )}
      {mode === "quick" ? (
        <QuickRemote actor={props.actor} today={props.today} />
      ) : mode === "refined" || (mode === "rem" && !manual) ? (
        <Rates key={mode} {...props} initialBranch={mode} />
      ) : (
        <MultiRates
          key={mode}
          actor={props.actor}
          today={props.today}
          initial={mode}
        />
      )}
    </>
  );
}
