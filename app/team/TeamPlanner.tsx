"use client";
import { relocated, type Query, type Proposal } from "./smart/engine";
import { Smart, Spark } from "./smart/Smart";
import {
  type Managed,
  mode,
  ota,
  forNew,
  payLabel,
  sourceKey,
  received,
  dueGuest,
} from "./smart/payment";
import {
  useCallback,
  useState,
  useRef,
  useMemo,
  useLayoutEffect,
  useEffect,
  type DragEvent,
} from "react";
import {
  type Unit,
  type Order,
  type Stay,
  uid,
  add,
  nights,
  kinds,
  active,
  empty,
  validate,
  overlap,
} from "../schedule";
import "../planner.css";
import { Mark } from "./stay/Register";
import { registration } from "./stay/record";
import { Confirmation } from "./stay/Confirmation";
import ChannelSettings from "./ChannelSettings";
import HostRentalFields from "./HostRentalFields";
import {rentalUnit,type RentalDraft} from "./hostRental";
import {channelList,colorStyle,type SalesChannel} from "./salesChannels";
import {
  indexSchedule,
  inventory,
  Lanes,
  weekday,
  date,
  cash,
  norm,
  statuses,
  stayTone,
  StayFlag,
  categories,
} from "./CalendarGrid";
import "./timeline.css";
import "./calendar77.css";
import {orderBranch,roomBranch,type BranchView} from "./branches";
import {Pick77} from "./Pick77";
import { TodayStrip } from "./Operations";
import type { Snapshot, Job, Target } from "./dailyStats";
const sizes = [7, 14, 31];
function settings() {
  const defaults = {
    count: typeof window !== "undefined" && window.innerWidth <= 850 ? 7 : 14,
    width: 0,
    dense: true,
    details: false,
  };
  try {
    const v = JSON.parse(localStorage.getItem("rvg.calendar.v17b") || "{}");
    return {
      count: sizes.includes(v.count) ? Number(v.count) : defaults.count,
      width:
        Number.isInteger(v.width) && v.width >= 28 && v.width <= 480
          ? Number(v.width)
          : 0,
      dense: v.dense !== false,
      details: v.details === true,
    };
  } catch {
    return defaults;
  }
}
const weekFormat = new Intl.DateTimeFormat("vi-VN", {
  weekday: "short",
  timeZone: "UTC",
});
export default function Planner({
  nextOrderId,
  branchView="rem",
  allowSmart=true,
  availableKinds=kinds,
  arrange,
  unavailable,
  recordStay,
  snapshot,
  overview,
  target,
  can,
  admin,
  pending,
  today,
  collect,
  openHost,
  rooms,
  hosts,
  orders,
  commit,
  salesChannels,
  saveChannels,
}: {
  nextOrderId?: string;
  branchView?:BranchView;
  allowSmart?: boolean;
  availableKinds?: string[];
  arrange: (query: Query, plan: Proposal) => Promise<boolean>;
  unavailable: boolean;
  recordStay: (o: Order, done: boolean) => Promise<boolean>;
  snapshot: Snapshot;
  overview: (k: Job) => void;
  target: Target | null;
  can: (k: string) => boolean;
  admin: boolean;
  pending: Map<string, number>;
  today: string;
  collect: (id: string) => void;
  openHost: () => void;
  rooms: Unit[];
  hosts: { id: string; name: string }[];
  orders: Order[];
  commit: (o: Order[], rentals?:RentalDraft[]) => Promise<boolean>;
  salesChannels?: SalesChannel[];
  saveChannels: (v:SalesChannel[])=>Promise<boolean>;
}) {
  const [rentals,setRentals]=useState<RentalDraft[]>([]);
  const [channelOpen,setChannelOpen]=useState(false);
  const channels=useMemo(()=>channelList(salesChannels,orders.map(o=>o.source)),[salesChannels,orders]);
  const [smart, showSmart] = useState<Query | null>(null);
  const [initial] = useState(settings);
  const [jump] = useState(target);
  const firstDay = jump?.day || today;
  const [showStats, displayStats] = useState(() => {
    try {
      const v = localStorage.getItem("rvg.today.18a");
      return v === null ? window.innerWidth > 850 : v === "1";
    } catch {
      return false;
    }
  });
  function switchStats(next: boolean) {
    displayStats(next);
    try {
      localStorage.setItem("rvg.today.18a", next ? "1" : "0");
    } catch {}
  }
  useLayoutEffect(() => {
    if (!jump?.room) return;
    const frame = requestAnimationFrame(() => {
      const root = board.current,
        el = document.getElementById("unit-" + jump.room);
      if (el && root) {
        root.scrollTop +=
          el.getBoundingClientRect().top -
          root.getBoundingClientRect().top -
          root.clientHeight / 2;
        el.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [jump]);
  const [countDays, span] = useState(initial.count),
    [width, Z] = useState(initial.width),
    [dense, setDense] = useState(initial.dense),
    [details, setDetails] = useState(initial.details);
  const [hide, setHide] = useState(
    () => typeof window !== "undefined" && window.innerWidth <= 850,
  );
  const [viewport, measure] = useState(0);
  const board = useRef<HTMLDivElement>(null),
    hint = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [legend, help] = useState(false);
  const pendingFor = (id: string) => pending.get(id) || 0;
  useLayoutEffect(() => {
    const root = board.current;
    if (!root) return;
    const resize = () => measure(root.clientWidth);
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(
        "rvg.calendar.v17b",
        JSON.stringify({ count: countDays, width, dense, details }),
      );
    } catch {}
  }, [width, countDays, dense, details]);
  const label = viewport < 580 ? 74 : viewport < 960 ? 91 : 110;
  const fit = Math.max(
    viewport < 580 ? (countDays === 7 ? 33 : 44) : 28,
    Math.floor(((viewport - label - 1) / countDays) * 64) / 64,
  );
  const zoom = width || fit;
  const [focus, selectDay] = useState(firstDay),
    [kind, choose] = useState(""),
    [start, move] = useState(firstDay),
    [wide, W] = useState(false),
    [q, Q] = useState(""),
    [fold, F] = useState<string[]>([]);
  const [quick, K] = useState<Order | null>(null);
  const [edit, E] = useState<Managed | null>(() =>
      jump?.order ? orders.find((b) => b.id === jump.order) || null : null,
    ),
    [error, X] = useState(""),
    [undo, U] = useState<{before:Order; after:Order}[][]>([]),
    [tab, T] = useState("Chờ xếp");
  const [until, D] = useState(add(firstDay, 1));
  const setStart = (d: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < "1900-01-01" || d > "2199-12-31")
      return;
    move(d);
    selectDay(d);
    D(add(d, 1));
    if (board.current) board.current.scrollLeft = 0;
  };
  const days = useMemo(
    () => Array.from({ length: countDays }, (_, i) => add(start, i)),
    [countDays, start],
  );
  const end = add(start, countDays);
  const data = useMemo(
    () => indexSchedule(rooms, orders, hosts),
    [rooms, orders, hosts],
  );
  const availability = useMemo(
    () => inventory(data, start, countDays),
    [data, start, countDays],
  );
  const { pool, all } = data;
  const room = (id: string) => data.units.get(id) || (rentals.find(r=>r.id===id)?rentalUnit(rentals.find(r=>r.id===id)!):undefined);
  const host = (r?: Unit) => data.partners.get(r?.hostId || "") || rentals.find(x=>x.hostId===r?.hostId)?.hostName || "";
  const term = norm(q);
  const scoped = useMemo(
    () =>
      data.all.filter(
        ({ s, b }) =>
          !b.sharedHostBlock && (!kind ||
            (kind === "Căn Host"
              ? data.units.get(s.room)?.kind === "external"
              : (data.units.get(s.room)?.type??s.type) === kind)) &&
          (!term || data.text.get(b.id)?.includes(term)),
      ),
    [data, kind, term],
  );
  const stats = useMemo(() => {
    const waiting = new Set<string>();
    let debt = 0,
      arrivals = 0,
      exits = 0;
    for (const { s, b } of scoped) {
      if (!s.room) waiting.add(b.id);
      if (s.start === focus) arrivals++;
      if (s.end === focus) exits++;
      if (s.cost) debt += s.cost - s.sent;
    }
    return { waiting: waiting.size, debt, arrivals, exits };
  }, [focus, scoped]);
  const open = useCallback((b: Order) => {
    if(b.sharedHostBlock){X("Căn Host đang giữ cho chi nhánh "+(b.sharedHostBlock==="rem"?"REM":"Refined Saigon")+". Chuyển chi nhánh để xem đơn.");return;}
    if(b.branchProjection){X("Đơn giao chi nhánh. Mở Tất cả chi nhánh để xem và sửa.");return;}
    if (hint.current) hint.current.hidden = true;
    X("");
    setRentals([]);
    E(b);
  }, []);
  const tone = (d: string) =>
    [
      d === today ? "now" : "",
      d === focus ? "picked" : "",
      ["T7", "CN"].includes(weekday(d)) ? "weekend" : "",
    ].join(" ");
  function resize(n: number) {
    span(n);
    Z(0);
    if (nights(start, focus) >= n) move(focus);
    if (board.current) board.current.scrollLeft = 0;
  }
  const centerDay = useRef<number | null>(null);
  function zoomTo(next: number) {
    const target = board.current;
    if (next === width) return;
    if (target) {
      const i = days.indexOf(focus),
        relative = (i + 0.5) * zoom - target.scrollLeft;
      centerDay.current =
        relative >= 0 && relative < viewport - label
          ? i + 0.5
          : (target.scrollLeft + (viewport - label) / 2) / zoom;
    }
    Z(next);
  }
  useLayoutEffect(() => {
    if (centerDay.current !== null && board.current) {
      board.current.scrollLeft = Math.max(
        0,
        centerDay.current * zoom - (viewport - label) / 2,
      );
      centerDay.current = null;
    }
  }, [zoom, width, viewport, label]);
  useEffect(() => {
    function hotkey(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.isComposing
      )
        return;
      if (edit || smart) return;
      if (e.key === "Escape") {
        if (quick) K(null);
        else if (legend) help(false);
        else if (wide) W(false);
        else if (q) Q("");
        else setHide(true);
        return;
      }
      if (
        quick ||
        (e.target instanceof HTMLElement &&
          e.target.closest("input,textarea,select,[contenteditable]"))
      )
        return;
      if (e.key === "/") {
        e.preventDefault();
        search.current?.focus();
        search.current?.select();
      }
    }
    window.addEventListener("keydown", hotkey);
    return () => window.removeEventListener("keydown", hotkey);
  }, [edit, quick, legend, wide, q, smart]);
  function create() {
    const s = {
      line: 1,
      id: uid(),
      type: availableKinds.includes(kind) ? kind : availableKinds[0],
      start: focus,
      end: add(focus, 1),
      room: "",
      cost: 0,
      sent: 0,
    };
    open({
      name: "",
      phone: "",
      guests: 1,
      id: nextOrderId || "RG" + String(orders.length + 1).padStart(5, "0"),
      source: "Booking",
      gross: 0,
      paid: 0,
      printed: false,
      locked: false,
      status: statuses[1],
      note: "",
      arrival: "",
      stays: [s],
    });
  }
  async function apply(next: Order[]) {
    if (
      next.some(
        (b) =>
          pendingFor(b.id) > 0 &&
          (!active(b) || b.paid + pendingFor(b.id) > b.gross),
      )
    )
      return X(
        "Đang chờ kế toán duyệt. Không thể hủy hoặc giảm tiền dưới mức đã gửi.",
      );
    const used=rentals.filter(r=>next.some(o=>o.stays.some(s=>s.room===r.id))).map(r=>({...r,newHost:!hosts.some(h=>h.id===r.hostId)}));
    const msg = validate(next.filter(o=>!o.branchProjection), [...rooms,...used.map(rentalUnit)]);
    if (msg) return X(msg);
    if (!(await commit(next,used)))
      return X("Chưa lưu. Kiểm tra thông báo phía trên.");
    const changes = orders.flatMap(before => {
      const after = next.find(o => o.id === before.id);
      return after && JSON.stringify(before) !== JSON.stringify(after) ? [{before,after}] : [];
    });
    if (changes.length) U(old => [...old.slice(-9), changes]);
    if (edit && !orders.some((o) => o.id === edit.id)) {
      choose("");
      T("Chờ xếp");
      setHide(false);
      Q("");
      toggleDay({ ["Chờ xếp" + edit.stays[0].start]: true });
    }
    E(null);
    setRentals([]);
    X("");
  }
  function fits77(o:Order,u:Unit,s:Stay){
    if(u.kind==="external")return u.type===s.type;
    if(u.kind!=="internal" || !kinds.includes(u.type))return false;
    const prev=orders.find(v=>v.id===o.id);
    if(prev?.noburi&&!prev.branch&&u.type!==s.type)return false;
    const branch=prev?orderBranch(prev,rooms):branchView==="all"?"rem":branchView;
    return roomBranch(u)===branch;
  }
  function drop(id: string, target: Unit) {
    const a = data.byStay.get(id);
    if (!can("assign")) return;
    if (!target.active || target.maintenance) return X("Căn không hoạt động hoặc đang bảo trì.");
    if (!a || a.s.room === target.id) return;
    const { b, s } = a;
    if (b.locked || s.sent) return X("Đơn đã khóa hoặc đã trả Host.");
    if(!fits77(b,target,s))return X(target.kind==="external"?"Căn Host cần cùng hạng.":b.noburi&&!b.branch?"Cần xác định chi nhánh của đơn Noburi trước khi đổi hạng.":"Chỉ xếp căn trong cùng chi nhánh.");
    const hits = (data.byRoom.get(target.id) || []).filter((x) =>
      overlap(s, x.s),
    );
    const hit = hits[0];
    if (
      hit &&
      (hits.length > 1 ||
        !s.room ||
        hit.b.locked ||
        hit.s.cost ||
        s.cost ||
        target.kind === "external")
    )
      return X(
        "Không thể đổi chỗ. Chọn căn trống hoặc hai chặng nội bộ chưa khóa.",
      );
    const source=room(s.room);
    if(hit&&(!source||!source.active||source.maintenance||hit.s.sent||!fits77(hit.b,source,hit.s)))return X("Căn hoán đổi không khả dụng hoặc khác chi nhánh.");
    if (target.kind === "external" || s.cost) {
      open({
        ...b,
        stays: b.stays.map((t) =>
          t.id === id ? { ...empty(t), room: target.id } : t,
        ),
      });
      return;
    }
    const moves=[b.name+" · đặt "+s.type+" → "+target.code+" ("+target.type+")"];
    if(hit&&source)moves.push(hit.b.name+" · đặt "+hit.s.type+" → "+source.code+" ("+source.type+")");
    if((hit||s.type!==target.type)&&!confirm(moves.join("\n")+"\nGiữ hạng đặt, giá và ngày ở. Xác nhận căn phù hợp với đoàn khách?"))return;
    apply(
      orders.map((o) =>
        o !== b && o !== hit?.b
          ? o
          : {
              ...o,
              stays: o.stays.map((t) =>
                t.id === id
                  ? { ...t, room: target.id }
                  : t.id === hit?.s.id
                    ? { ...t, room: s.room }
                    : t,
              ),
            },
      ),
    );
  }
  const original = edit ? orders.find((o) => o.id === edit.id) : undefined;
  const blocked = !!original?.locked && !!edit?.locked;
  function amend(p: Partial<Managed>) {
    if (edit) {
      if (p.source !== undefined && (!original || mode(original))) {
        if (
          !sourceKey(edit.source) ||
          sourceKey(edit.source) !== sourceKey(p.source)
        )
          p.collectBy = forNew(p.source);
      }
      E({ ...edit, ...p });
    }
  }
  function change(s: Stay, p: Partial<Stay>) {
    if (edit)
      amend({
        stays: edit.stays.map((t) => (t.id === s.id ? { ...t, ...p } : t)),
      });
  }
  function split(s: Stay) {
    if (!edit) return;
    const d = prompt("Ngày chuyển căn (YYYY-MM-DD)", add(s.start, 1));
    if (!d) return;
    if (
      !/^\d{4}-\d\d-\d\d$/.test(d) ||
      !Number.isFinite(Date.parse(d)) ||
      add(d, 0) !== d ||
      d <= s.start ||
      d >= s.end
    )
      return X("Ngày chuyển phải nằm giữa ngày đến và ngày đi.");
    amend({
      stays: edit.stays.flatMap((t) =>
        t.id === s.id
          ? [
              { ...t, end: d },
              { ...empty(t), id: uid(), start: d },
            ]
          : [t],
      ),
    });
  }
  const filters = [
    "Chờ xếp",
    "Tất cả",
    "Khách đến",
    "Khách đi",
    "Còn thu",
    "Nợ Host",
    "Tìm căn trống",
  ];
  const [expanded, toggleDay] = useState<Record<string, boolean>>({});
  const [limit, more] = useState(60);
  const tray = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (tray.current) tray.current.scrollTop = 0;
  }, [tab, term, kind, focus]);
  const panel = !hide && (tab !== "Chờ xếp" || stats.waiting > 0);
  const { groupsByDay, dates } = useMemo(() => {
    const groupsByDay = new Map<string, typeof scoped>();
    if (panel && tab !== "Tìm căn trống")
      for (const item of scoped) {
        const { b, s } = item;
        if (
          (tab === "Chờ xếp" && s.room) ||
          (tab === "Khách đến" && s.start !== focus) ||
          (tab === "Khách đi" && s.end !== focus) ||
          (tab === "Còn thu" && !dueGuest(b)) ||
          (tab === "Nợ Host" && s.cost <= s.sent)
        )
          continue;
        const key = tab === "Khách đi" ? s.end : s.start;
        if (!groupsByDay.has(key)) groupsByDay.set(key, []);
        groupsByDay.get(key)!.push(item);
      }
    const dates = [...groupsByDay.keys()].sort();
    return { groupsByDay, dates };
  }, [panel, tab, focus, scoped]);
  const nearest = dates.find((d) => d >= focus) ?? dates.at(-1);
  const ordered = useMemo(() => {
    const index = nearest ? dates.indexOf(nearest) : 0;
    return index > 0 && dates.length > 15
      ? [...dates.slice(index), ...dates.slice(0, index).reverse()]
      : dates;
  }, [dates, nearest]);
  const available = useMemo(
    () =>
      !panel || tab !== "Tìm căn trống"
        ? []
        : data.pool.filter(
            (r) =>
              (r.kind === "internal" || (r.kind === "external" && kind === "Căn Host")) &&
              (!kind || kind === r.type || (kind === "Căn Host" && r.kind === "external")) &&
              norm(r.code).includes(term) &&
              !data.byRoom
                .get(r.id)
                ?.some(({ s }) => s.start < until && focus < s.end),
          ),
    [data, panel, tab, kind, term, until, focus],
  );
  const locate = (id: string, d = focus) => {
    const unit = room(id);
    const g = unit?.kind === "external" ? "Căn Host" : unit?.type;
    F(fold.filter((x) => x !== g));
    const next = d < start || d >= end ? d : start;
    if (next !== start) setStart(d);
    else {
      selectDay(d);
      if (d !== focus) D(add(d, 1));
    }
    if (window.innerWidth <= 850) setHide(true);
    requestAnimationFrame(() => {
      const root = board.current,
        el = document.getElementById("unit-" + id);
      if (!root) return;
      root.scrollLeft = Math.max(
        0,
        nights(next, d) * zoom - (root.clientWidth - label - zoom) / 2,
      );
      if (el) {
        root.scrollTop +=
          el.getBoundingClientRect().top -
          root.getBoundingClientRect().top -
          root.clientHeight / 2;
        el.focus({ preventScroll: true });
      }
    });
  };
  function startSmart(fromTray = false) {
    if(!allowSmart)return X("Chọn REM hoặc Refined Saigon để xếp thông minh.");
    const d = focus < today ? today : focus;
    const chosen = fromTray && until > d ? until : add(d, 4);
    if (hint.current) hint.current.hidden = true;
    showSmart({
      method: "find",
      type: availableKinds.includes(kind) ? kind : availableKinds[0],
      start: d,
      end: chosen,
      waiting: "",
    });
  }
  const grid = {
    gridTemplateColumns: label + "px repeat(" + countDays + "," + zoom + "px)",
  };
  const dropTarget = useRef<HTMLElement | null>(null);
  function clearTarget() {
    dropTarget.current?.removeAttribute("data-hover");
    dropTarget.current = null;
  }
  function onTarget(e: DragEvent<HTMLDivElement>) {
    const el = (e.target as HTMLElement).closest<HTMLElement>(".unit");
    if (el !== dropTarget.current) {
      clearTarget();
      if (el) {
        dropTarget.current = el;
        el.dataset.hover = "1";
      }
    }
    if (el) e.preventDefault();
  }
  function place(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    clearTarget();
    if (!can("assign")) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>(".unit");
    const target = room(el?.dataset.room || "");
    if (!target || !el) return;
    const id = e.dataTransfer.getData("text/plain");
    if (!id.startsWith("end:")) return drop(id, target);
    const a = data.byStay.get(id.slice(4));
    if (!a || a.b.locked || a.s.sent || a.s.room !== target.id) return;
    const day = Math.round(
      (e.clientX - el.getBoundingClientRect().left - label) / zoom,
    );
    if (day <= 0) return X("Kéo điểm cuối vào vùng ngày trên lịch.");
    const until = add(start, Math.min(countDays, day));
    if (until <= a.s.start) return X("Ngày đi phải sau ngày đến.");
    if (until === a.s.end) return;
    open({
      ...a.b,
      stays: a.b.stays.map((t) => (t === a.s ? { ...t, end: until } : t)),
    });
  }
  const hideHint = () => {
    if (hint.current) hint.current.hidden = true;
  };
  function peek(el: HTMLElement) {
    const tip = hint.current;
    if (!tip || !window.matchMedia("(hover: hover)").matches) return;
    const item = data.byStay.get(el.dataset.stay || "");
    if (!item) return;
    const { b, s } = item;
    tip.textContent = [
      b.name + "  ·  " + b.id,
      (room(s.room)&&room(s.room)?.type!==s.type?"Đặt "+s.type+" → ở "+room(s.room)?.type+" · ":"")+room(s.room)?.code +
        (room(s.room)?.kind === "external" ? " · Host" : "") +
        "  ·  " +
        b.status +
        "  ·  " +
        (b.printed ? "Đã in" : "Chưa in"),
      date(s.start) +
        " → " +
        date(s.end) +
        "  ·  " +
        nights(s.start, s.end) +
        " đêm" +
        (b.arrival ? "  ·  " + b.arrival : ""),
      b.source +
        "  ·  " +
        cash(b.gross) +
        "  ·  " +
        payLabel(b, pendingFor(b.id)),
      pendingFor(b.id) ? "Chờ duyệt " + cash(pendingFor(b.id)) : "",
      b.note,
    ]
      .filter(Boolean)
      .join("\n");
    tip.hidden = false;
    const rect = el.getBoundingClientRect();
    tip.style.left =
      Math.max(
        8,
        Math.min(
          window.innerWidth - tip.offsetWidth - 10,
          Math.max(label + 10, rect.left),
        ),
      ) + "px";
    tip.style.top =
      (rect.bottom + tip.offsetHeight + 12 < window.innerHeight
        ? rect.bottom + 7
        : Math.max(4, rect.top - tip.offsetHeight - 7)) + "px";
  }
  const restore = (
    <button
      className="undoBtn"
      disabled={!undo.length || unavailable}
      onClick={async () => {
        const last = undo.at(-1);
        if (!last) return;
        const changes = new Map(last.map(pair => [pair.before.id,pair]));
        if (last.some(({after}) => JSON.stringify(orders.find(o=>o.id===after.id), (k,v)=>k==="localAssignment"?undefined:v) !== JSON.stringify(after,(k,v)=>k==="localAssignment"?undefined:v))) {
          X("Đơn đã thay đổi sau khi xếp. Không thể hoàn tác an toàn.");
          return;
        }
        if (await commit(orders.map(o=>changes.get(o.id)?.before || o))) {
          U(old=>old.slice(0, -1));
          X("");
        }
      }}
    >
      ↶ Hoàn tác
    </button>
  );
  const helpButton = (
    <button
      className="calHelp"
      aria-expanded={legend}
      aria-label="Chú thích và phím tắt"
      title="Chú thích và phím tắt"
      onClick={() => help(!legend)}
    >
      ?
    </button>
  );
  return (
    <div
      className={
        "rg cal17 " +
        (dense ? "dense " : "") +
        (details ? "" : "summary ") +
        (wide ? "max" : "")
      }
    >
      {channelOpen && admin && <ChannelSettings initial={channels} close={()=>setChannelOpen(false)} save={saveChannels} busy={unavailable}/> }
      {smart && (
        <Smart
          initial={smart}
          today={today}
          orders={orders}
          rooms={rooms}
          disabled={unavailable}
          save={async (q, plan) => {
            const ok = await arrange(q, plan);
            if (ok) {
              const next = relocated(orders, plan.changes);
              const changes = orders.flatMap((before,i) => next[i] !== before ? [{before,after:next[i]}] : []);
              if (changes.length) U(old=>[...old.slice(-9),changes]);
              X("");
            }
            return ok;
          }}
          close={() => showSmart(null)}
          locate={(id, day) => {
            Q("");
            choose("");
            setHide(true);
            locate(id, day);
          }}
        />
      )}
      <div className="strip">
        <div className="tools">
          <button
            className="primary newOrder"
            disabled={!can("booking")}
            onClick={create}
          >
            ＋ Booking
          </button>
          {admin && <button type="button" onClick={()=>setChannelOpen(true)} title="Tùy chỉnh màu và thêm kênh bán">⚙ Kênh bán & màu</button>}
          <div className="periodGroup" aria-label="Số ngày hiển thị">
            {sizes.map((n) => (
              <button
                key={n}
                aria-pressed={countDays === n}
                onClick={() => resize(n)}
              >
                {n} ngày
              </button>
            ))}
          </div>
          <div className="navBlock">
            <div className="calNav">
              <button
                aria-label="Kỳ trước"
                title={"Lùi " + countDays + " ngày"}
                onClick={() => setStart(add(start, -countDays))}
              >
                ‹
              </button>
              <button onClick={() => setStart(today)}>Hôm nay</button>
              <input
                type="date"
                min="1900-01-01"
                max="2199-12-31"
                aria-label="Đầu lịch"
                value={start}
                onChange={(e) => {
                  if (e.target.value) setStart(e.target.value);
                }}
              />
              <button
                aria-label="Kỳ sau"
                title={"Tiến " + countDays + " ngày"}
                onClick={() => setStart(add(start, countDays))}
              >
                ›
              </button>
            </div>
            <div className="calZoom">
              <button
                aria-label="Thu nhỏ cột ngày"
                title="Thu nhỏ cột ngày"
                disabled={zoom <= 28}
                onClick={() => zoomTo(Math.max(28, Math.round(zoom / 1.25)))}
              >
                −
              </button>
              <button
                title="Vừa chiều ngang"
                aria-label="Vừa chiều ngang"
                onClick={() => zoomTo(0)}
              >
                {width ? width + "px" : "Tự vừa"}
              </button>
              <button
                aria-label="Phóng to cột ngày"
                title="Phóng to cột ngày"
                disabled={zoom >= 480}
                onClick={() => zoomTo(Math.min(480, Math.round(zoom * 1.25)))}
              >
                +
              </button>
            </div>
          </div>
          <div className={"calSearch" + (q ? " hasText" : "")}>
            <svg
              width="16"
              height="16"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <circle cx="8" cy="8" r="5.7" />
              <path d="M12 12l5.5 5.5" />
            </svg>
            <input
              ref={search}
              type="search"
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  e.preventDefault();
                  Q("");
                  e.currentTarget.blur();
                  setHide(true);
                }
              }}
              title="Nhấn / để tìm nhanh"
              aria-label="Tìm đơn"
              placeholder={
                !hide && tab === "Tìm căn trống"
                  ? "Lọc mã căn trống"
                  : "Tên, mã đơn, căn, SĐT"
              }
              value={q}
              onChange={(e) => {
                Q(e.target.value);
                more(60);
                if (e.target.value && (hide || tab !== "Tìm căn trống")) {
                  T("Tất cả");
                  setHide(false);
                }
              }}
            />
            {!q && <kbd>/</kbd>}
          </div>
          {restore}
          <button
            className="screenBtn"
            onClick={() => W(!wide)}
            title={wide ? "Thu nhỏ (Esc)" : "Toàn màn hình"}
            aria-label={wide ? "Thu nhỏ" : "Toàn màn hình"}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            >
              <path
                d={
                  wide
                    ? "M7 2v5H2M13 2v5h5M7 18v-5H2M13 18v-5h5"
                    : "M2 7V2h5M13 2h5v5M2 13v5h5M13 18h5v-5"
                }
              />
            </svg>
          </button>
          {helpButton}
        </div>
        <div className="tools filters">
          {!showStats && (
            <button
              type="button"
              className="opExpand"
              aria-label="Mở thống kê hôm nay"
              title="Mở thống kê hôm nay"
              onClick={() => switchStats(true)}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 16 16"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M1 14V8h3v6zM6 14V2h3v12zM11 14V5h3v9z" />
              </svg>{" "}
              Thống kê
            </button>
          )}
          <select
            value={kind}
            aria-label="Loại căn"
            onChange={(e) => {
              if (e.target.value === "Căn Host" && tab === "Tìm căn trống")
                setHide(true);
              choose(e.target.value);
              F([]);
              if (board.current) board.current.scrollTop = 0;
            }}
          >
            <option value="">Tất cả loại căn</option>
            {categories.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          {can("assign") && (
            <button
              type="button"
              className="smEntry"
              aria-label="Tối ưu xếp căn"
              onClick={() => startSmart()}
            >
              <Spark />
              Tối ưu
            </button>
          )}
          <button
            className="focusDate"
            onClick={() => {
              T("Khách đến");
              setHide(false);
            }}
          >
            {focus === today ? "Hôm nay" : weekday(focus)} · {date(focus)}
          </button>
          <div className="actions77" role="group" aria-label="Nghiệp vụ trên lịch">
          {filters
            .filter((t) => t !== "Nợ Host" || can("settle"))
            .map((t) => (
              <button
                key={t}
                className={t === tab && panel ? "primary" : ""}
                onClick={() => {
                  setHide(t === tab && panel);
                  more(60);
                  if (t === "Tìm căn trống") {
                    Q("");
                    if (kind === "Căn Host") choose("");
                  }
                  T(t);
                }}
              >
                {t === "Khách đến"
                  ? "Nhận căn"
                  : t === "Khách đi"
                    ? "Trả căn"
                    : t}
                {t === "Khách đến"
                  ? " · " + stats.arrivals
                  : t === "Khách đi"
                    ? " · " + stats.exits
                    : t === "Chờ xếp"
                      ? " · " + stats.waiting
                      : t === "Nợ Host"
                        ? " · " + cash(stats.debt)
                        : ""}
              </button>
            ))}
          </div><div className="calExtras">
            {restore}
            {helpButton}
            <button onClick={() => setDetails(!details)} aria-pressed={details}>
              {details ? "Gọn tồn" : "Tồn từng loại"}
            </button>
            <button onClick={() => setDense(!dense)}>
              {dense ? "Dòng rộng" : "Dòng gọn"}
            </button>
          </div>
        </div>
      </div>
      {showStats && (
        <TodayStrip
          d={snapshot}
          pick={overview}
          hide={() => switchStats(false)}
        />
      )}
      {legend && (
        <div className="calLegend">
          {channels.map(c=><span key={c.name} data-rg-tone="other" style={colorStyle(c.name,"",channels)}>{c.name}</span>)}
          <span data-rg-tone="out">Đã check-out</span>
          <small>✓ Đã check-in · ? Chưa xác nhận · ! Cần xử lý</small>
          <small>
            Chấm cam còn thu hoặc chờ duyệt · Xanh lá đã đủ · Xanh dương OTA thu
            · Tồn âm màu tím
          </small>
          <small>
            Nhấn / để tìm. Kéo sang căn khác hạng vẫn giữ giá và hạng đã đặt. Dấu ⇄ cho biết căn đã đổi hạng. Kéo mép phải để đổi
            ngày đi. Nhấp phải để mở thao tác nhanh.
          </small>
        </div>
      )}
      {!edit && error && (
        <p role="alert">
          {error}
          <button onClick={() => X("")}>Đóng</button>
        </p>
      )}
      <div className="workspace" onDragEnd={clearTarget}>
        {panel && (
          <aside className={"queue " + (tab === "Chờ xếp" ? "initial" : "")}>
            <div className="qhead">
              <strong>
                {tab === "Khách đến"
                  ? "Nhận căn"
                  : tab === "Khách đi"
                    ? "Trả căn"
                    : tab}
                {["Khách đến", "Khách đi"].includes(tab)
                  ? " · " + date(focus)
                  : ""}
              </strong>
              <button aria-label="Đóng danh sách" onClick={() => setHide(true)}>
                ×
              </button>
            </div>
            <div className="tray" ref={tray}>
              {tab === "Nợ Host" && can("settle") && (
                <button className="hostShortcut" onClick={openHost}>
                  Đối chiếu và trả Host →
                </button>
              )}
              {tab === "Tìm căn trống" ? (
                <>
                  <label>
                    Nhận phòng
                    <input
                      aria-label="Ngày nhận tìm căn"
                      type="date"
                      value={focus}
                      onChange={(e) => {
                        if (e.target.value) setStart(e.target.value);
                      }}
                    />
                  </label>
                  <label>
                    Trả phòng
                    <input
                      aria-label="Ngày trả tìm căn"
                      type="date"
                      min={add(focus, 1)}
                      value={until}
                      onChange={(e) => D(e.target.value)}
                    />
                  </label>
                  {can("assign") && (
                    <button
                      type="button"
                      className="smEntry"
                      onClick={() => startSmart(true)}
                    >
                      <Spark />
                      Tìm phương án xếp căn
                    </button>
                  )}
                  {until <= focus ? (
                    "Chọn ngày trả sau ngày nhận"
                  ) : (
                    <>
                      <p>
                        {available.length} căn nội bộ · {nights(focus, until)}{" "}
                        đêm
                      </p>
                      {available.map((r) => (
                        <button
                          className="freeRoom"
                          key={r.id}
                          onClick={() => locate(r.id)}
                        >
                          {r.code} · {r.type} ↗
                        </button>
                      ))}
                    </>
                  )}
                  <small>
                    Chỉ xét lịch đã xếp. Tồn trên lịch đã trừ cả đơn chờ. Xóa
                    tìm kiếm để xem mọi mã căn.
                  </small>
                </>
              ) : (
                <>
                  {!dates.length && (
                    <p className="queueEmpty">Không có chặng phù hợp.</p>
                  )}
                  {ordered.slice(0, limit).map((d) => {
                    const list = groupsByDay.get(d)!;
                    const key = tab + d;
                    const expandedDay = expanded[key] ?? d === nearest;
                    const count = new Set(list.map((x) => x.b.id)).size;
                    return (
                      <div className="qday" key={key}>
                        <button
                          className="daybtn"
                          aria-expanded={expandedDay}
                          onClick={() =>
                            toggleDay({ ...expanded, [key]: !expandedDay })
                          }
                        >
                          <strong>
                            {d === today
                              ? "Hôm nay"
                              : weekFormat.format(new Date(d))}{" "}
                            · {date(d)}/{d.slice(2, 4)}
                          </strong>
                          <small>{count} đơn</small>
                          {expandedDay ? "⌃" : "⌄"}
                        </button>
                        {expandedDay &&
                          [...list]
                            .sort((a, b) =>
                              (a.b.arrival || "99").localeCompare(
                                b.b.arrival || "99",
                              ),
                            )
                            .map(({ b, s }) => (
                              <div className="qwrap" key={s.id}>
                                <button
                                  className="qcard"
                                  data-rg-tone={stayTone(b, room(s.room))}
                                  style={colorStyle(b.source,b.status,channels)}
                                  draggable={
                                    !b.locked && !s.sent && can("assign")
                                  }
                                  onDragStart={(e) =>
                                    e.dataTransfer.setData("text/plain", s.id)
                                  }
                                  onClick={() => open(b)}
                                >
                                  <div>
                                    <strong>
                                      <StayFlag status={b.status} />
                                      {b.name}
                                    </strong>
                                    <small>{b.arrival || "—"}</small>
                                  </div>
                                  <div>
                                    <span>
                                      {s.type} · #{s.line}
                                    </span>
                                    <small>
                                      {room(s.room)?.code || "Chờ xếp"}
                                    </small>
                                  </div>
                                  <div>
                                    {date(s.start)} → {date(s.end)} ·{" "}
                                    {nights(s.start, s.end)} đêm
                                  </div>
                                  <div>
                                    <span className="channelName">
                                      {b.source}
                                    </span>{" "}
                                    · {b.id}
                                    {b.status === "Đã check-out"
                                      ? " · Đã trả căn"
                                      : ""}
                                    {ota(b) ? " · OTA thu" : ""}
                                    {b.noburi && !b.guests ? " · Chưa rõ số khách" : ""}
                                    {b.locked ? " · Đã khóa" : ""}
                                  </div>
                                  {can("settle") && s.cost > 0 && (
                                    <div>
                                      {host(room(s.room))} · Nợ{" "}
                                      {cash(s.cost - s.sent)}
                                    </div>
                                  )}
                                  {tab === "Còn thu" && (
                                    <div>
                                      {dueGuest(b) > pendingFor(b.id)
                                        ? "Còn thu cả đơn " +
                                          cash(dueGuest(b) - pendingFor(b.id))
                                        : ""}
                                      {pendingFor(b.id) > 0
                                        ? (dueGuest(b) > pendingFor(b.id)
                                            ? " · "
                                            : "") +
                                          "Chờ duyệt " +
                                          cash(pendingFor(b.id))
                                        : ""}
                                    </div>
                                  )}
                                </button>
                                <button
                                  className="jump"
                                  aria-label={
                                    "Tới lịch " + b.name + " " + s.start
                                  }
                                  title="Tới vị trí trên lịch"
                                  onClick={() => {
                                    if (s.room) locate(s.room, s.start);
                                    else {
                                      setStart(s.start);
                                      choose("");
                                      F([]);
                                      if (board.current)
                                        board.current.scrollTop = 0;
                                      if (window.innerWidth <= 850)
                                        setHide(true);
                                    }
                                  }}
                                >
                                  <svg
                                    viewBox="0 0 16 16"
                                    width="15"
                                    height="15"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.6"
                                    strokeLinecap="round"
                                  >
                                    <path d="M4 12L12 4M4 4H12V12" />
                                  </svg>
                                </button>
                              </div>
                            ))}
                      </div>
                    );
                  })}
                  {ordered.length > limit && (
                    <button
                      className="moreDays"
                      onClick={() => more((x) => x + 60)}
                    >
                      Xem thêm ngày
                    </button>
                  )}
                </>
              )}
            </div>
          </aside>
        )}
        <div
          className="board"
          ref={board}
          onScroll={hideHint}
          onDragOver={onTarget}
          onDragLeave={(e) => {
            if (!(
              e.relatedTarget instanceof Node &&
              e.currentTarget.contains(e.relatedTarget)
            ))
              clearTarget();
          }}
          onDrop={place}
          onPointerOver={(e) => {
            const bar = (e.target as HTMLElement).closest<HTMLElement>(".bar");
            if (!bar) hideHint();
            else if (!(
              e.relatedTarget instanceof Node && bar.contains(e.relatedTarget)
            ))
              peek(bar);
          }}
          onPointerLeave={hideHint}
          onPointerDown={hideHint}
          onDragStart={hideHint}
        >
          <div
            className={"calCanvas " + (zoom < 55 ? "narrow" : "")}
            style={{ width: label + days.length * zoom }}
          >
            <div aria-hidden="true" className="calColumns" style={grid}>
              <div />
              {days.map((d) => (
                <i key={d} className={tone(d)} />
              ))}
            </div>
            <div className="dateHead">
              {["Ngày", ...kinds, "Tổng trống"].map((name, i) =>
                !details && i > 0 && i < 5 ? null : (
                  <div
                    className={"line " + (i ? "" : "dates")}
                    style={grid}
                    key={name}
                  >
                    <b
                      title={
                        i === 0
                          ? date(start) + " – " + date(days.at(-1)!)
                          : name
                      }
                    >
                      {i === 0 ? (
                        <span className="calMonth">
                          {start.slice(5, 7) !== days.at(-1)!.slice(5, 7)
                            ? "T" +
                              start.slice(5, 7) +
                              " – T" +
                              days.at(-1)!.slice(5, 7)
                            : "T" +
                              start.slice(5, 7) +
                              " / " +
                              start.slice(0, 4)}
                        </span>
                      ) : i === 5 && !details && kinds.includes(kind) ? (
                        "Trống · " + kind
                      ) : (
                        name
                      )}
                    </b>
                    {days.map((d, j) => {
                      const n =
                        i === 5 && !details && kinds.includes(kind)
                          ? availability[j][kinds.indexOf(kind)]
                          : i === 5
                            ? availability[j].reduce((x, y) => x + y, 0)
                            : availability[j][i - 1];
                      return (
                        <div
                          key={d}
                          title={
                            i === 5
                              ? kinds
                                  .map((k, m) => k + " " + availability[j][m])
                                  .join(" · ")
                              : undefined
                          }
                          className={tone(d)}
                          style={
                            i
                              ? {
                                  background:
                                    n < 0
                                      ? "#ead5ff"
                                      : n === 0
                                        ? "#fee2e2"
                                        : n < 3
                                          ? "#fff1ce"
                                          : "#ddf8ef",
                                  fontWeight: i === 5 ? 700 : 500,
                                }
                              : {}
                          }
                        >
                          {i ? (
                            n
                          ) : (
                            <button
                              aria-label={"Xem ngày " + d}
                              title={
                                weekday(d) +
                                " · " +
                                date(d) +
                                "/" +
                                d.slice(0, 4)
                              }
                              aria-pressed={focus === d}
                              onClick={() => {
                                selectDay(d);
                                D(add(d, 1));
                                T("Khách đến");
                                setHide(false);
                              }}
                            >
                              <span>{weekday(d)}</span>
                              <strong>
                                {zoom < 55 ? d.slice(8) : date(d)}
                              </strong>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ),
              )}
            </div>
            <Lanes
              channels={channels}
              data={data}
              days={days}
              kind={kind}
              term={term}
              fold={fold}
              F={F}
              zoom={zoom}
              label={label}
              pending={pending}
              assign={can("assign")}
              today={today}
              open={open}
              quick={(o)=>o.sharedHostBlock?X("Căn Host đã giữ ở chi nhánh khác."):K(o)}
              viewport={viewport}
            />
          </div>
        </div>
        <div ref={hint} hidden className="calHint" aria-hidden="true" />
      </div>
      {quick && (
        <div className="shade" onClick={() => K(null)}>
          <div className="tools calQuick">
            <strong>{quick.name}</strong>
            <button onClick={() => open(quick)}>
              Chuyển căn / Tách đêm / Host
            </button>
            {["Đã check-in", "Đã check-out", "Đã in"].map((t) => (
              <button
                key={t}
                disabled={
                  quick.locked ||
                  (t === "Đã in"
                    ? !(can("booking") || can("status"))
                    : !can("status"))
                }
                onClick={() =>
                  apply(
                    orders.map((o) =>
                      o !== quick
                        ? o
                        : t === "Đã in"
                          ? { ...o, printed: true }
                          : { ...o, status: t },
                    ),
                  )
                }
              >
                {t}
              </button>
            ))}
            <button>Đóng</button>
          </div>
        </div>
      )}
      {edit && (
        <div className="shade">
          <form className="booking77"
            onSubmit={(e) => {
              e.preventDefault();
              if (
                edit.status === "Đã hủy" &&
                (edit.paid || edit.stays.some((s) => s.sent))
              )
                return X("Cần xử lý khoản đã thu hoặc trả trước khi hủy.");
              if (
                edit.status === "Đã hủy" &&
                !confirm("Hủy đơn và gỡ toàn bộ lịch, nợ Host chưa trả?")
              )
                return;
              if (
                (!original || mode(original)) &&
                sourceKey(edit.source) === "Expedia" &&
                !mode(edit)
              )
                return X("Chọn Expedia Collect hoặc Hotel Collect.");
              const shifted=edit.stays.filter(t=>{const u=room(t.room),old=original?.stays.find(z=>z.id===t.id);return u&&u.type!==t.type&&(old?.room!==t.room||old.type!==t.type)});
              if(active(edit)&&shifted.length&&!confirm(shifted.map(t=>"Đặt "+t.type+" → "+room(t.room)?.code+" ("+room(t.room)?.type+")").join("\n")+"\nXác nhận căn phù hợp với số khách và nhu cầu của đoàn?"))return;
              apply(
                original
                  ? orders.map((b) => (b.id === edit.id ? edit : b))
                  : [...orders, edit],
              );
            }}
          >
            <div className="tools">
              <strong>
                {edit.id} ·{" "}
                {original ? "Chi tiết booking" : "Booking mới · Chờ xếp"}
              </strong>
              <button
                type="button"
                hidden={!admin&&!edit.locked}
                disabled={!admin}
                onClick={() => amend({ locked: !edit.locked })}
              >
                {edit.locked ? "Mở khóa" : "Khóa đơn"}
              </button>
            </div>
            <div className="formBody77">
            {original &&
              active(original) &&
              can("status") &&
              original.status === "Đã check-in" && (
                <Mark
                  o={original}
                  r={registration(original, today)}
                  units={data.units}
                  dirty={JSON.stringify(original) !== JSON.stringify(edit)}
                  save={async (o, done) => {
                    const ok = await recordStay(o, done);
                    if (ok) {
                      E(null);
                      U([]);
                      X("");
                    }
                    return ok;
                  }}
                />
              )}
            {edit.noburi && <div style={{marginBlock:8, color:"#11685c"}}>Noburi · {edit.noburi.channel} · {edit.noburi.code}{!edit.guests && " · Chưa rõ số khách. Điền trước khi nhận căn hoặc xuất PDF."}</div>}
            {original && original.guests > 0 &&
              ["Đã xác nhận", "Đã check-in", "Đã check-out"].includes(
                original.status,
              ) &&
              (can("booking") || can("status")) && (
                <Confirmation
                  o={original}
                  rooms={rooms}
                  pending={pendingFor(original.id)}
                  dirty={JSON.stringify(original) !== JSON.stringify(edit) || unavailable}
                />
              )}
            <fieldset disabled={blocked}>
              <details className="profile77" open={!original || typeof window==="undefined" || !window.matchMedia("(max-width:760px)").matches} onInvalidCapture={e=>{e.currentTarget.open=true}}>
              <summary className="title77">Khách &amp; đặt phòng<span>{edit.name} · {edit.guests||"?"} khách</span></summary>
              <div className="fields info77">
                {(
                  [
                    "name",
                    "phone",
                    "guests",
                    "source",
                    "gross",
                    "paid",
                    "arrival",
                    "note",
                  ] as const
                ).map((k, i) => (
                  <label key={k} data-field77={k}>
                    {
                      [
                        "Tên khách",
                        "Điện thoại",
                        "Số khách",
                        "Kênh bán",
                        "Tổng Gross (đ)",
                        ota(edit) ? "Thu trực tiếp (đ)" : "Đã ghi nhận (đ)",
                        "Giờ đến",
                        "Ghi chú",
                      ][i]
                    }
                    <input
                      readOnly={
                        k === "paid" ||
                        (k === "gross"
                          ? !!original && !can("price")
                          : !can("booking"))
                      }
                      required={[0, 2, 3, 4].includes(i) && !(i===2 && edit.noburi && original?.guests===0)}
                      type={
                        [
                          "text",
                          "tel",
                          "number",
                          "text",
                          "number",
                          "number",
                          "time",
                          "text",
                        ][i]
                      }
                      min={i === 2 ? 1 : 0}
                      list={i === 3 ? "sources" : undefined}
                      value={k==="guests" && !edit.guests ? "" : edit[k]}
                      placeholder={k==="guests" && edit.noburi ? "Chưa rõ số khách" : undefined}
                      onChange={(e) =>
                        amend({
                          [k]: [2, 4, 5].includes(i)
                            ? Number(e.target.value)
                            : e.target.value,
                        })
                      }
                    />
                  </label>
                ))}
                <datalist id="sources">
                  {Array.from(
                    new Set([...channels.map(c=>c.name), ...orders.map((b) => b.source)]),
                  ).map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </datalist>
                <label data-field77="status">
                  Trạng thái
                  <select
                    value={edit.status}
                    onChange={(e) => amend({ status: e.target.value })}
                  >
                    {statuses
                      .filter(
                        (t) =>
                          t === edit.status ||
                          ((t !== "Đã hủy" || admin) &&
                            ((can("status") && !!original) ||
                              (can("booking") &&
                                statuses.indexOf(t) < 2 &&
                                statuses.indexOf(edit.status) < 2))),
                      )
                      .map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                  </select>
                </label>
                <label data-field77="printed">
                  <input
                    type="checkbox"
                    disabled={!can("booking")&&!can("status")}
                    checked={edit.printed}
                    onChange={(e) => amend({ printed: e.target.checked })}
                  />{" "}
                  Đã in
                </label>
              </div>
              {sourceKey(edit.source) && (
                <div className="soChoice" data-ota={ota(edit)}>
                  {original && !mode(original) ? (
                    <small>Đơn cũ · Giữ cách thu hiện tại</small>
                  ) : (
                    <>
                      {sourceKey(edit.source) === "Expedia" ? (
                        <label>
                          Bên thu tiền phòng
                          <select
                            aria-label="Bên thu tiền phòng"
                            required
                            disabled={
                              !can("booking") ||
                              !!edit.paid ||
                              !!pendingFor(edit.id) ||
                              received(edit)
                            }
                            value={edit.collectBy || ""}
                            onChange={(e) =>
                              amend({
                                collectBy:
                                  e.target.value === "ota"
                                    ? "ota"
                                    : e.target.value === "hotel"
                                      ? "hotel"
                                      : undefined,
                              })
                            }
                          >
                            <option value="">Chọn bên thu…</option>
                            <option value="ota">
                              Expedia Collect · OTA thu
                            </option>
                            <option value="hotel">
                              Hotel Collect · Thu tại quầy
                            </option>
                          </select>
                        </label>
                      ) : (
                        <strong>{sourceKey(edit.source)} Collect</strong>
                      )}
                      <span>
                        {ota(edit)
                          ? "OTA thu · Không thu tiền phòng của khách"
                          : edit.collectBy
                            ? "Khách thanh toán tại khách sạn"
                            : "Kiểm tra hình thức trên đơn Expedia."}
                        {ota(edit) && can("approve") && (
                          <small>
                            {received(edit)
                              ? "Đã nhận tiền OTA"
                              : "Chờ OTA chuyển"}
                          </small>
                        )}
                      </span>
                    </>
                  )}
                </div>
              )}
              </details>
              <div className="title77">Lưu trú &amp; xếp căn</div>
              {edit.stays.map((s) => {
                const line = edit.stays.filter((t) => t.line === s.line);
                const ext = room(s.room)?.kind === "external";
                return (
                  <section key={s.id} className="leg77">
                    <strong>
                      Căn #{s.line} · {nights(s.start, s.end) || 0} đêm
                    </strong>
                    <div className="fields">
                      <label>
                        Hạng khách đặt
                        <select
                          disabled={!!s.room || (!!original&&!can("assign"))}
                          value={s.type}
                          onChange={(e) => change(s, { type: e.target.value })}
                        >
                          {availableKinds.map((k) => (
                            <option key={k}>{k}</option>
                          ))}
                        </select>
                      </label>
                      {(["start", "end"] as const).map((k) => (
                        <label key={k}>
                          {k === "start" ? "Check-in" : "Check-out"}
                          <input
                            type="date"
                            required
                            value={s[k]}
                            onChange={(e) => {
                              const v = e.target.value;
                              amend({
                                stays: edit.stays.map((t) =>
                                  t.id === s.id
                                    ? { ...t, [k]: v }
                                    : t.line !== s.line
                                      ? t
                                      : k === "start" && t.end === s.start
                                        ? { ...t, end: v }
                                        : k === "end" && t.start === s.end
                                          ? { ...t, start: v }
                                          : t,
                                ),
                              });
                            }}
                          />
                        </label>
                      ))}
                      {(original || can("assign")) && (
                        <Pick77 stay={s} current={room(s.room)} locked={!!s.sent||!can("assign")}
                          options={[...pool,...rentals.map(rentalUnit)].filter(r=>fits77(edit,r,s)).map(r=>({
                           unit:r, host:host(r),busy:r.id!==s.room&&((data.byRoom.get(r.id)||[]).some(x=>x.b.id!==edit.id&&overlap(x.s,s))||edit.stays.some(t=>t.id!==s.id&&t.room===r.id&&overlap(t,s)))
                          }))}
                          pick={id=>{if(s.room!==id)change(s,{...empty(s),room:id})}}/>
                      )}
                      {ext &&
                        (["cost", "sent"] as const)
                          .filter(
                            (k) =>
                              can("settle") || (k === "cost" && can("host")),
                          )
                          .map((k) => (
                            <label key={k}>
                              {k === "cost"
                                ? "Tổng thuê chặng (đ)"
                                : "Đã trả Host (đ)"}
                              <input
                                required
                                type="number"
                                min={k === "cost" ? 1 : 0}
                                readOnly={
                                  k === "sent" || !!s.sent || !can("host")
                                }
                                value={s[k]}
                                onChange={(e) =>
                                  change(s, { [k]: Number(e.target.value) })
                                }
                              />
                            </label>
                          ))}
                    </div>
                    {can("assign") && can("host") && !s.sent && !blocked && <HostRentalFields stay={s} rooms={[...rooms,...rentals.map(rentalUnit)]} hosts={[...hosts,...rentals.filter(r=>r.newHost&&!hosts.some(h=>h.id===r.hostId)).map(r=>({id:r.hostId,name:r.hostName}))]} attach={(id,cost,draft)=>{
                      if(draft)setRentals(old=>[...old,draft]);
                      change(s,{room:id,cost,sent:0});
                    }}/>}
                    {ext && can("settle") && (
                      <p>
                        Nợ {host(room(s.room))} · {cash(s.cost - s.sent)}. Vào
                        mục Host để ghi thanh toán.
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={nights(s.start, s.end) < 2 || !!s.sent}
                      onClick={() => split(s)}
                    >
                      Tách đêm
                    </button>
                    {edit.stays.length > 1 &&
                      !s.sent &&
                      (line.length === 1 || line.at(-1) === s) && (
                        <button
                          type="button"
                          onClick={() =>
                            amend({
                              stays: edit.stays.filter((t) => t.id !== s.id),
                            })
                          }
                        >
                          Bỏ chặng
                        </button>
                      )}
                  </section>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  const a = edit.stays[0];
                  amend({
                    stays: [
                      ...edit.stays,
                      {
                        ...empty(a),
                        line: 1 + Math.max(...edit.stays.map((t) => t.line)),
                        id: uid(),
                        end: edit.stays.filter((t) => t.line === a.line).at(-1)!
                          .end,
                      },
                    ],
                  });
                }}
              >
                ＋ Thêm căn
              </button>
            </fieldset>
            </div>
            {error && <p role="alert">{error}</p>}
            <footer className="tools">
              <strong>
                {ota(edit) ? (
                  payLabel(edit)
                ) : sourceKey(edit.source) === "Expedia" &&
                  (!original || mode(original)) &&
                  !mode(edit) ? (
                  "Chưa chọn bên thu"
                ) : (
                  <>
                    Còn thu{" "}
                    {cash(Math.max(0, dueGuest(edit) - pendingFor(edit.id)))} ·
                    Chờ duyệt {cash(pendingFor(edit.id))}
                  </>
                )}
              </strong>
              {original && !ota(edit) && !ota(original) && can("collect") && (
                <button
                  type="button"
                  onClick={() => {
                    if (JSON.stringify(original) !== JSON.stringify(edit))
                      return X("Hãy lưu booking trước khi thu tiền.");
                    collect(edit.id);
                  }}
                >
                  Thu tiền khách
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  E(null);
                  X("");
                }}
              >
                Đóng
              </button>
              <button className="primary" disabled={blocked}>
                Lưu booking
              </button>
            </footer>
          </form>
        </div>
      )}
    </div>
  );
}
