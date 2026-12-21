"use client";
import { ota } from "./smart/payment";
import { useMemo, useState, useRef } from "react";
import { add, type Order } from "../schedule";
import { dateLabel as date, vnd } from "./ledger";
import {
  names,
  type Job,
  type Snapshot,
  type Target,
  type WorkItem,
} from "./dailyStats";
import { norm } from "./CalendarGrid";
import "./operations.css";

const paths: Record<Job, string> = {
  in: "M14 3h6v18h-6M3 12h13m-5-5 5 5-5 5",
  out: "M10 3H4v18h6M8 12h13m-5-5 5 5-5 5",
  wait: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2",
  print: "M6 8V3h12v5M6 18H3V9h18v9h-3M6 14h12v7H6zM17 11.5h1",
  due: "M20 8V5H5a2 2 0 0 0 0 4h16v11H5a2 2 0 0 1-2-2V7m18 6h-5v3h5",
  host: "M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 20a7 6 0 0 1 14 0m0-16a4 4 0 0 1 0 8m2 3q3 1 3 5",
  free: "M3 11l9-8 9 8M5 10v11h5v-7h4v7h5V10",
  used: "M12 3a9 9 0 1 0 9 9h-9zM16 3v5h5a7 7 0 0 0-5-5Z",
  move: "M3 7h17l-4-4m5 14H4l4 4",
};
function Icon({ id }: { id: Job }) {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[id]} />
    </svg>
  );
}
const keys: Job[] = ["in", "out", "wait", "print", "due", "host"];
const hints: Record<Job, string> = {
  in: "Đơn có khách bắt đầu lưu trú trong ngày. Các chặng chuyển căn được tách riêng.",
  out: "Đơn có khách kết thúc lưu trú trong ngày, gồm cả khách đã trả căn.",
  wait: "Đơn còn chặng chưa có căn trong đêm đã chọn. Mở đơn để xếp căn hoặc thuê Host.",
  print: "Đơn khách đến trong ngày chưa được đánh dấu đã in.",
  due: "Số còn thiếu của cả đơn có khách đến, ở hoặc đi trong ngày. Phiếu chờ duyệt vẫn nằm trong số còn thiếu.",
  host: "Mọi khoản còn nợ Host trên các đơn chưa hủy, không giới hạn ngày. Mở Host để ghi trả.",
  free: "Căn nội bộ chưa gán khách trong đêm. Số có thể bán đã trừ chặng chờ cùng loại. Hãy kiểm tra cả kỳ lưu trú trước khi nhận thêm đơn.",
  used: "Mỗi dòng là một căn nội bộ đã xếp trong đêm. Công suất lịch tính trên các căn hoạt động, không gồm căn bảo trì hoặc căn Host.",
  move: "Khách tiếp tục ở trên cùng dòng phòng, có chặng mới bắt đầu trong ngày.",
};
const short = (day: string) => day.slice(8) + "/" + day.slice(5, 7);
const fmtWeek = new Intl.DateTimeFormat("vi-VN", {
  weekday: "long",
  timeZone: "UTC",
});
function value(d: Snapshot, k: Job) {
  if (k === "due") return vnd(d.balance);
  if (k === "host") return vnd(d.owed);
  if (k === "used") return d.percent;
  if (k === "free") return d.free.length;
  return d.jobs[k].length;
}
function caption(d: Snapshot, k: Job) {
  const group = d.jobs[k];
  if (k === "due") return group.length + " đơn · Chờ duyệt " + vnd(d.awaiting);
  if (k === "host") return group.length + " đơn · Tất cả các ngày";
  if (k === "print") return "Trong " + d.jobs.in.length + " đơn đến";
  if (k === "move") return "Đơn nối chặng";
  const n = group.reduce((s, r) => s + r.stays.length, 0);
  if (k === "wait") return n + " chặng chưa có căn";
  return n + " lượt " + (k === "in" ? "nhận" : "trả") + " căn";
}
type Focus = { d: Snapshot; pick: (key: Job) => void };
export function TodayStrip({ d, pick, hide }: Focus & { hide: () => void }) {
  const list: Job[] = [...keys, "free", "used"];
  return (
    <div className="opStrip" role="group" aria-label="Thống kê hôm nay">
      <button
        type="button"
        className="opFold"
        onClick={hide}
        title="Thu thống kê"
        aria-label="Thu thống kê"
      >
        Hôm nay · {short(d.day)}{" "}
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
        >
          <path d="M2 8l4-4 4 4" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </button>
      <div>
        {list
          .filter((k) => k !== "host" || d.settle)
          .map((k) => (
            <button
              type="button"
              data-op={k}
              key={k}
              onClick={() => pick(k)}
              title={hints[k]}
            >
              <Icon id={k} />
              {k === "host"
                ? "Nợ Host tổng"
                : k === "in"
                  ? "Đơn đến"
                  : k === "out"
                    ? "Đơn đi"
                    : names[k]}{" "}
              <b>{value(d, k)}</b>
            </button>
          ))}
      </div>
    </div>
  );
}
type Props = Focus & {
  job: Job;
  today: string;
  chooseDay: (s: string) => void;
  view: (target: Target) => void;
  collect?: (id: string) => void;
  openHost: () => void;
  printed?: (o: Order) => void;
};
export default function Operations({
  d,
  job,
  pick,
  today,
  chooseDay,
  view,
  collect,
  openHost,
  printed,
}: Props) {
  const [q, find] = useState(""),
    [which, filter] = useState(""),
    [limit, more] = useState(60);
  const term = norm(q),
    isHost = job === "host",
    day = d.day;
  const cards: Job[] = d.settle
    ? keys
    : ["in", "out", "wait", "print", "due", "move"];
  const rows = useMemo(
    () =>
      d.jobs[job].filter(
        ({ order: b, stays }) =>
          !term ||
          norm(
            [
              b.name,
              b.id,
              b.phone,
              b.source,
              ...stays.flatMap((s) => {
                const u = d.units.get(s.room);
                return [s.type, u?.code, d.partners.get(u?.hostId || "")];
              }),
            ].join(" "),
          ).includes(term),
      ),
    [d, job, term],
  );
  const free = d.free.filter(
    (r) =>
      (!which || r.type === which) &&
      (!term || norm(r.code + " " + r.type).includes(term)),
  );
  const size = job === "free" ? free.length : rows.length;
  const openOrder = (o: Order) => view({ order: o.id, day });
  const panel = useRef<HTMLDivElement>(null);
  const go = (k: Job) => {
    find("");
    more(60);
    filter("");
    pick(k);
    if (window.matchMedia("(max-width:850px)").matches)
      requestAnimationFrame(() =>
        panel.current?.scrollIntoView({ block: "start" }),
      );
  };
  const pct = d.count ? (d.used / d.count) * 100 : 0;
  function listItem({ order: b, stays, amount, pending }: WorkItem) {
    const t = stays[0];
    const first =
      job === "move"
        ? b.stays.filter(
            (s) => s.end === day && stays.some((x) => x.line === s.line),
          )
        : [];
    const label = (s: typeof t) =>
      d.units.get(s.room)?.code || s.type + " · Chờ xếp";
    const helper = isHost
      ? [
          ...new Set(
            stays.map(
              (s) =>
                d.partners.get(d.units.get(s.room)?.hostId || "") || "Host",
            ),
          ),
        ].join(", ")
      : b.source + " · " + (b.guests ? b.guests + " khách" : "Chưa rõ số khách");
    const due = amount - pending;
    return (
      <tr key={job === "used" ? t.id : b.id}>
        <td>
          <button className="opLink" onClick={() => openOrder(b)}>
            {b.name}
          </button>
          <small>
            {b.id} · {helper}
          </small>
        </td>
        <td>
          <b>
            {first.length > 0 && first.map(label).join(", ") + " → "}
            {stays.map(label).join(", ")}
          </b>
          <small>
            {stays.length > 1
              ? stays.length + " chặng"
              : short(t.start) + " → " + short(t.end) + " · " + t.type}
          </small>
        </td>
        <td>
          <span
            className="opTag"
            data-state={!b.printed && job === "print" ? "alert" : b.status}
          >
            {b.status}
          </span>
          <small>
            {(job === "in" || job === "print") && b.arrival
              ? b.arrival + " · "
              : ""}
            {b.printed ? "Đã in" : "Chưa in"}
          </small>
        </td>
        <td className="opMoney">
          <b className={amount ? "opAmber" : "opGreen"}>
            {!isHost && ota(b)
              ? "OTA thu · Không thu khách"
              : amount
                ? vnd(amount)
                : "Đã đủ"}
          </b>
          {pending > 0 && <small>Chờ duyệt {vnd(pending)}</small>}
        </td>
        <td>
          <div className="opActions">
            {job === "print" && printed && !b.locked && (
              <button onClick={() => printed(b)}>Đánh dấu đã in</button>
            )}
            {collect &&
              due > 0 &&
              !isHost &&
              job !== "print" &&
              job !== "wait" && (
                <button onClick={() => collect(b.id)}>Thu tiền</button>
              )}
            <button className="opPrimary" onClick={() => openOrder(b)}>
              {job === "wait" ? "Xếp căn" : "Mở đơn"}
            </button>
          </div>
        </td>
      </tr>
    );
  }
  return (
    <div className="ops18">
      <div className="opTop">
        <div>
          <div className="opKicker">
            RIVERGATE ·{" "}
            {fmtWeek.format(new Date(day)).toLocaleUpperCase("vi-VN")} ·{" "}
            {date(day)}
          </div>
          <h1>{day === today ? "Tổng quan hôm nay" : "Tổng quan theo ngày"}</h1>
        </div>
        <div className="opActions">
          <div className="opDates">
            <button
              aria-label="Ngày trước"
              disabled={day <= "1900-01-01"}
              onClick={() => chooseDay(add(day, -1))}
            >
              ‹
            </button>
            <input
              aria-label="Ngày tổng quan"
              type="date"
              min="1900-01-01"
              max="2199-12-31"
              value={day}
              onChange={(e) => {
                const v = e.currentTarget;
                if (v.value && v.validity.valid) chooseDay(v.value);
              }}
            />
            <button
              aria-label="Ngày sau"
              disabled={day >= "2199-12-31"}
              onClick={() => chooseDay(add(day, 1))}
            >
              ›
            </button>
          </div>
          <button onClick={() => chooseDay(today)}>Hôm nay</button>
          <button className="opPrimary" onClick={() => view({ day })}>
            Xem lịch →
          </button>
        </div>
      </div>
      <div className="opSummary">
        <div className="opCapacity">
          <button
            className="opUse"
            onClick={() => go("used")}
            aria-pressed={job === "used"}
          >
            <div>
              <span>Công suất lịch</span>
              <strong>{d.percent}</strong>
              <span>
                {d.used} / {d.count} căn đã xếp
              </span>
            </div>
            <svg
              aria-hidden="true"
              width="90"
              height="90"
              viewBox="0 0 100 100"
            >
              <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                stroke="#ffffff23"
                strokeWidth="8"
              />
              <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                stroke="#65e0c2"
                strokeWidth="8"
                pathLength="100"
                strokeLinecap={pct ? "round" : "butt"}
                strokeDasharray={pct + " 100"}
                transform="rotate(-90 50 50)"
              />
              <path
                fill="#a9f1da"
                d="M31 65V42l10-5v28zm14 0V33l10-5v37zm14 0V37l10 5v23zM29 68h42v2H29z"
              />
            </svg>
          </button>
          <button
            className="opFree"
            onClick={() => go("free")}
            aria-pressed={job === "free"}
          >
            <span>
              Căn trống <b>{d.free.length}</b>
            </span>
            <span>
              Có thể bán <b>{d.sellable}</b>
            </span>
            <b>→</b>
          </button>
        </div>
        <div className="opCards">
          {cards.map((k) => (
            <button
              key={k}
              data-op={k}
              aria-pressed={k === job}
              onClick={() => go(k)}
            >
              <span>
                <Icon id={k} />
                {names[k]}
              </span>
              <strong>{value(d, k)}</strong>
              <small>{caption(d, k)}</small>
            </button>
          ))}
        </div>
      </div>
      <div className="opMix">
        <b>Có thể bán · {short(day)}</b>
        {d.mix.map((m) => (
          <button
            key={m.kind}
            aria-pressed={job === "free" && which === m.kind}
            className={m.left < 0 ? "opShort" : ""}
            onClick={() => {
              go("free");
              filter(m.kind);
            }}
            title={m.open + " căn chưa gán · " + m.waiting + " chặng chờ"}
          >
            {m.kind} <b>{m.left < 0 ? "Thiếu " + -m.left : m.left}</b>
          </button>
        ))}
        <button
          data-op="move"
          aria-pressed={job === "move"}
          onClick={() => go("move")}
        >
          <Icon id="move" />
          Chuyển căn <b>{d.jobs.move.length}</b>
        </button>
      </div>
      <div className="opPanel" ref={panel}>
        <div className="opTools">
          <h2>
            {names[job]} <span>{size}</span>
          </h2>
          <div className="opActions">
            {isHost && (
              <button className="opPrimary" onClick={openHost}>
                Đối chiếu Host →
              </button>
            )}
            {job === "free" && (
              <select
                aria-label="Lọc loại căn"
                value={which}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">Tất cả loại căn</option>
                {d.mix.map((m) => (
                  <option key={m.kind}>{m.kind}</option>
                ))}
              </select>
            )}
            <label className="opSearch">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="17"
                height="17"
                stroke="currentColor"
                fill="none"
                strokeWidth="2"
              >
                <circle cx="10" cy="10" r="7" />
                <path d="m15 15 6 6" />
              </svg>
              <input
                type="search"
                aria-label="Tìm trong tổng quan"
                placeholder={
                  job === "free" ? "Tìm mã căn" : "Tên, mã đơn, căn, SĐT"
                }
                value={q}
                onChange={(e) => {
                  find(e.target.value);
                  more(60);
                }}
              />
            </label>
          </div>
        </div>
        <p>{hints[job]}</p>
        {job === "free" && (
          <div className="opWarn">
            {d.mix
              .filter((m) => !which || m.kind === which)
              .map((m) => (
                <span key={m.kind}>
                  {m.kind} · {m.open} trống · {m.waiting} chờ
                </span>
              ))}
          </div>
        )}
        {!size ? (
          <div className="opEmpty">
            <Icon id={job} />
            <b>
              {term
                ? "Không tìm thấy kết quả"
                : "Không có mục nào trong danh sách này"}
            </b>
            {(term || which) && (
              <button onClick={() => go(job)}>Xóa bộ lọc</button>
            )}
          </div>
        ) : job === "free" ? (
          <div className="opRooms">
            {free.map((r) => (
              <button key={r.id} onClick={() => view({ day, room: r.id })}>
                <b>{r.code} ↗</b>
                <small>{r.type}</small>
              </button>
            ))}
          </div>
        ) : (
          <div key={job} className="opTable">
            <table>
              <thead>
                <tr>
                  <th>Khách / Booking</th>
                  <th>Căn / Chặng</th>
                  <th>Trạng thái</th>
                  <th className="opMoney">
                    {isHost ? "Nợ Host / Đơn" : "Còn thu / Đơn"}
                  </th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>{rows.slice(0, limit).map(listItem)}</tbody>
            </table>
          </div>
        )}
        {size > limit && job !== "free" && (
          <div className="opMore">
            <button onClick={() => more(limit + 60)}>
              Xem thêm · {limit}/{size}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
