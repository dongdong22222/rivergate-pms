"use client";
import { useMemo, useState } from "react";
import { active, type Order, type Unit } from "../../schedule";
import { dateLabel } from "../ledger";
import { norm } from "../rent";
import {
  registration,
  records,
  account,
  detail,
  moving,
  roomLabel,
  type Status,
} from "./record";
import "./stay.css";
type Save = (o: Order, done: boolean) => Promise<boolean>;
function when(stamp: string) {
  return new Date(stamp).toLocaleString("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}
type CardProps = {
  o: Order;
  r: Status;
  units: Map<string, Unit>;
  save: Save;
  dirty?: boolean;
};
export function Mark({ o, r, units, save, dirty }: CardProps) {
  const [busy, B] = useState(false);
  const missing = r.places.some((s) => !s.room);
  const proof = r.proof,
    history = records(o);
  const act = async () => {
    if (dirty || busy || !r.inside) return;
    if (r.done && !window.confirm("Bỏ dấu Đã ĐKLT của " + o.id + "?")) return;
    B(true);
    try {
      await save(o, !r.done);
    } finally {
      B(false);
    }
  };
  return (
    <div
      className="stMark"
      data-state={
        r.done ? "ok" : !r.inside ? "future" : r.triggered ? "change" : "todo"
      }
    >
      <div className="stFlex">
        <div className="stText">
          <b>{r.title}</b>
          {r.inside && r.triggered && <p>{detail(r, units)}</p>}
          {!r.moves.length && <p>{account(r, units)}</p>}
          {proof && (
            <p>
              {r.done ? "Đã tích" : "Lần trước"} · {proof.by} ·{" "}
              {when(proof.stamp)} · Đến {dateLabel(proof.until)}
            </p>
          )}
          {r.inside && r.next.length > 0 && (
            <p>
              Sắp chuyển {dateLabel(r.next[0].day)} · {moving(r.next[0], units)}
            </p>
          )}
          {r.inside && r.next.length > 1 && (
            <details className="stHistory">
              <summary>Thêm {r.next.length - 1} lần chuyển căn</summary>
              {r.next.slice(1).map((m, i) => (
                <p key={i}>
                  {dateLabel(m.day)} · {moving(m, units)}
                </p>
              ))}
            </details>
          )}
          {dirty ? (
            <p>Hãy lưu thay đổi booking trước.</p>
          ) : missing && !r.done ? (
            <p>Hãy xếp căn trước khi đánh dấu.</p>
          ) : null}
        </div>
        <button
          type="button"
          className="stCheck"
          role="checkbox"
          aria-checked={r.done}
          aria-label={"Đã đăng ký lưu trú " + o.id}
          disabled={busy || dirty || !r.inside || (!r.done && missing)}
          onClick={act}
        >
          <i aria-hidden="true">{r.done ? "✓" : ""}</i>Đã ĐKLT
        </button>
      </div>
      {history.length > 0 && (
        <details className="stHistory">
          <summary>Lịch sử lưu trú</summary>
          {history
            .slice()
            .reverse()
            .map((e) => (
              <div key={e.rev}>
                {when(e.stamp)} · {e.by} ·{" "}
                {e.action === "mark"
                  ? "Đánh dấu đã đăng ký"
                  : e.action === "clear"
                    ? "Bỏ dấu"
                    : "Thay đổi booking, thông tin trước khi sửa"}{" "}
                · {e.count} khách ·{" "}
                {e.places
                  .map(
                    (p) =>
                      roomLabel(units, p.room) +
                      " (" +
                      dateLabel(p.start) +
                      " – " +
                      dateLabel(p.end) +
                      ")",
                  )
                  .join(", ")}
              </div>
            ))}
        </details>
      )}
    </div>
  );
}
type Props = {
  orders: Order[];
  rooms: Unit[];
  today: string;
  focus?: string;
  save: Save;
  open: (o: Order) => void;
};
export function Register({ orders, rooms, today, focus, open, save }: Props) {
  const [q, Q] = useState(focus || ""),
    [mode, M] = useState(focus ? 4 : 0),
    [limit, L] = useState(30);
  const units = useMemo(() => new Map(rooms.map((u) => [u.id, u])), [rooms]);
  const all = useMemo(
    () =>
      orders
        .filter(
          (o) =>
            active(o) && (o.status === "Đã check-in" || records(o).length > 0),
        )
        .map((o) => ({
          o,
          r: registration(o, today),
          match: norm(
            [
              o.id,
              o.name,
              ...o.stays.map((s) => roomLabel(units, s.room)),
            ].join(" "),
          ),
        }))
        .sort(
          (a, b) =>
            Number(b.r.triggered) - Number(a.r.triggered) ||
            Number(b.r.live) - Number(a.r.live) ||
            b.r.from.localeCompare(a.r.from) ||
            a.o.id.localeCompare(b.o.id),
        ),
    [orders, today, units],
  );
  const groups = [
    { label: "Cần xử lý", rows: all.filter((x) => x.r.needs) },
    {
      label: "Có thay đổi",
      rows: all.filter((x) => x.r.needs && x.r.triggered),
    },
    { label: "Đã đăng ký", rows: all.filter((x) => x.r.done) },
    {
      label: "Sắp chuyển",
      rows: all
        .filter((x) => x.r.live && x.r.next.length)
        .sort((a, b) => a.r.next[0].day.localeCompare(b.r.next[0].day)),
    },
    { label: "Tất cả", rows: all },
  ];
  const list = groups[mode].rows.filter((x) => x.match.includes(norm(q)));
  return (
    <section className="stPage">
      <div className="stTop">
        <div>
          <p>RIVERGATE RESIDENCE &nbsp; / &nbsp; {dateLabel(today)}</p>
          <h1>Kiểm tra ĐKLT</h1>
        </div>
        <div className="stFind">
          <input
            type="search"
            value={q}
            onChange={(e) => {
              Q(e.target.value);
              L(30);
              M(4);
            }}
            aria-label="Tìm lưu trú"
            placeholder="Tên khách, mã đơn, căn…"
          />
          {q && (
            <button
              type="button"
              onClick={() => {
                Q("");
                M(0);
                L(30);
              }}
            >
              Xóa lọc
            </button>
          )}
        </div>
      </div>
      <div className="stChips">
        {groups.map(({ label, rows }, i) => (
          <button
            type="button"
            key={i}
            aria-pressed={i === mode}
            onClick={() => {
              M(i);
              Q("");
              L(30);
            }}
          >
            {label} <b>{rows.length}</b>
          </button>
        ))}
      </div>
      <p className="stGuide">
        Tích “Đã ĐKLT” sau khi đã đăng ký lưu trú cho cả booking. Dấu này chỉ
        dùng để theo dõi nội bộ.
      </p>
      {!list.length && (
        <div className="stEmpty">
          <strong>
            {q
              ? "Không tìm thấy booking"
              : mode === 0
                ? "Không còn booking cần xử lý"
                : "Không có booking trong nhóm này"}
          </strong>
          <button
            onClick={() => {
              Q("");
              M(4);
            }}
          >
            Xem tất cả
          </button>
        </div>
      )}
      {list.slice(0, limit).map(({ o, r }) => (
        <article className="stItem" key={o.id}>
          <div className="stInfo">
            <div>
              <span>
                {o.id} &nbsp;·&nbsp; {o.guests ? o.guests + " khách" : "Chưa rõ số khách"}
              </span>
              <h2>{o.name}</h2>
              <p>
                {dateLabel(r.from)} – {dateLabel(r.until)}
              </p>
              <p>
                {o.status} ·{" "}
                {Array.from(
                  new Set(o.stays.map((s) => roomLabel(units, s.room))),
                ).join(", ")}
              </p>
            </div>
            <button type="button" onClick={() => open(o)}>
              Mở booking
            </button>
          </div>
          <Mark o={o} r={r} save={save} units={units} />
        </article>
      ))}
      {list.length > limit && (
        <button type="button" className="stMore" onClick={() => L(limit + 30)}>
          Xem thêm {list.length - limit} đơn
        </button>
      )}
    </section>
  );
}
