"use client";
import {rememberedChoice,rememberChoice} from "./navigationMemory";
import {Miso} from "./miso/Miso";
import PushSettings,{stopPushOnLogout} from "./push/PushSettings";
import ControlCenter from "./control/ControlCenter";
import Inbox from "./noburi/Inbox";
import PremiumNav from "./PremiumNav";
import PremiumOverview from "./PremiumOverview";
import TestTrash from "./TestTrash";
import ScheduleSync from "./noburi/ScheduleSync";
import {scan as scanRefined,autoKey,autoStatus} from "./noburi/fullBridge";
import RatesHub from "./rates/multi/RatesHub";
import AutoRevenue from "./rates/multi/AutoRevenue";
import RemotePanel from "./rates/remote/RemotePanel";
import {BRANCH_NAMES,scopedBoard,refinedSetup,crossOrder,nextOrderNo,type BranchView} from "./branches";
import "./rates/branches.css";
import {bridge} from "./noburi/chrome";
import { Ota } from "./smart/Ota";
import { useEffect, useState, useRef, useMemo } from "react";
import { db } from "../Access";
import HostDesk from "./HostDesk";
import Login from "./rem/Login";
import Center from "./alerts/Center";
import type { Notice } from "./alerts/rules";
import Planner from "./TeamPlanner";
import {checkCalendarRetry} from "./calendarSave";
import Operations from "./Operations";
import { operations, type Target, type Job } from "./dailyStats";
import Finance from "./Finance";
import { Transfers } from "./qr/TransferView";
import { waiting } from "./ledger";

