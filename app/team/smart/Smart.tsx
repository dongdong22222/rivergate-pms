"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  add,
  active,
  kinds,
  nights,
  type Order,
  type Unit,
} from "../../schedule";
import {
  solve,
  relocated,
  flexible,
  type Query,
  type Proposal,
} from "./engine";
import "./smart.css";
const date = (d: string) => d.slice(8, 10) + "/" + d.slice(5, 7);
const join = (d: string) => date(d) + "/" + d.slice(0, 4);
type Props = {
  orders: Order[];
  rooms: Unit[];
  today: string;
  initial: Query;
  save: (q: Query, p: Proposal) => Promise<boolean>;
  close: () => void;
  locate: (id: string, d: string) => void;
  disabled?: boolean;
  demo?: boolean;
};
export function Spark() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinejoin="round"
      strokeWidth="1.75"
    >
      <path d="m9.5 5 2.4 6.5 6.6 2.5-6.6 2.3-2.4 6.2-2.3-6.2L1 14l6.2-2.5zM18 1l1.3 3.8L23 6l-3.7 1.3L18 11l-1.3-3.7L13 6l3.7-1.2z" />
    </svg>
  );
}
function Rows({
  rooms,
  orders,
  q,
  target,
  after,
}: {
  rooms: Unit[];
  orders: Order[];
  q: Query;
  target: string;
  after: boolean;
}) {
  const count = nights(q.start, q.end);
  const list = orders
    .filter(active)
    .flatMap((o) => o.stays.map((s) => ({ s, o })));
  return (
    <div className="smGroup">
      <div
        className="smDate"
        style={{ gridTemplateColumns: "85px repeat(" + count + ",1fr)" }}
      >
        <strong>{after ? "Sau" : "Trước"}</strong>
        {Array.from({ length: count }, (_, i) => (
          <span key={i}>{date(add(q.start, i))}</span>
        ))}
      </div>
      {rooms.map((r) => (
        <div key={r.id} className="smLane">
          <b>{r.code}</b>
          <div
            className="smBeds"
            style={{
              gridTemplateColumns: "repeat(" + count + ",1fr)",
              backgroundSize: 100 / count + "% 100%",
            }}
          >
            {list
              .filter(
                ({ s }) =>
                  s.room === r.id && s.start < q.end && s.end > q.start,
              )
              .map(({ s, o }) => {
                const a = Math.max(0, nights(q.start, s.start)),
                  b = Math.min(count, nights(q.start, s.end));
                return (
                  <div
                    key={s.id}
                    className={
                      "smBed " +
                      (s.id === q.waiting
                        ? "smFit"
                        : "smTone" +
                          (Array.from(o.id).reduce(
                            (z, x) => x.charCodeAt(0) + z,
                            0,
                          ) %
                            4))
                    }
                    style={{ gridColumn: a + 1 + " / " + (b + 1) }}
                    title={
                      o.name +
                      " · " +
                      o.id +
                      " · " +
                      join(s.start) +
                      " – " +
                      join(s.end)
                    }
                  >
                    {o.name}
                  </div>
                );
              })}
            {after && r.id === target && !q.waiting && q.method === "find" && (
              <div className="smBed smFit" style={{ gridColumn: "1 / -1" }}>
                Trống {count} đêm
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
export function Smart({
  orders,
  rooms,
  today,
  initial,
  save,
  close,
  locate,
  disabled,
  demo,
}: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const [form, set] = useState<Query>(initial),
    [q, run] = useState<Query | null>(demo ? initial : null),
    [index, pick] = useState(0),
    [confirming, ask] = useState(false),
    [busy, B] = useState(false),
    [error, E] = useState("");
  const units = useMemo(() => new Map(rooms.map((u) => [u.id, u])), [rooms]);
  const idLabel = (id: string) => units.get(id)?.code || "Chờ xếp";
  const stays = useMemo(
    () =>
      new Map(
        orders.flatMap((o) => o.stays.map((s) => [s.id, { s, o }] as const)),
      ),
    [orders],
  );
  const waiting = useMemo(
    () =>
      orders
        .filter((o) => flexible(o, today) && !o.stays[0].room)
        .sort((a, b) => a.stays[0].start.localeCompare(b.stays[0].start)),
    [orders, today],
  );
  const result = useMemo(
    () => (q ? solve(orders, rooms, today, q) : null),
    [orders, rooms, today, q],
  );
  const plan = result?.plans[index],
    merge = form.method === "merge";
  const compare = plan && q ? relocated(orders, plan.changes) : [];
  const affected = plan
    ? Array.from(
        new Set([plan.target, ...plan.changes.flatMap((c) => [c.from, c.to])]),
      )
        .map((id) => units.get(id))
        .filter((x): x is Unit => !!x)
    : [];
  const swapCount = plan?.changes.filter((c) => c.from).length || 0;
  useEffect(() => {
    const el = modal.current;
    if (!demo && el && !el.open) el.showModal();
    return () => {
      if (el?.open) el.close();
    };
  }, [demo]);
  function update(change: Partial<Query>) {
    set({ ...form, ...change });
    run(null);
    pick(0);
    ask(false);
    E("");
  }
  async function apply() {
    if (!q || !plan || disabled || busy) return;
    if (!confirming) {
      ask(true);
      return;
    }
    B(true);
    try {
      if (await save(q, plan)) {
        close();
        locate(plan.target, q.start);
      } else
        E(
          "Chưa xác nhận được kết quả. Đóng cửa sổ, kiểm tra thông báo rồi tải lại lịch trước khi thử tiếp.",
        );
    } finally {
      B(false);
    }
  }
  const formBody = (
    <>
      <div className="smHeading">
        <div className="smIcon">
          <Spark />
        </div>
        <div>
          <small>REM &nbsp; / &nbsp; RIVERGATE</small>
          <h2>Xếp căn thông minh</h2>
        </div>
        {!demo && (
          <button
            type="button"
            className="smClose"
            disabled={busy}
            onClick={close}
            aria-label="Đóng tối ưu"
          >
            ×
          </button>
        )}
      </div>
      <div className="smScroll">
        <div className="smTabs">
          <button
            aria-pressed={!merge}
            onClick={() =>
              update({ method: "find", type: form.type || kinds[0] })
            }
          >
            Tìm phương án
          </button>
          <button
            aria-pressed={merge}
            onClick={() => update({ method: "merge", waiting: "", type: "" })}
          >
            Tối ưu toàn lịch
          </button>
        </div>
        {!merge && waiting.length > 0 && (
          <label className="smWaiting">
            Nhu cầu đặt phòng
            <select
              value={form.waiting}
              onChange={(e) => {
                const item = stays.get(e.target.value)?.s;
                update(
                  item
                    ? {
                        waiting: item.id,
                        type: item.type,
                        start: item.start,
                        end: item.end,
                      }
                    : { waiting: "" },
                );
              }}
            >
              <option value="">Khách mới · Đang hỏi phòng</option>
              {waiting.map((o) => (
                <option key={o.id} value={o.stays[0].id}>
                  {o.id} · {o.name} · {o.stays[0].type} ·{" "}
                  {date(o.stays[0].start)} – {date(o.stays[0].end)}
                </option>
              ))}
            </select>
          </label>
        )}
        <form
          className="smSearch"
          onSubmit={(e) => {
            e.preventDefault();
            ask(false);
            pick(0);
            run({ ...form });
            E("");
          }}
        >
          <label>
            Loại căn
            <select
              disabled={!!form.waiting}
              value={form.type}
              onChange={(e) => update({ type: e.target.value })}
            >
              {merge && <option value="">Tất cả loại căn</option>}
              {kinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            {merge ? "Từ ngày" : "Nhận phòng"}
            <input
              required
              disabled={!!form.waiting}
              type="date"
              min={today}
              value={form.start}
              onChange={(e) => {
                const v = e.target.value;
                update({
                  start: v,
                  end: v && v >= form.end ? add(v, merge ? 14 : 1) : form.end,
                });
              }}
            />
          </label>
          <label>
            {merge ? "Đến trước ngày" : "Trả phòng"}
            <input
              required
              disabled={!!form.waiting}
              type="date"
              min={form.start ? add(form.start, 1) : today}
              value={form.end}
              onChange={(e) => update({ end: e.target.value })}
            />
          </label>
          <button className="smMain" type="submit" disabled={busy || disabled}>
            <Spark />
            {merge ? "Quét lịch" : "Tìm phương án"}
          </button>
        </form>
        {!q && (
          <div className="smNote">
            {merge
              ? "Quét các căn nội bộ theo từng loại trong kỳ. Chỉ đổi các đơn nằm trọn trong kỳ, tối đa 6 lượt để gom các đêm trống liền nhau."
              : "Nhập ngày để tìm căn ở liên tục. Nếu không có căn trống sẵn, REM thử chuyển tối đa 4 đơn khác cùng loại."}
          </div>
        )}
        {result && result.message && (
          <div role="status" className="smNote">
            {result.message}
          </div>
        )}
        {!!result?.skipped.length && (
          <div className="smNote">
            Bỏ qua {result.skipped.join(", ")} vì còn đơn chờ xếp trong kỳ.
          </div>
        )}
        {result?.limited && (
          <div className="smNote">
            Đã dừng ở giới hạn tìm nhanh. Có thể còn cách xếp khác.
          </div>
        )}
        {q && plan && result && (
          <>
            <div className="smResult">
              <div>
                <small>
                  {merge
                    ? "GOM ĐÊM TRỐNG"
                    : q.waiting
                      ? "XẾP ĐƠN CHỜ"
                      : "PHƯƠNG ÁN " + (index + 1)}
                </small>
                <h3>
                  {idLabel(plan.target)} ·{" "}
                  {merge
                    ? plan.before + " → " + plan.after + " đêm trống liên tục"
                    : nights(q.start, q.end) + " đêm liên tục"}
                </h3>
                <p>
                  {merge
                    ? "So sánh chuỗi trống dài nhất của căn này trong kỳ."
                    : q.waiting
                      ? "Xếp " + stays.get(q.waiting)?.o.name + " vào căn này."
                      : "Chưa tạo hay giữ phòng cho khách mới."}
                </p>
              </div>
              <b>
                {swapCount
                  ? swapCount + " đơn cần chuyển"
                  : "Không cần đảo căn"}
              </b>
            </div>
            {result.plans.length > 1 && (
              <div className="smChoices">
                <span>Chọn căn</span>
                {result.plans.map((x, i) => (
                  <button
                    key={x.target}
                    aria-pressed={index === i}
                    onClick={() => {
                      pick(i);
                      ask(false);
                    }}
                  >
                    {idLabel(x.target)}
                  </button>
                ))}
              </div>
            )}
            <div className="smCompare">
              <div style={{ minWidth: 85 + nights(q.start, q.end) * 59 }}>
                {[false, true].map((after) => (
                  <Rows
                    key={String(after)}
                    after={after}
                    rooms={affected}
                    orders={after ? compare : orders}
                    target={plan.target}
                    q={q}
                  />
                ))}
              </div>
            </div>
            {plan.changes.map((change) => {
              const { o, s } = stays.get(change.id)!;
              return (
                <div className="smChange" key={s.id}>
                  <div>
                    <strong>{o.name}</strong> · {o.id}
                    <small>
                      {s.type} · {join(s.start)} – {join(s.end)}
                    </small>
                  </div>
                  <b>
                    {idLabel(change.from)} <span>→</span> {idLabel(change.to)}
                  </b>
                </div>
              );
            })}
            {!merge && result.waiting > 0 && (
              <p>
                Đã chừa chỗ cho {result.waiting} chặng chờ khác trong kỳ. Chưa
                tự xếp các chặng đó.
              </p>
            )}
          </>
        )}
        <details className="smPolicy">
          <summary>Những đơn REM giữ nguyên</summary>
          <p>
            Chỉ xét căn nội bộ đang kinh doanh cùng loại. Giữ nguyên đơn khóa,
            đã in, đã nhận hoặc trả phòng, cần xử lý, có ghi chú, nhiều căn,
            tách đêm, có chi phí Host hoặc bắt đầu trước hôm nay. Không đổi giá
            và ngày ở. Đơn chờ chỉ được xếp khi bạn chọn đích danh.
          </p>
        </details>
      </div>
      <div className="smBottom">
        {disabled || error ? (
          <div role="alert">
            {error || "Lịch có thay đổi. Đóng cửa sổ rồi tải lại bản mới."}
          </div>
        ) : plan && confirming ? (
          <div role="status">
            {demo
              ? "Chỉ đổi dữ liệu mẫu."
              : "Sẽ cập nhật lịch chung cho cả nhóm."}{" "}
            Kiểm tra {plan.changes.length} đơn ở trên trước khi lưu.
          </div>
        ) : (
          <span>
            {demo
              ? "Dữ liệu mẫu · Tách biệt với hệ thống thật"
              : "Xem trước · Chưa đổi lịch"}
          </span>
        )}
        <div className="smActs">
          {confirming && (
            <button onClick={() => ask(false)} disabled={busy}>
              Quay lại
            </button>
          )}
          {plan &&
            q &&
            (plan.changes.length ? (
              <button
                type="button"
                className="smMain"
                disabled={busy || disabled || !!error}
                onClick={apply}
              >
                {busy
                  ? "Đang lưu…"
                  : confirming
                    ? "Xác nhận lưu"
                    : "Áp dụng phương án"}
              </button>
            ) : (
              !demo && (
                <button
                  className="smMain"
                  onClick={() => {
                    close();
                    locate(plan.target, q.start);
                  }}
                >
                  Xem trên lịch
                </button>
              )
            ))}
        </div>
      </div>
    </>
  );
  return demo ? (
    <div className="smRoot">{formBody}</div>
  ) : (
    <dialog
      ref={modal}
      className="smRoot"
      aria-label="Xếp căn thông minh"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      {formBody}
    </dialog>
  );
}
