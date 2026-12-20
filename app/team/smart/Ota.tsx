"use client";
import { useState } from "react";
import { active, type Order } from "../../schedule";
import { dateLabel, vnd } from "../ledger";
import { norm } from "../rent";
import { bounds } from "../stay/record";
import { ota, received, trail, sourceKey } from "./payment";
export function Ota({
  orders,
  save,
}: {
  orders: Order[];
  save: (id: string, done: boolean) => Promise<boolean>;
}) {
  const [key, K] = useState(""),
    [source, F] = useState(""),
    [view, V] = useState(0),
    [limit, L] = useState(40);
  const all = orders
    .filter((o) => active(o) && ota(o))
    .map((o) => ({ o, ...bounds(o), paid: received(o) }))
    .sort(
      (a, b) => a.until.localeCompare(b.until) || a.o.id.localeCompare(b.o.id),
    );
  const matched = all.filter(
    ({ o }) =>
      (!source || sourceKey(o.source) === source) &&
      norm(o.name + " " + o.id + " " + o.source).includes(norm(key)),
  );
  const groups = [
    matched.filter((x) => !x.paid),
    matched.filter((x) => x.paid),
    matched,
  ];
  const list = groups[view];
  return (
    <section className="stPage soPage">
      <div className="stTop">
        <div>
          <p>REM &nbsp; / &nbsp; RIVERGATE</p>
          <h1>Đối soát OTA</h1>
        </div>
        <div className="stFind">
          <input
            type="search"
            aria-label="Tìm giao dịch OTA"
            placeholder="Mã đơn hoặc tên khách"
            value={key}
            onChange={(e) => K(e.target.value)}
          />
          <select
            aria-label="Kênh OTA"
            value={source}
            onChange={(e) => F(e.target.value)}
          >
            <option value="">Tất cả kênh</option>
            {["Expedia", "Agoda", "Airbnb"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="stChips">
        {["Chờ OTA chuyển", "Đã nhận", "Tất cả"].map((s, i) => (
          <button
            type="button"
            onClick={() => {
              V(i);
              L(40);
            }}
            aria-pressed={view === i}
            key={s}
          >
            {s} <b>{groups[i].length}</b>
          </button>
        ))}
      </div>
      <div className="soSummary">
        <b>
          Gross của {list.length} đơn ·{" "}
          {vnd(list.reduce((s, { o }) => s + o.gross, 0))}
        </b>
        <p>
          Gross là giá khách đặt trước phí. Chỉ tích sau khi đối chiếu tiền đã
          về. Dấu này không tạo phiếu thu, không cộng sổ quỹ. Đơn cũ giữ cách
          thu trước đây.
        </p>
      </div>
      {!list.length && <div className="stEmpty">Không có đơn OTA phù hợp.</div>}
      {list.slice(0, limit).map(({ o, from, until, paid }) => (
        <article key={o.id} className="soRow">
          <div>
            <small>
              {o.source} · {o.id}
            </small>
            <h2>{o.name}</h2>
            <p>
              {dateLabel(from)} – {dateLabel(until)}
            </p>
          </div>
          <div>
            <b>{vnd(o.gross)} · Gross</b>
            <p>{paid ? "Đã nhận tiền OTA" : "Chờ OTA chuyển"}</p>
            {!!trail(o).length && (
              <details>
                <summary>Lịch sử đối soát</summary>
                {trail(o)
                  .slice()
                  .reverse()
                  .map((t) => (
                    <p key={t.rev}>
                      {t.by} · {t.received ? "Đã nhận" : "Bỏ dấu"} ·{" "}
                      {new Date(t.at).toLocaleString("vi-VN", {
                        timeZone: "Asia/Ho_Chi_Minh",
                      })}
                    </p>
                  ))}
              </details>
            )}
          </div>
          <button
            type="button"
            aria-pressed={paid}
            onClick={async () => {
              if (
                confirm(
                  (paid ? "Bỏ dấu đã nhận" : "Đã đối chiếu và nhận tiền") +
                    " từ " +
                    o.source +
                    " cho " +
                    o.id +
                    " · " +
                    o.name +
                    "?",
                )
              )
                await save(o.id, !paid);
            }}
          >
            {paid ? "✓ Đã nhận · Bỏ dấu" : "Đã nhận tiền OTA"}
          </button>
        </article>
      ))}
      {list.length > limit && (
        <button onClick={() => L(limit + 40)}>Xem thêm</button>
      )}
    </section>
  );
}
