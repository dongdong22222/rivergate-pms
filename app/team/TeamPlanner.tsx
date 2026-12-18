"use client";
import { useState, useRef } from "react";
import {
  type Unit,
  type Order,
  type Stay,
  uid,
  add,
  nights,
  kinds,
  stock,
  active,
  empty,
  validate,
  overlap,
} from "../schedule";
import "../planner.css";
const cash = (v: number) => v.toLocaleString("vi-VN") + "đ";
const date = (s: string) => s.slice(8) + "/" + s.slice(5, 7);
const statuses = [
  "Chưa xác nhận",
  "Đã xác nhận",
  "Đã check-in",
  "Đã check-out",
  "Cần xử lý",
  "Đã hủy",
];
const sources = [
  "Booking",
  "Agoda",
  "Expedia",
  "Airbnb",
  "Trip.com",
  "TikTok",
  "Direct",
  "Khách cũ",
  "Sale",
];
export default function Planner({
  can,
  admin,
  pendingFor,
  collect,
  rooms,
  hosts,
  orders,
  commit,
}: {
  can: (k: string) => boolean;
  admin: boolean;
  pendingFor: (id: string) => number;
  collect: (id: string) => void;
  rooms: Unit[];
  hosts: { id: string; name: string }[];
  orders: Order[];
  commit: (o: Order[]) => Promise<boolean>;
}) {
  const [details, setDetails] = useState(false),
    [dense, setDense] = useState(true),
    [hide, setHide] = useState(
      () => typeof window !== "undefined" && window.innerWidth <= 850,
    );
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  const board = useRef<HTMLDivElement>(null);
  const [focus, selectDay] = useState(today),
    [kind, choose] = useState(""),
    [start, move] = useState(today),
    [zoom, Z] = useState(80),
    [wide, W] = useState(false),
    [q, Q] = useState(""),
    [fold, F] = useState<string[]>([]);
  const [quick, K] = useState<Order | null>(null);
  const [edit, E] = useState<Order | null>(null),
    [error, X] = useState(""),
    [undo, U] = useState<Order[][]>([]),
    [tab, T] = useState("Chờ xếp");
  const [until, D] = useState(add(today, 1));
  const setStart = (d: string) => {
    move(d);
    selectDay(d);
    D(add(d, 1));
    if (board.current) board.current.scrollLeft = 0;
  };
  const weekday = (d: string) =>
    ["CN", "T2", "T3", "T4", "T5", "T6", "T7"][new Date(d).getUTCDay()];
  const tone = (d: string) =>
    [
      d === today ? "now" : "",
      d === focus ? "picked" : "",
      ["T7", "CN"].includes(weekday(d)) ? "weekend" : "",
    ].join(" ");
  const days = Array.from({ length: 31 }, (_, i) => add(start, i));
  const availability = days.map((d) => stock(orders, rooms, d));
  const room = (id: string) => rooms.find((r) => r.id === id);
  const host = (r?: Unit) => hosts.find((h) => h.id === r?.hostId)?.name || "";
  const pool = rooms.filter((r) => r.active && !r.maintenance);
  const all = orders
    .filter(active)
    .flatMap((b) => b.stays.map((s) => ({ b, s })));
  const norm = (v: string) =>
    v
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/\s/g, "");
  const fits = (s: Stay) =>
    !kind ||
    (kind === "Căn Host" ? room(s.room)?.kind === "external" : s.type === kind);
  const match = (b: Order) =>
    norm(
      [
        b.name,
        b.id,
        b.phone,
        b.source,
        ...b.stays.map((s) => room(s.room)?.code),
      ].join(" "),
    ).includes(norm(q));
  const waiting = all.filter(({ b, s }) => !s.room && match(b) && fits(s));
  const outside = all.filter(
    ({ b, s }) => room(s.room)?.kind === "external" && fits(s) && match(b),
  );
  const debt = outside.reduce((n, { s }) => n + s.cost - s.sent, 0);
  const open = (b: Order) => {
    X("");
    E(b);
  };
  function create() {
    const s = {
      line: 1,
      id: uid(),
      type: kinds.includes(kind) ? kind : kinds[0],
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
      id: "RG" + String(orders.length + 1).padStart(5, "0"),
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
    const msg = validate(next, rooms);
    if (msg) return X(msg);
    if (!(await commit(next)))
      return X("Chưa lưu. Kiểm tra thông báo phía trên.");
    U([...undo.slice(-9), orders]);
    if (edit && !orders.some((o) => o.id === edit.id)) {
      choose("");
      T("Chờ xếp");
      setHide(false);
      Q("");
      toggleDay({ ["Chờ xếp" + edit.stays[0].start]: true });
    }
    E(null);
    X("");
  }
  function drop(id: string, target: Unit) {
    const a = all.find((x) => x.s.id === id);
    if (!a || a.s.room === target.id) return;
    const { b, s } = a;
    if (b.locked || s.sent) return X("Đơn đã khóa hoặc đã trả Host.");
    if (target.type !== s.type) return X("Hãy chọn đúng loại căn.");
    const hits = all.filter((x) => x.s.room === target.id && overlap(s, x.s));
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
    if (target.kind === "external" || s.cost) {
      open({
        ...b,
        stays: b.stays.map((t) =>
          t.id === id ? { ...empty(t), room: target.id } : t,
        ),
      });
      return;
    }
    if (
      hit &&
      !confirm(
        "Hoán đổi căn với " + hit.b.name + " và giữ ngày ở của mỗi khách?",
      )
    )
      return;
    apply(
      orders.map((o) => ({
        ...o,
        stays: o.stays.map((t) =>
          t.id === id
            ? { ...t, room: target.id }
            : t.id === hit?.s.id
              ? { ...t, room: s.room }
              : t,
        ),
      })),
    );
  }
  const original = orders.find((o) => o.id === edit?.id);
  const blocked = !!original?.locked && !!edit?.locked;
  function amend(p: Partial<Order>) {
    if (edit) E({ ...edit, ...p });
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
  const scoped = all.filter(({ s, b }) => fits(s) && match(b));
  const count = (field: "start" | "end") =>
    scoped.filter((x) => x.s[field] === focus).length;
  const filters = [
    "Chờ xếp",
    "Tất cả",
    "Khách đến",
    "Khách đi",
    "Còn thu",
    "Nợ Host",
    "Tìm căn trống",
  ];
  const shown = scoped.filter(
    ({ b, s }) =>
      match(b) &&
      (tab === "Chờ xếp"
        ? !s.room
        : tab === "Khách đến"
          ? s.start === focus
          : tab === "Khách đi"
            ? s.end === focus
            : tab === "Còn thu"
              ? b.paid < b.gross
              : tab === "Nợ Host"
                ? s.cost > s.sent
                : true),
  );
  const [expanded, toggleDay] = useState<Record<string, boolean>>({});
  const groupsByDay = new Map<string, typeof shown>();
  for (const item of shown) {
    const key = tab === "Khách đi" ? item.s.end : item.s.start;
    const group = groupsByDay.get(key) ?? [];
    group.push(item);
    groupsByDay.set(key, group);
  }
  const dates = [...groupsByDay.keys()].sort();
  const categories = [...kinds, "Căn Host"];
  const groups = categories.filter(
    (g) => !kind || kind === g || g === "Căn Host",
  );
  const selected = (r: Unit) =>
    !kind || (kind === "Căn Host" ? r.kind === "external" : r.type === kind);
  const available = pool
    .filter(
      (r) =>
        r.kind === "internal" &&
        selected(r) &&
        norm(r.code).includes(norm(q)) &&
        !all.some(
          ({ s }) => s.room === r.id && s.start < until && focus < s.end,
        ),
    )
    .sort((a, b) => a.code.localeCompare(b.code, "vi", { numeric: true }));
  const locate = (id: string) => {
    const g = room(id)?.type;
    F(fold.filter((x) => x !== g));
    requestAnimationFrame(() => {
      const el = document.getElementById("unit-" + id);
      if (el && board.current) {
        board.current.scrollTop +=
          el.getBoundingClientRect().top -
          board.current.getBoundingClientRect().top -
          board.current.clientHeight / 2;
        board.current.scrollLeft = days.indexOf(focus) * zoom;
        el.focus({ preventScroll: true });
      }
    });
    if (window.innerWidth < 850) setHide(true);
  };

  const grid = { gridTemplateColumns: "116px repeat(31," + zoom + "px)" };
  return (
    <div
      className={
        "rg " +
        (dense ? "dense " : "") +
        (details ? "" : "summary ") +
        (wide ? "max" : "")
      }
    >
      <div className="strip">
        <div className="tools">
          <button
            className="primary"
            disabled={!can("booking")}
            onClick={create}
          >
            ＋ Booking
          </button>
          <button onClick={() => setStart(add(start, -7))}>‹ 7 ngày</button>
          <button onClick={() => setStart(today)}>Hôm nay</button>
          <input
            type="date"
            aria-label="Đầu lịch"
            value={start}
            onChange={(e) => {
              if (e.target.value) setStart(e.target.value);
            }}
          />
          <button onClick={() => setStart(add(start, 7))}>7 ngày ›</button>
          <input
            type="search"
            aria-label="Tìm đơn"
            placeholder={
              !hide && tab === "Tìm căn trống"
                ? "Lọc mã căn trống"
                : "Tên, mã đơn, căn, SĐT"
            }
            value={q}
            onChange={(e) => {
              Q(e.target.value);
              if (e.target.value && (hide || tab !== "Tìm căn trống")) {
                T("Tất cả");
                setHide(false);
              }
            }}
          />
          <button onClick={() => Z(zoom === 80 ? 112 : zoom === 112 ? 48 : 80)}>
            Zoom {zoom}px
          </button>
          <button
            disabled={
              !undo.length || undo[undo.length - 1].length !== orders.length
            }
            onClick={async () => {
              if (await commit(undo[undo.length - 1])) {
                U(undo.slice(0, -1));
                X("");
              }
            }}
          >
            ↶ Hoàn tác
          </button>
          <button onClick={() => W(!wide)}>
            {wide ? "Thu nhỏ" : "Toàn màn hình"}
          </button>
          <button onClick={() => setDetails(!details)}>
            {details ? "Gọn tồn" : "Tồn từng loại"}
          </button>
          <button onClick={() => setDense(!dense)}>
            {dense ? "Dòng rộng" : "Dòng gọn"}
          </button>
        </div>
        <div className="tools filters">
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
          <button
            className="focusDate"
            onClick={() => {
              T("Khách đến");
              setHide(false);
            }}
          >
            {focus === today ? "Hôm nay" : weekday(focus)} · {date(focus)}
          </button>
          {filters
            .filter((t) => t !== "Nợ Host" || can("settle"))
            .map((t) => (
              <button
                key={t}
                className={t === tab && !hide ? "primary" : ""}
                onClick={() => {
                  setHide(
                    t === tab &&
                      !hide &&
                      (t !== "Chờ xếp" || waiting.length > 0),
                  );
                  if (t === "Tìm căn trống") {
                    Q("");
                    if (kind === "Căn Host") choose("");
                  }
                  T(t);
                }}
              >
                {t}
                {t === "Khách đến"
                  ? " · " + count("start")
                  : t === "Khách đi"
                    ? " · " + count("end")
                    : t === "Chờ xếp"
                      ? " · " + new Set(waiting.map((x) => x.b.id)).size
                      : t === "Nợ Host"
                        ? " · " + cash(debt)
                        : ""}
              </button>
            ))}
        </div>
      </div>
      {!edit && error && <p role="alert">{error}</p>}
      <div className="workspace">
        {!hide && (tab !== "Chờ xếp" || waiting.length > 0) && (
          <aside className={"queue " + (tab === "Chờ xếp" ? "initial" : "")}>
            <div className="qhead">
              <strong>
                {tab}
                {["Khách đến", "Khách đi"].includes(tab)
                  ? " · " + date(focus)
                  : ""}
              </strong>
              <button aria-label="Đóng danh sách" onClick={() => setHide(true)}>
                ×
              </button>
            </div>
            <div className="tray">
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
                  {!shown.length && "Không có chặng phù hợp."}
                  {dates.map((d) => {
                    const list = groupsByDay.get(d)!;
                    const key = tab + d;
                    const expandedDay =
                      expanded[key] ??
                      d === (dates.includes(today) ? today : dates[0]);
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
                              : new Intl.DateTimeFormat("vi-VN", {
                                  weekday: "short",
                                  timeZone: "UTC",
                                }).format(new Date(d))}{" "}
                            · {date(d)}/{d.slice(2, 4)}
                          </strong>
                          <small>{count} đơn</small>
                          {expandedDay ? "⌃" : "⌄"}
                        </button>
                        {expandedDay &&
                          list
                            .sort((a, b) =>
                              (a.b.arrival || "99").localeCompare(
                                b.b.arrival || "99",
                              ),
                            )
                            .map(({ b, s }) => (
                              <button
                                className="qcard"
                                key={s.id}
                                draggable={!b.locked && can("assign")}
                                onDragStart={(e) =>
                                  e.dataTransfer.setData("text/plain", s.id)
                                }
                                onClick={() => open(b)}
                              >
                                <div>
                                  <strong>{b.name}</strong>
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
                                  {b.source} · {b.id}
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
                                    Còn thu cả đơn {cash(b.gross - b.paid)}
                                  </div>
                                )}
                              </button>
                            ))}
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </aside>
        )}
        <div className="board" ref={board}>
          <div className="sticky top-0 z-30">
            {["Ngày", ...kinds, "Tổng trống"].map((name, i) => (
              <div
                className={"line " + (i ? "" : "dates")}
                style={grid}
                key={name}
              >
                <b>
                  {i === 5 && !details && kinds.includes(kind)
                    ? "Trống · " + kind
                    : name}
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
                          aria-pressed={focus === d}
                          onClick={() => {
                            selectDay(d);
                            D(add(d, 1));
                            T("Khách đến");
                            setHide(false);
                          }}
                        >
                          <span>{weekday(d)}</span> {date(d)}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          {groups.map((g) => {
            const rs = pool
              .filter(selected)
              .filter((r) =>
                g === "Căn Host"
                  ? r.kind === "external"
                  : r.type === g && r.kind === "internal",
              )
              .sort((a, b) =>
                a.code.localeCompare(b.code, "vi", { numeric: true }),
              );
            if (!rs.length) return null;
            return (
              <div key={g}>
                <button
                  className="groupRow"
                  onClick={() =>
                    F(
                      fold.includes(g)
                        ? fold.filter((t) => t !== g)
                        : [...fold, g],
                    )
                  }
                >
                  {fold.includes(g) ? "▸" : "▾"} {g} · {rs.length}
                </button>
                {!fold.includes(g) &&
                  rs.map((r) => (
                    <div
                      key={r.id}
                      className="line unit"
                      id={"unit-" + r.id}
                      tabIndex={-1}
                      style={grid}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const id = e.dataTransfer.getData("text/plain");
                        if (!id.startsWith("end:")) return drop(id, r);
                        const a = all.find((x) => x.s.id === id.slice(4));
                        if (!a || a.b.locked || a.s.room !== r.id) return;
                        const end = add(
                          start,
                          Math.min(
                            31,
                            Math.round(
                              (e.clientX -
                                e.currentTarget.getBoundingClientRect().left -
                                116) /
                                zoom,
                            ),
                          ),
                        );
                        if (end <= a.s.start)
                          return X("Ngày đi phải sau ngày đến.");
                        open({
                          ...a.b,
                          stays: a.b.stays.map((t) =>
                            t === a.s ? { ...t, end } : t,
                          ),
                        });
                      }}
                    >
                      <b title={host(r)}>
                        {r.code}
                        {r.kind === "external" && <small> {host(r)}</small>}
                      </b>
                      {days.map((d) => (
                        <div key={d} className={tone(d)} />
                      ))}
                      {all
                        .filter(
                          ({ s }) =>
                            s.room === r.id &&
                            s.end > start &&
                            s.start <= days[30],
                        )
                        .map(({ b, s }) => {
                          const a = Math.max(0, nights(start, s.start)),
                            w = (Math.min(31, nights(start, s.end)) - a) * zoom;
                          const due = b.gross - b.paid;
                          const info =
                            b.id +
                            " · " +
                            b.name +
                            " · " +
                            b.source +
                            " " +
                            b.arrival +
                            " · " +
                            date(s.start) +
                            "–" +
                            date(s.end) +
                            " · " +
                            cash(b.gross) +
                            " · Còn " +
                            cash(due) +
                            " · " +
                            (b.printed ? "Đã in" : "Chưa in") +
                            " " +
                            b.note;
                          return (
                            <button
                              key={s.id}
                              className="bar"
                              data-state={
                                s.cost ? "host" : statuses.indexOf(b.status)
                              }
                              aria-label={info}
                              title={info}
                              draggable={!b.locked && can("assign")}
                              onDragStart={(e) =>
                                e.dataTransfer.setData("text/plain", s.id)
                              }
                              onContextMenu={(e) => {
                                e.preventDefault();
                                K(b);
                              }}
                              onClick={() => open(b)}
                              style={{
                                left: 118 + a * zoom,
                                width: w - 4,
                                opacity: match(b) ? 1 : 0.24,
                                background: s.cost
                                  ? "#ffd6ae"
                                  : [
                                      "#ffedab",
                                      "#cbe5ff",
                                      "#a9edda",
                                      "#e1e6eb",
                                      "#ffc8ce",
                                    ][statuses.indexOf(b.status)],
                              }}
                            >
                              {can("assign") &&
                                !b.locked &&
                                s.end <= add(start, 31) &&
                                !b.stays.some(
                                  (t) => t.line === s.line && t.start === s.end,
                                ) && (
                                  <span
                                    className="handle"
                                    draggable
                                    title="Kéo để đổi ngày đi"
                                    onDragStart={(e) => {
                                      e.stopPropagation();
                                      e.dataTransfer.setData(
                                        "text/plain",
                                        "end:" + s.id,
                                      );
                                    }}
                                  />
                                )}
                              <strong>
                                {b.locked ? "▣ " : ""}
                                {b.name} · {b.arrival}{" "}
                                {b.printed ? "✓ In" : "Chưa in"}{" "}
                                {b.note && "✎ " + b.note}
                              </strong>
                              <br />
                              {due ? (
                                <em
                                  style={{
                                    color:
                                      s.end <= add(today, 1)
                                        ? "#ab1429"
                                        : "#90421b",
                                  }}
                                >
                                  Còn {cash(due)}{" "}
                                  {pendingFor(b.id) > 0 &&
                                    " · Chờ duyệt " + cash(pendingFor(b.id))}
                                </em>
                              ) : (
                                "✓ Đủ"
                              )}{" "}
                              · {b.source} · {cash(b.gross)}
                            </button>
                          );
                        })}
                    </div>
                  ))}
              </div>
            );
          })}
        </div>
      </div>
      <p hidden>
        Kéo sang dòng căn để đổi căn, giữ nguyên ngày. Bấm hoặc nhấp phải để
        chỉnh chặng. Số tiền trên thanh là của cả đơn. Tồn âm hiển thị màu tím.
      </p>
      {quick && (
        <div className="shade" onClick={() => K(null)}>
          <div className="tools rounded-xl bg-white p-4">
            <strong>{quick.name}</strong>
            <button onClick={() => open(quick)}>
              Chuyển căn / Tách đêm / Host
            </button>
            {["Đã check-in", "Đã check-out", "Đã in"].map((t) => (
              <button
                key={t}
                disabled={quick.locked}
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
          <form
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
                disabled={!admin}
                onClick={() => amend({ locked: !edit.locked })}
              >
                {edit.locked ? "Mở khóa" : "Khóa đơn"}
              </button>
            </div>
            <fieldset disabled={blocked}>
              <div className="fields">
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
                  <label key={k}>
                    {
                      [
                        "Tên khách",
                        "Điện thoại",
                        "Số khách",
                        "Nguồn",
                        "Tổng Gross (đ)",
                        "Đã ghi nhận (đ)",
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
                      required={[0, 2, 3, 4].includes(i)}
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
                      value={edit[k]}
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
                    new Set([...sources, ...orders.map((b) => b.source)]),
                  ).map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </datalist>
                <label>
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
                <label>
                  <input
                    type="checkbox"
                    checked={edit.printed}
                    onChange={(e) => amend({ printed: e.target.checked })}
                  />{" "}
                  Đã in
                </label>
              </div>
              {edit.stays.map((s) => {
                const line = edit.stays.filter((t) => t.line === s.line);
                const ext = room(s.room)?.kind === "external";
                return (
                  <section key={s.id}>
                    <strong>
                      Căn #{s.line} · {nights(s.start, s.end) || 0} đêm
                    </strong>
                    <div className="fields">
                      <label>
                        Loại căn
                        <select
                          disabled={!!s.room}
                          value={s.type}
                          onChange={(e) => change(s, { type: e.target.value })}
                        >
                          {kinds.map((k) => (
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
                      {original && (
                        <label>
                          Xếp căn / Thuê Host
                          <select
                            disabled={!!s.sent}
                            value={s.room}
                            onChange={(e) =>
                              change(s, { ...empty(s), room: e.target.value })
                            }
                          >
                            <option value="">Chờ xếp</option>
                            {pool
                              .filter((r) => r.type === s.type)
                              .map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.kind === "external"
                                    ? "Host " + host(r) + " · "
                                    : ""}
                                  {r.code}
                                </option>
                              ))}
                          </select>
                        </label>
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
                                readOnly={k === "cost" && !can("host")}
                                value={s[k]}
                                onChange={(e) =>
                                  change(s, { [k]: Number(e.target.value) })
                                }
                              />
                            </label>
                          ))}
                    </div>
                    {ext && can("settle") && (
                      <p>
                        Nợ {host(room(s.room))} · {cash(s.cost - s.sent)}. Kiểm
                        tra lại giá thuê khi đổi ngày.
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
            {error && <p role="alert">{error}</p>}
            <footer className="tools">
              <strong>
                Còn thiếu {cash(edit.gross - edit.paid)} · Chờ duyệt{" "}
                {cash(pendingFor(edit.id))}
              </strong>
              {original && can("collect") && (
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