import Properties from "./Properties";
import Dashboard from "./Dashboard";
import BusinessDashboard from "./BusinessDashboard";
import AgentCenter from "./agents/AgentCenter";
import { mayReport } from "./insights";
import { labels, roles, defaults, type State, type Member } from "./model";
import "./team.css";
import "./host.css";
import { Register } from "./stay/Register";
import type { Order } from "../schedule";
import { registration, detail, account } from "./stay/record";
import { Dock } from "./mobile/Dock";
import "./mobile/phone.css";
import "./premium36.css";
import Appearance,{useLook} from "./Appearance";
import "./studio71.css";
type Send = (p: Record<string, unknown>) => Promise<boolean>;
async function request(p: Record<string, unknown>) {
  const token = (await db().auth.getSession()).data.session?.access_token;
  if (!token) throw Error("Vui lòng đăng nhập.");
  const res = await fetch("/api/team", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(p),
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Kiểm tra kết nối.");
  return data;
}
function Members({ list, send }: { list: Member[]; send: Send }) {
  const [m, set] = useState<Member>({
    display_name: "",
    role: "staff",
    user_id: "",
    permissions: defaults.staff,
    enabled: true,
  });
  const [link, L] = useState(false);
  return (
    <div className="tmcols staffDesk">
      <section className="box">
        <h2>Nhân sự · {list.length}</h2>
        {list.map((x) => (
          <button
            className="person"
            aria-pressed={x.user_id === m.user_id}
            key={x.user_id}
            disabled={x.role === "admin"}
            onClick={() => set(x)}
          >
            {x.display_name} · {roles[x.role]}{" "}
            <b>{x.enabled ? "Đang mở" : "Đã khóa"}</b>
          </button>
        ))}
        <button
          onClick={() => {
            L(false);
            set({
              display_name: "",
              role: "staff",
              user_id: "",
              permissions: defaults.staff,
              enabled: true,
            });
          }}
        >
          ＋ Thêm tài khoản
        </button>
      </section>
      <form
        className="box"
        key={m.user_id}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (
            !m.user_id &&
            !link &&
            !confirm(
              "Bạn đã xác minh email này thuộc nhân viên? Tài khoản được kích hoạt ngay.",
            )
          )
            return;
          send({
            op: "member",
            name: m.display_name,
            role: m.role,
            rights: m.permissions.filter(
              (k) => k !== "expenses" || m.role === "accountant",
            ),
            enabled: m.enabled,
            id: m.user_id || f.get("uid"),
            email: f.get("email"),
            password: f.get("pw"),
          });
        }}
      >
        <h2>{m.user_id ? "Cập nhật quyền" : "Tạo tài khoản"}</h2>
        {!m.user_id && (
          <>
            <label>
              <input type="checkbox" checked={link} onChange={() => L(!link)} />{" "}
              Đã có tài khoản Supabase Auth
            </label>
            {link ? (
              <input
                required
                name="uid"
                placeholder="UID từ Authentication → Users"
              />
            ) : (
              <>
                <input
                  required
                  type="email"
                  name="email"
                  autoComplete="off"
                  placeholder="Email đã xác minh"
                />
                <input
                  required
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  name="pw"
                  placeholder="Mật khẩu từ 12 ký tự"
                />
              </>
            )}
          </>
        )}
        <input
          required
          value={m.display_name}
          placeholder="Họ tên"
          onChange={(e) => set({ ...m, display_name: e.target.value })}
        />
        <select
          value={m.role}
          onChange={(e) => {
            const role = e.target.value as Member["role"];
            set({ ...m, role, permissions: defaults[role] });
          }}
        >
          {(["staff", "ota", "accountant"] as const).map((k) => (
            <option key={k} value={k}>
              {roles[k]}
            </option>
          ))}
        </select>
        <p>
          Mọi thành viên đang mở đều xem được lịch, thông tin khách và giá bán.
          Đổi vai trò sẽ đặt lại quyền mặc định.
        </p>
        {Object.entries(labels)
          .filter(([k]) => k !== "expenses" || m.role === "accountant")
          .map(([k, label]) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={m.permissions.includes(k)}
                onChange={(e) =>
                  set({
                    ...m,
                    permissions: e.target.checked
                      ? [...m.permissions, k]
                      : m.permissions.filter((x) => x !== k),
                  })
                }
              />{" "}
              {label}
            </label>
          ))}
        <label>
          <input
            type="checkbox"
            checked={m.enabled}
            onChange={(e) => set({ ...m, enabled: e.target.checked })}
          />{" "}
          Cho phép truy cập PMS
        </label>
        <button className="go">Lưu tài khoản</button>
      </form>
    </div>
  );
}
function allowedTabs(me:Member):string[] {
  const admin=me.role==="admin";
  const can=(k:string)=>admin||(me.permissions.includes(k)&&(k!=="expenses"||me.role==="accountant"));
  return [
    "Lịch",
    admin && "Dashboard",
    admin && "AI Agents",
    admin && "Nhận đơn OTA",
    admin && "Giá OTA",
    "Tổng quan",
    can("status") && "Lưu trú",
    (can("host") || can("settle")) && "Host",
    can("collect") && "Thu tiền",
    can("collect") && "Phiếu chi",
    can("approve") && "Duyệt",
    can("approve") && "Sổ quỹ",
    (admin || (me.role === "accountant" && can("approve"))) && "Đối soát OTA",
    mayReport(me) && "Báo cáo",
    can("expenses") && "Căn hộ",
    can("expenses") && "Chi phí",
    admin && "Trung tâm điều hành",
    admin && "Thông báo điện thoại",
    admin && "Nhân sự",
    admin && "Quản lý đơn test",
    can("audit") && "Nhật ký",
  ].filter((t): t is string => !!t);
}
export default function Team() {
  const [compact, collapse] = useState(false);
  const [branchView,setBranchView]=useState<BranchView>("rem");
  const [state, S] = useState<State | null>(null),
    [busy, B] = useState(true),
    [msg, M] = useState(""),
    [stale, X] = useState(false),
    [tab, T] = useState("Lịch"),
    [order, O] = useState(""),
    [epoch, E] = useState(0);
  const look=useLook(state?.me.user_id||"");
  const [job, pick] = useState<Job>("in");
  const [selectedDay, chooseDay] = useState("");
  const [target, direct] = useState<Target | null>(null);
  const [fresh, observe] = useState<State | null>(null);
  const [jump, goTo] = useState<Notice | null>(null);
  const [visit, jumpKey] = useState(0);
  const navOwner=useRef("");
  const initialLoaded=useRef(false);
  const lock = useRef(false);
  const dragging = useRef(false);
  const calendarIdle = () => !!document.querySelector(".tm.pmsShell.calendar") &&
    !dragging.current &&
    !document.querySelector(".shade,dialog[open],[role=dialog],.tm .veil") &&
    !document.activeElement?.matches("input,textarea,select,[contenteditable=true]");
  useEffect(() => {
    const start = (e: DragEvent) => {
      if (e.target instanceof Element && e.target.closest(".rg.cal17")) dragging.current = true;
    };
    const end = () => { dragging.current = false; };
    document.addEventListener("dragstart", start, true);
    document.addEventListener("dragend", end, true);
    document.addEventListener("drop", end);
    return () => {
      document.removeEventListener("dragstart", start, true);
      document.removeEventListener("dragend", end, true);
      document.removeEventListener("drop", end);
    };
  }, []);
  useEffect(()=>{
    if(!state || navOwner.current!==state.me.user_id)return;
    if(allowedTabs(state.me).includes(tab))rememberChoice(state.me.user_id,"tab",tab);
    rememberChoice(state.me.user_id,"branchView",branchView);
  },[state?.me,tab,branchView]);
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);
  useEffect(() => {
    const root = menu.current;
    const selected = root?.querySelector<HTMLButtonElement>(
      '[aria-current="page"]',
    );
    if (root && selected && !compact) {
      const pos =
        selected.getBoundingClientRect().left -
        root.getBoundingClientRect().left;
      if (pos < 48 || pos + selected.offsetWidth > root.clientWidth)
        root.scrollLeft +=
          pos - root.clientWidth / 2 + selected.offsetWidth / 2;
    }
  }, [tab, compact, state?.me.user_id]);
  const awaiting = useMemo(() => {
    const sums = new Map<string, number>();
    for (const receipt of state?.board.receipts || [])
      if (waiting(receipt))
        sums.set(
          receipt.order,
          (sums.get(receipt.order) || 0) + receipt.amount,
        );
    return sums;
  }, [state?.board.receipts]);
  useEffect(() => {
    if (!msg.startsWith("Đã lưu ·") || stale) return;
    const id = window.setTimeout(() => M(""), 2500);
    return () => window.clearTimeout(id);
  }, [msg, stale]);
  async function load(p?: Record<string, unknown>, login?: FormData) {
    if (lock.current) return false;
    lock.current = true;
    B(true);
    M("");
    let saved = false;
    let committed = 0;
    try {
      if (login) {
        const { error } = await db().auth.signInWithPassword({
          email: String(login.get("email")).trim(),
          password: String(login.get("pw")),
        });
        if (error)
          throw Error("Không đăng nhập được. Kiểm tra email và mật khẩu.");
      }
      if (p) {
        let base = state;
        for (let attempt = 0; ; attempt++) {
          try {
            committed = (await request({ ...p, postDay: base?.today, rev: base?.rev })).rev;
            saved = true;
            break;
          } catch (e) {
            if (!["orders","salesChannels"].includes(String(p.op)) || !state || attempt >= 2 ||
                !(e instanceof Error) || !e.message.includes("vừa thay đổi")) throw e;
            const latest: State = await request({op:"read"});
            const conflict = p.op==="orders" ? checkCalendarRetry(state, latest, p.orders as Order[]) :
              latest.me.user_id!==state.me.user_id||latest.me.role!=="admin"||!latest.me.enabled||JSON.stringify(latest.board.salesChannels)!==JSON.stringify(state.board.salesChannels) ? "Cấu hình kênh vừa thay đổi. Mở lại để kiểm tra." : "";
            if (conflict) {
              observe(latest);
              throw Error(conflict);
            }
            // Retry only unchanged touched orders. The API validates against the current full board.
            base = latest;
          }
        }
      }
      if (!p || p.op === "member") E((x) => x + 1);
      const next: State = await request({ op: "read" });
      if (!next.board.payments || !next.board.closings || !next.board.hostPays)
        throw Error(
          "Hãy cập nhật cả app/api/team/route.ts lên V1.7C rồi tải lại.",
        );
      if (saved && next.rev !== committed && p?.op !== "orders") E((x) => x + 1);
      if(navOwner.current!==next.me.user_id){
        navOwner.current=next.me.user_id;
        T(rememberedChoice(next.me.user_id,"tab",allowedTabs(next.me),"Lịch"));
        setBranchView(rememberedChoice<BranchView>(next.me.user_id,"branchView",["rem","refined","all"],"rem"));
      }else if(!allowedTabs(next.me).includes(tab))T("Lịch");
      observe(null);
      S(next);
      X(false);

      if (
        saved &&
        p?.op === "orders" &&
        (next.me.role === "admin" || next.me.permissions.includes("status"))
      ) {
        const edited = new Set((p.orders as Order[]).map((o) => o.id));
        const changed = next.board.orders.find((o) => {
          if (!edited.has(o.id) || o.status !== "Đã check-in") return false;
          const before = state?.board.orders.find((old) => old.id === o.id);
          const r = registration(o, next.today);
          return (
            r.needs &&
            (before?.status !== "Đã check-in" ||
              (r.last?.rev === committed && r.triggered))
          );
        });
        if (changed) {
          const r = registration(changed, next.today),
            units = new Map(next.board.rooms.map((u) => [u.id, u]));
          M(
            "Đã lưu · " +
              r.title +
              " · " +
              (r.triggered ? detail(r, units) : account(r, units)),
          );
          return true;
        }
      }
      if (saved)
        M(
          (p?.op === "spend" || p?.op === "collect"
            ? "Đã gửi kế toán · Chờ duyệt"
            : "Đã lưu") +
            " · Bản " +
            committed,
        );
      return true;
    } catch (e) {
      const err = e instanceof Error ? e.message : "Kiểm tra kết nối";
      if (saved || err.includes("vừa thay đổi") || err.includes("quyền truy cập đã đổi")) X(true);
      M(
        (saved ? "Đã lưu, cần tải lại. " : p ? "Chưa xác nhận lưu. " : "") +
          err,
      );
      return false;
    } finally {
      initialLoaded.current=true;
      lock.current = false;
      B(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (!state) return;
    let live = true;
    let fetched = String(state.rev) + state.today,
      reading = false;
    async function ping() {
      if (lock.current) return;
      try {
        const v = await request({ op: "ping" });
        if (!live || lock.current) return;
        if (JSON.stringify(v.me) !== JSON.stringify(state?.me)) {
          location.reload();
          return;
        }
        const calendar = !!document.querySelector(".tm.pmsShell.calendar");
        if (calendar && !calendarIdle()) return;
        if (v.today !== state?.today || v.rev !== state?.rev) {
          if (!calendar) X(true);
          if (!reading && (calendar || fetched !== String(v.rev) + v.today)) {
            reading = true;
            try {
              const latest: State = await request({ op: "read" });
              if (!live || lock.current) return;
              if (JSON.stringify(latest.me) !== JSON.stringify(state?.me)) {
                location.reload();
                return;
              }
              fetched = String(latest.rev) + latest.today;
              if (calendarIdle()) {
                S(latest); observe(null); X(false);
              } else if (!document.querySelector(".tm.pmsShell.calendar")) observe(latest);
            } finally { reading = false; }
          }
        }
      } catch {
        if (live && !lock.current) {
          // A transient network failure must not discard the calendar or an open form.
          if (!dragging.current) M("Mất kết nối tạm thời. Giữ nguyên màn hình và sẽ thử lại.");
        }
      }
    }
    const t = setInterval(ping, 15000);
    window.addEventListener("focus", ping);
    return () => {
      live = false;
      clearInterval(t);
      window.removeEventListener("focus", ping);
    };
  }, [state]);
  // Independent of the active screen: submit only through the authenticated Admin REM tab.
  const otaActor=state?.me.role==="admin"&&state.me.enabled?state.me.user_id:"";
  useEffect(()=>{
    if(!otaActor)return;
    let ended=false,running=false;
    const tick=async()=>{
      if(ended||running||lock.current)return;
      running=true;
      let receipt="";
      try{
        const reply=await bridge(otaActor,"tick");
        if(ended||!reply.batch||!reply.receipt||!reply.state?.since)return;
        receipt=reply.receipt;
        const ping=await request({op:"ping"});
        if(ended||ping.me.user_id!==otaActor||ping.me.role!=="admin"||!ping.me.enabled)throw Error("Quyền Admin đã đổi.");
        const verified=await bridge(otaActor,"check",{receipt});
        if(ended||!verified.valid)return;
        const result=await request({op:"noburiChrome",rev:ping.rev,batch:reply.batch,since:reply.state.since});
        const s=result.stats;
        await bridge(otaActor,"done",{receipt,ok:true,added:s.added,review:s.review+s.invalid+s.unknown,changes:s.changed});
      }catch(e){
        if(receipt)try{await bridge(otaActor,"done",{receipt,ok:false,issue:e instanceof Error&&e.message.includes("vừa thay đổi")?"stale":"rem"})}catch{}
      }finally{running=false;}
    };
    void tick();
    const timer=setInterval(tick,15000);
    window.addEventListener("rem-ota-wake",tick);window.addEventListener("focus",tick);
    return()=>{ended=true;clearInterval(timer);window.removeEventListener("rem-ota-wake",tick);window.removeEventListener("focus",tick)};
  },[otaActor]);
  // No write to Noburi. Only an opted-in Admin browser checks for linked schedule changes.
  useEffect(()=>{
    if(!otaActor)return;
    let ended=false,running=false;
    const enabled=(branch:"rem"|"refined")=>localStorage.getItem(autoKey(otaActor,branch))==="1";
    const describe=(branch:"rem"|"refined",s:string)=>{try{localStorage.setItem(autoStatus(otaActor,branch),new Date().toLocaleString("vi-VN")+" · "+s)}catch{}};
    const tick=async()=>{
      if(ended||running||lock.current)return;
      try{if(!enabled("rem")&&!enabled("refined"))return}catch{return}
      running=true;
      try{
        for(const branch of ["rem","refined"] as const){
        if(!enabled(branch)||ended||lock.current)continue;
        try{
        const snapshot=await scanRefined(otaActor,branch);
        if(ended||!enabled(branch)||lock.current)return;
        const ping=await request({op:"ping"});
        if(ended||!enabled(branch)||ping.me.user_id!==otaActor||ping.me.role!=="admin"||!ping.me.enabled)return;
        const result=await request({op:branch==="rem"?"remFullSync":"refinedFullSync",rev:ping.rev,mode:"auto",snapshot});
        describe(branch,"Đã cập nhật "+result.count+" lịch · "+result.review+" cần kiểm tra");
        // The revision watcher refreshes the idle calendar without remounting it.
      }catch(e){if(!ended)describe(branch,e instanceof Error?e.message:"Chưa đồng bộ được")}
        }
      }catch{}
      finally{running=false}
    };
    const timer=setInterval(tick,300000);
    window.addEventListener("rem-refined-auto",tick);
    void tick();
    return()=>{ended=true;clearInterval(timer);window.removeEventListener("rem-refined-auto",tick)};
  },[otaActor]);
  const send: Send = async (p) => {
    if (lock.current || (stale && p.op !== "orders" && p.op !== "salesChannels")) return false;
    return load(p);
  };
  const logout = async () => {
    await stopPushOnLogout();
    await db().auth.signOut({ scope: "local" });
    location.reload();
  };
  const scoped=useMemo(()=>state?scopedBoard(state.board,branchView):null,[state,branchView]);
  const setup=useMemo(()=>state?refinedSetup(state.board.rooms):null,[state]);
  const overviewDay =
    tab === "Tổng quan" && selectedDay ? selectedDay : state?.today;
  const snapshot = useMemo(
    () =>
      state && overviewDay && (tab === "Lịch" || tab === "Tổng quan")
        ? operations(
            scopedBoard(state.board,branchView,false),
            overviewDay,
            awaiting,
            state.me.role === "admin" ||
              state.me.permissions.includes("settle"),
          )
        : null,
    [state, branchView, overviewDay, awaiting, tab],
  );
  useEffect(() => {
    if (tab === "Lịch" && target) direct(null);
  }, [tab, target]);
  const needCount = useMemo(() => {
    const v = fresh || state;
    if (!v || !(v.me.role === "admin" || v.me.permissions.includes("status")))
      return 0;
    return v.board.orders.filter(
      (o) => o.status === "Đã check-in" && registration(o, v.today).needs,
    ).length;
  }, [state, fresh]);
  if (!state && busy && !initialLoaded.current) return <main className="tm pmsShell"><div className="veil" role="status">Đang kết nối REM…</div></main>;
  if (!state)
    return (
      <Login
        busy={busy}
        message={msg}
        onLogin={(form) => void load(undefined, form)}
      />
    );
  const { me, board: b, rev } = state,
    admin = me.role === "admin",
    can = (k: string) =>
      admin ||
      (me.permissions.includes(k) &&
        (k !== "expenses" || me.role === "accountant"));
  const collect = (id: string) => {
    O(id);
    T("Thu tiền");
  };
  const openHost = () => {
    collapse(false);
    T("Host");
  };
  const openNotice = (n: Notice) => {
    if (lock.current) return false;
    if (stale && !fresh) {
      M("Cần tải bản mới trước khi mở thông báo.");
      return false;
    }
    if (
      (stale ||
        fresh ||
        ["Phiếu chi", "Sổ quỹ", "Thu tiền", "Duyệt"].includes(tab)) &&
      !confirm(
        "Mở thông báo sẽ bỏ nội dung chưa lưu trên màn hình này. Tiếp tục?",
      )
    )
      return false;
    if (fresh) {
      S(fresh);
      observe(null);
      X(false);
      M("");
      E((x) => x + 1);
    }
    goTo(n);
    jumpKey((x) => x + 1);
    collapse(false);
    O(n.order || "");
    if (n.tab === "Lịch") {setBranchView("all");direct({ day: n.day, order: n.order, room: n.room });}
    T(n.tab);
    return true;
  };
  const recordStay = (o: Order, done: boolean) =>
    send({ op: "registration", id: o.id, done });
  const chooseTab = (t: string) => {
    collapse(false);
    goTo(null);
    O("");
    if (t === "Tổng quan") {
      chooseDay("");
      pick("in");
    }
    if (t === "Lưu trú") {
      if (fresh && !lock.current) {
        S(fresh);
        observe(null);
        X(false);
        M("");
      }
      jumpKey((x) => x + 1);
    }
    T(t);
  };
  const tabs = allowedTabs(me);
  return (
    <>
      {rev>0&&<Miso key={me.user_id} orders={(fresh||state).board.orders} tab={tab} actor={me.user_id} motion={look.motion}/>}
    <main data-look={look.theme} data-motion={look.motion?"on":"off"} data-view={tab}
      className={
        "tm pmsShell " +
        (rev && tab === "Lịch" ? "calendar" : "moneyPage") +
        (compact ? " collapsed" : "") + (rev ? " premium36" : "")
      }
    >

      {rev > 0 && <PremiumNav tabs={tabs} active={tab} choose={chooseTab} name={me.display_name} role={roles[me.role]} logout={logout} needCount={needCount} pending={[...b.receipts,...b.payments].filter(waiting).length}/>}
      <header ref={menu} aria-label="Chức năng RiverGate">
        {rev > 0 && (
          <button
            className="toggle"
            title={compact ? "Mở menu" : "Thu menu"}
            aria-label={compact ? "Mở menu" : "Thu menu"}
            aria-expanded={!compact}
            onClick={() => collapse(!compact)}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path d="M1 4h16M1 9h16M1 14h16" />
            </svg>
          </button>
        )}
        <strong className="remNavBrand" aria-label="REM · RiverGate">
          <i aria-hidden="true" />
          <small>RiverGate</small>
        </strong>
        <div className="rmPageLabel">{tab}</div>
        {rev>0&&<Appearance look={look}/>}
        {rev > 0 && (
          <Center key={me.user_id} state={fresh || state} open={openNotice} />
        )}
        {rev > 0 &&
          tabs.map(
            (t) =>
              t && (
                <button
                  key={t}
                  data-p36nav
                  aria-current={tab === t ? "page" : undefined}
                  className={tab === t ? "go" : ""}
                  onClick={() => chooseTab(t)}
                >
                  {t}
                  {t === "Lưu trú" && needCount > 0 ? (
                    <b className="rdCount">{needCount}</b>
                  ) : null}
                  {t === "Duyệt"
                    ? " · " +
                      [...b.receipts, ...b.payments].filter(waiting).length
                    : ""}
                </button>
              ),
          )}
        <span>
          {me.display_name} · {roles[me.role]}
        </span>
        <button
          className="rmSync"
          onClick={() => {
            if (confirm("Tải lại và bỏ các thay đổi chưa lưu?"))
              location.reload();
          }}
        >
          ↻ Bản {rev}
        </button>
        <button onClick={logout}>Đăng xuất</button>
      </header>
      {rev > 0 && (
        <Dock
          tabs={tabs}
          active={tab}
          choose={chooseTab}
          logout={logout}
          name={me.display_name}
          count={needCount}
          pending={[...b.receipts, ...b.payments].filter(waiting).length}
        />
      )}
      {busy && <div className="veil">Đang xử lý…</div>}
      {(msg || stale) && (
        <div
          className="notice"
          data-tip={!stale && msg.startsWith("Đã lưu ·")}
          role={!stale && msg.startsWith("Đã lưu ·") ? "status" : "alert"}
        >
          {msg}{" "}
          {stale && "Có bản mới. Ghi lại phần đang sửa trước khi tải lại."}{" "}
          <button onClick={() => (stale ? location.reload() : M(""))}>
            {stale ? "Tải lại" : "Đóng"}
          </button>
        </div>
      )}
      {!!rev&&admin&&<RemotePanel key={state.me.user_id} actor={state.me.user_id} show={tab==="Giá OTA"}/>}
      {!rev ? (
        <section className="box">
          <h2>Khởi tạo dữ liệu nhóm</h2>
          {admin && state.snapshot ? (
            <>
              <p>
                Sao chép một lần từ bản Supabase mới nhất. Từ đây lịch nhóm và
                trang cũ hoạt động riêng.
              </p>
              <button
                className="go"
                onClick={() =>
                  confirm(
                    "Dùng bản " +
                      state.snapshot +
                      " làm dữ liệu đầu tiên cho nhóm?",
                  ) && send({ op: "init", snapshot: state.snapshot })
                }
              >
                Khởi tạo từ bản {state.snapshot}
              </button>
            </>
          ) : (
            <p>Cần Admin sao lưu tại trang cũ và khởi tạo nhóm.</p>
          )}
        </section>
      ) : (
        <Transfers
          key={epoch}
          rev={rev}
          blocked={stale || busy}
          preview={(qr) => request({ op: "previewQR", rev, ...qr })}
        >
          <div className="stage">
            {["Lịch","Tổng quan"].includes(tab)&&<div className="branchBar">
              <div className="branchTabs" aria-label="Chọn chi nhánh">{(["rem","refined","all"] as const).map(v=><button key={v} disabled={busy||stale} aria-pressed={v===branchView} onClick={()=>{
                if(v===branchView)return;
                if(document.querySelector(".shade,dialog[open],[role=dialog]")){M("Đóng cửa sổ đang sửa trước khi chuyển chi nhánh.");return;}
                setBranchView(v);direct(null);goTo(null);jumpKey(x=>x+1);
              }}>{BRANCH_NAMES[v]}</button>)}</div>
              <span>{scoped!.rooms.filter(r=>r.kind==="internal").length} căn nội bộ{branchView==="all"?" · Đối chiếu chung":""}</span>
              {branchView==="refined"&&<span>2PN / 3PN bán OTA, xếp Host · Kho Host dùng chung</span>}
              {tab==="Tổng quan"&&<span>Báo cáo tài chính chung giữ nguyên.</span>}
              {admin&&setup&&!setup.ready&&<button className="branchSetup" disabled={busy||stale||!!setup.issues.length} onClick={()=>confirm("Bổ sung "+setup.missing.length+" mã căn Refined còn thiếu? Giữ mọi booking, mã căn và dữ liệu cũ.")&&void send({op:"branchSetup",confirm:true})}>Xác nhận danh mục Refined ({7-setup.missing.length}/7)</button>}
            </div>}
            {["Lịch","Tổng quan","Nhận đơn OTA"].includes(tab)&&admin&&setup?.issues.length? <div className="branchWarning">{setup.issues.join(" · ")}. Chưa nhập tự động cho tới khi đối chiếu.</div>:null}
            {admin&&<AutoRevenue actor={state.me.user_id} show={tab==="Giá OTA"}/>}
            {tab==="Giá OTA"&&admin&&<RatesHub actor={state.me.user_id} board={state.board} today={state.today} initialBranch={branchView==="refined"?"refined":"rem"}/>}

            {tab === "Nhận đơn OTA" && admin && <><ScheduleSync branch="rem" actor={state.me.user_id} board={state.board} today={state.today} disabled={busy||stale} send={send}/><ScheduleSync branch="refined" actor={state.me.user_id} board={state.board} today={state.today} disabled={busy||stale} send={send}/></>}
            {tab === "Nhận đơn OTA" && admin && <Inbox actor={state.me.user_id} orders={b.orders} today={state.today} disabled={busy||stale} send={send} calendar={()=>{setBranchView("refined");chooseTab("Lịch")}}/>}
            {tab === "Đối soát OTA" &&
              (admin || (me.role === "accountant" && can("approve"))) && (
                <Ota
                  orders={b.orders}
                  save={(id, done) => send({ op: "otaReceipt", id, done })}
                />
              )}
            {tab === "Lưu trú" && can("status") && (
              <Register
                key={visit}
                orders={b.orders}
                rooms={b.rooms}
                today={state.today}
                focus={jump?.tab === "Lưu trú" ? jump.order : undefined}
                save={recordStay}
                open={(o) => {
                  collapse(false);
                  setBranchView("all");
                  direct({ day: state.today, order: o.id });
                  jumpKey((x) => x + 1);
                  T("Lịch");
                }}
              />
            )}
            {tab === "Tổng quan" && snapshot && <PremiumOverview state={state} d={snapshot} branch={branchView} openReport={()=>chooseTab("Báo cáo")}/>}
            {tab === "Tổng quan" && snapshot && (
              <Operations
                key={snapshot.day}
                today={state.today}
                d={snapshot}
                job={job}
                pick={pick}
                chooseDay={chooseDay}
                openHost={openHost}
                collect={can("collect") ? collect : undefined}
                printed={
                  can("booking") || can("status")
                    ? (o) => {
                        void send({
                          op: "orders",
                          orders: [{ ...b.orders.find(x=>x.id===o.id)!, printed: true }],
                        });
                      }
                    : undefined
                }
                view={(next) => {
                  direct(next);
                  T("Lịch");
                }}
              />
            )}
            {tab === "Lịch" && snapshot && (
              <Planner
                branchView={branchView}
                recordStay={recordStay}
                salesChannels={b.salesChannels}
                saveChannels={(channels)=>send({op:"salesChannels",channels})}
                unavailable={stale || busy}
                arrange={(query, plan) =>
                  branchView==="all"?Promise.resolve(false):send({
                    op: "smartPlan",
                    branch:branchView,
                    query,
                    target: plan.target,
                    moves: plan.changes,
                    confirm: true,
                  })
                }
                key={branchView+":"+visit}
                nextOrderId={nextOrderNo(b.orders,b.orderHighWater||0)}
                allowSmart={branchView!=="all"}
                snapshot={snapshot}
                overview={(k) => {
                  chooseDay("");
                  pick(k);
                  collapse(false);
                  T("Tổng quan");
                }}
                target={target}
                admin={admin}
                can={can}
                rooms={scoped!.rooms}
                orders={scoped!.orders}
                hosts={b.hosts}
                openHost={openHost}
                pending={awaiting}
                today={state.today}
                collect={collect}
                commit={async (next,rentals) => {
                  const previous = new Map(scoped!.orders.map((o) => [o.id, o]));
                  const keys = new Set(next.map((o) => o.id));
                  if (
                    keys.size !== next.length ||
                    scoped!.orders.some((o) => !keys.has(o.id))
                  )
                    return false;
                  const changes = next.filter((o) => {
                    const old = previous.get(o.id);
                    return (
                      old !== o &&
                      (!old || JSON.stringify(old) !== JSON.stringify(o))
                    );
                  });
                  if (!changes.length) return true;
                  if(branchView!=="all"&&changes.some(o=>{
                    const old=b.orders.find(x=>x.id===o.id);return !!o.branchProjection || (old&&crossOrder(old,b.rooms));
                  })){M("Đơn có chặng giao chi nhánh. Mở Tất cả chi nhánh để sửa đầy đủ.");return false;}
                  return send({ op: "orders", orders: changes, rentals,branch:branchView==="all"?undefined:branchView });
                }}
              />
            )}
            {tab === "Host" && (can("host") || can("settle")) && (
              <HostDesk
                key={visit}
                initialOrder={jump?.tab === "Host" ? jump.order : undefined}
                state={state}
                send={send}
                manage={can("host")}
                settle={can("settle")}
              />
            )}
            {tab === "Nhân sự" && admin && (
              <Members list={state.members} send={send} />
            )}
            {((["Thu tiền", "Phiếu chi"].includes(tab) && can("collect")) ||
              (["Duyệt", "Sổ quỹ"].includes(tab) && can("approve"))) && (
              <Finance
                key={tab + visit}
                focus={jump?.tab === tab ? jump : undefined}
                tab={tab}
                state={state}
                send={send}
                initial={order}
                proof={async (id, out) =>
                  (await request({ op: "proof", rev, id, out })).image
                }
              />
            )}
            {tab === "AI Agents" && admin && <AgentCenter key={me.user_id} state={state} go={(t,branch)=>{if((t==="Lịch"||t==="Tổng quan")&&(branch==="rem"||branch==="refined"))setBranchView(branch);chooseTab(t)}} stale={stale}/>}
            {tab === "Dashboard" && admin && <BusinessDashboard state={state} go={chooseTab} stale={stale}/>}
            {tab === "Báo cáo" && mayReport(me) && <Dashboard state={state} />}
            {(tab === "Chi phí" || tab === "Căn hộ") && can("expenses") && (
              <Properties
                key={tab + visit}
                focus={jump?.tab === tab ? jump : undefined}
                state={state}
                send={send}
                costs={tab === "Chi phí"}
              />
            )}
            {tab === "Trung tâm điều hành" && admin && <ControlCenter go={chooseTab}/>}
            {tab === "Thông báo điện thoại" && admin && <PushSettings key={me.user_id}/>}
            {tab === "Quản lý đơn test" && admin && <TestTrash state={state} disabled={busy||stale} send={send}/>}
            {tab === "Nhật ký" && can("audit") && (
              <section className="box auditDesk">
                <h2>
                  Nhật ký hoạt động <small>80 thao tác gần nhất</small>
                </h2>
                {state.logs.map((l) => (
                  <p key={l.rev}>
                    <b>#{l.rev}</b>
                    <time>
                      {new Date(l.at).toLocaleString("vi-VN", {
                        timeZone: "Asia/Ho_Chi_Minh",
                      })}
                    </time>
                    <span>
                      {state.members.find((m) => m.user_id === l.actor)
                        ?.display_name || l.actor}
                    </span>
                    <strong>
                      {{
                        host: "Thêm căn Host",
                        editHost: "Chỉnh thông tin Host",
                        payHost: "Ghi trả Host",
                        voidHost: "Hủy phiếu trả Host",
                        orders: "Cập nhật booking",
                        smartPlan: "Tối ưu xếp căn",
                        registration: "Đánh dấu ĐKLT",
                        otaReceipt: "Đối soát tiền OTA",
                        init: "Khởi tạo dữ liệu",
                        member: "Cập nhật tài khoản",
                        account: "Thêm tài khoản thu",
                        receiveQR: "Cập nhật QR nhận tiền khách",
                        lease: "Cập nhật căn hộ",
                        monthly: "Tạo kỳ chi phí",
                        bill: "Ghi chi phí theo căn",
                        collect: "Gửi phiếu thu",
                        spend: "Gửi phiếu chi",
                        review: "Xử lý phiếu thu",
                        reviewSpend: "Xử lý phiếu chi",
                        close: "Chốt ngày",
                        reopen: "Mở lại ngày",
                      }[l.action] || l.action}
                    </strong>
                  </p>
                ))}
              </section>
            )}
          </div>
        </Transfers>
      )}
    </main></>
  );
}
