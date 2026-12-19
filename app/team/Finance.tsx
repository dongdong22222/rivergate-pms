"use client";
import { useState, useEffect } from "react";
import type { State } from "./model";
import {
  categories,
  methods,
  channel,
  gross,
  approved,
  waiting,
  vnDay,
  dateLabel,
  closeFor,
  journal,
  unit,
  vnd,
  type Entry,
  type Payment,
} from "./ledger";
import Cash from "./TeamCash";
import "./finance.css";
type Props = {
  state: State;
  tab: string;
  initial: string;
  focus?: { day: string; ref?: string };
  send: (p: Record<string, unknown>) => Promise<boolean>;
  proof: (id: string, out: boolean) => Promise<string>;
};
const stamp = (s: string) =>
  new Date(s).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    dateStyle: "short",
    timeStyle: "short",
  });
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .trim();
function csv(name: string, rows: (string | number)[][]) {
  const cell = (v: string | number) =>
    typeof v === "number"
      ? String(v)
      : '"' +
        (/^[\s]*[=+@-]/.test(v) ? "'" : "") +
        v.replaceAll('"', '""') +
        '"';
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\ufeff" + rows.map((x) => x.map(cell).join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  link.download = "RVG-" + name + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
function exportRows(rows: Entry[], name: string) {
  csv(name, [
    [
      "Mã phiếu",
      "Ngày lập VN",
      "Loại",
      "Booking / Nhóm",
      "Tên",
      "Căn",
      "Phương thức",
      "Tài khoản",
      "Số tiền VND",
      "Phụ thu POS",
      "Tổng phiếu VND",
      "USD",
      "Tỷ giá",
      "Mốc tỷ giá",
      "Mã giao dịch",
      "Người lập",
      "Trạng thái",
      "Người duyệt",
      "Ngày xử lý",
      "Lý do",
      "Ghi chú",
    ],
    ...rows.map(({ r, out, who, label, room }) => [
      r.id,
      stamp(r.stamp),
      out ? "Chi" : "Thu",
      label,
      who,
      room,
      r.method,
      r.account,
      r.amount,
      r.fee || 0,
      gross(r),
      r.usd ?? "",
      r.rate ?? "",
      r.quote || "",
      r.ref || "",
      r.collector,
      r.status,
      r.reviewer || "",
      r.at ? stamp(r.at) : "",
      r.reason || "",
      r.note || "",
    ]),
  ]);
}
function Spend({ state, send }: Props) {
  const [method, M] = useState(methods[0]),
    [amt, A] = useState(""),
    [err, X] = useState(""),
    [busy, B] = useState(false);
  const b = state.board;
  return (
    <section className="card capture">
      <h2>Lập phiếu chi</h2>
      <p>Người lập · {state.me.display_name}</p>
      <form
        className="rgForm"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const f = e.currentTarget,
            form = new FormData(f),
            file = form.get("image");
          B(true);
          X("");
          try {
            let image = "";
            if (file instanceof File && file.size) {
              if (
                file.size > 300000 ||
                !["image/jpeg", "image/png", "image/webp"].includes(file.type)
              )
                return X("Chọn ảnh PNG, JPG hoặc WebP tối đa 300 KB.");
              image = await new Promise<string>((resolve, reject) => {
                const fr = new FileReader();
                fr.onload = () => resolve(String(fr.result));
                fr.onerror = reject;
                fr.readAsDataURL(file);
              });
            }
            const receipt = {
              ...Object.fromEntries(form),
              image,
              amount: Number(amt),
              method,
              id: crypto.randomUUID(),
            };
            if (
              !confirm(
                "Gửi phiếu chi " +
                  vnd(Number(amt)) +
                  " cho " +
                  form.get("payee") +
                  " · " +
                  (form.get("account") || method) +
                  "?",
              )
            )
              return;
            if (await send({ op: "spend", receipt })) {
              f.reset();
              M(methods[0]);
              A("");
            }
          } catch {
            X("Chưa gửi được. Kiểm tra ảnh và tải lại trước khi gửi lại.");
          } finally {
            B(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          <label>
            Người nhận
            <input
              name="payee"
              required
              maxLength={150}
              placeholder="Tên người nhận hoặc đơn vị"
            />
          </label>
          <div className="pair">
            <label>
              Nhóm chi
              <select name="category" defaultValue="" required>
                <option value="">Chọn nhóm chi</option>
                {categories.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Căn liên quan
              <select name="roomId">
                <option value="">Chi chung</option>
                {[...b.rooms]
                  .sort((a, b) =>
                    a.code.localeCompare(b.code, "vi", { numeric: true }),
                  )
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <div className="pair">
            <label>
              Phương thức
              <select value={method} onChange={(e) => M(e.target.value)}>
                {methods.slice(0, 2).map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <label>
              Số tiền (VND)
              <input
                required
                type="number"
                min="1"
                max="999999999999"
                step="1"
                inputMode="numeric"
                value={amt}
                onChange={(e) => A(e.target.value)}
              />
            </label>
          </div>
          {method === methods[1] && (
            <label>
              Tài khoản chi
              <select required name="account" defaultValue="">
                <option value="">Chọn tài khoản</option>
                {b.accounts.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
              {!b.accounts.length &&
                "Admin thêm tài khoản tại Thu tiền → Chuyển khoản."}
            </label>
          )}
          <label>
            Nội dung chi
            <input
              required
              name="note"
              maxLength={1000}
              placeholder="Ghi rõ mục đích chi"
            />
          </label>
          <label>
            Mã giao dịch (nếu có)
            <input name="ref" maxLength={100} />
          </label>
          <label>
            Ảnh chứng từ · tối đa 300 KB
            <input
              type="file"
              name="image"
              accept="image/png,image/jpeg,image/webp"
            />
          </label>
          <p className="tip">
            Chỉ ghi khoản chi phát sinh ngoài Chi phí tháng và thanh toán Host.
            Tránh nhập hai lần cùng một khoản.
          </p>
          <button className="main" type="submit">
            Gửi kế toán · {vnd(Number(amt))}
          </button>
        </fieldset>
        {err && (
          <p role="alert" className="warn">
            {err}
          </p>
        )}
      </form>
    </section>
  );
}
function Proof({ entry, proof }: { entry: Entry; proof: Props["proof"] }) {
  const [url, S] = useState(""),
    [err, X] = useState(false);
  return (
    <div>
      <button
        onClick={async () => {
          if (url) return S("");
          try {
            X(false);
            S(await proof(entry.r.id, entry.out));
          } catch {
            X(true);
          }
        }}
      >
        {url ? "Ẩn ảnh" : "Xem chứng từ"}
      </button>
      {err && " Không đọc được ảnh. Hãy tải lại."}
      {url && <img alt="Chứng từ" src={url} />}
    </div>
  );
}
function ReviewList({
  props,
  entries,
  selected,
}: {
  props: Props;
  entries: Entry[];
  selected: string;
}) {
  const { tab, send, proof, state } = props,
    review = tab === "Duyệt",
    dayView = tab === "Sổ quỹ";
  const [q, Q] = useState(review ? props.focus?.ref || "" : ""),
    [status, F] = useState(review ? "Chờ duyệt" : ""),
    [method, M] = useState(""),
    [day, D] = useState(""),
    [type, T] = useState("");
  const shown = entries.filter(
    ({ out, r, who, label, room }) =>
      (!selected || r.order === selected) &&
      (!type || (out ? "Chi" : "Thu") === type) &&
      (!status || r.status === status) &&
      (!method || channel(r) === method) &&
      (!day || day === vnDay(r.stamp)) &&
      norm(
        [
          label,
          who,
          room,
          r.id,
          r.collector,
          r.ref,
          r.note,
          r.reviewer,
          r.reason,
        ].join(" "),
      ).includes(norm(q)),
  );
  const sum = (out: boolean) =>
    shown
      .filter((e) => e.out === out && approved(e.r))
      .reduce((s, e) => s + gross(e.r), 0);
  async function decide(e: Entry, ok: boolean) {
    const reason = ok
      ? ""
      : prompt("Lý do từ chối phiếu " + e.r.id.slice(0, 8))?.trim();
    if (!ok && !reason) return;
    if (
      ok &&
      !confirm(
        "Duyệt " +
          (e.out ? "chi " : "thu ") +
          vnd(gross(e.r)) +
          " · " +
          e.who +
          " · " +
          channel(e.r) +
          "?",
      )
    )
      return;
    await send({
      op: e.out ? "reviewSpend" : "review",
      id: e.r.id,
      ok,
      reason,
    });
  }
  return (
    <section className="card history">
      <div className="between">
        <h2>
          {review
            ? "Duyệt thu chi"
            : dayView
              ? "Giao dịch trong ngày"
              : selected
                ? "Phiếu thu · " + selected
                : "Lịch sử phiếu"}
        </h2>
        <button
          disabled={!shown.length}
          onClick={() => exportRows(shown, "giao-dich-" + (day || vnDay()))}
        >
          ↓ Xuất CSV
        </button>
      </div>
      <div className="filtersB">
        <input
          type="search"
          aria-label="Tìm phiếu"
          value={q}
          onChange={(e) => Q(e.target.value)}
          placeholder="Khách, mã, căn, người lập…"
        />
        {!dayView && (
          <input
            aria-label="Ngày lập"
            type="date"
            value={day}
            onChange={(e) => D(e.target.value)}
          />
        )}
        {(review || dayView) && (
          <select
            aria-label="Loại phiếu"
            value={type}
            onChange={(e) => T(e.target.value)}
          >
            <option value="">Thu và chi</option>
            <option>Thu</option>
            <option>Chi</option>
          </select>
        )}
        <select
          aria-label="Trạng thái"
          value={status}
          onChange={(e) => F(e.target.value)}
        >
          <option value="">Mọi trạng thái</option>
          {["Chờ duyệt", "Đã duyệt", "Từ chối"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          aria-label="Kênh giao dịch"
          value={method}
          onChange={(e) => M(e.target.value)}
        >
          <option value="">Mọi kênh</option>
          {Array.from(new Set(entries.map((e) => channel(e.r))))
            .filter(Boolean)
            .map((k) => (
              <option key={k}>{k}</option>
            ))}
        </select>
      </div>
      <p className="hint">
        {shown.length} phiếu · Đã duyệt theo bộ lọc (gồm OTA, Khác và phụ thu) ·
        Thu {vnd(sum(false))} · Chi {vnd(sum(true))}
      </p>
      {!shown.length && <div className="empty">Không có phiếu phù hợp.</div>}
      {shown.map((e) => {
        const { r, who, out, label, room } = e,
          own = state.me.role !== "admin" && state.me.user_id === r.collectorId;
        return (
          <article key={r.id + out}>
            <div className="between">
              <div>
                <span className={"tag " + (out ? "out" : "in")}>
                  {out ? "CHI" : "THU"}
                </span>{" "}
                <b>{who}</b> · {label} {room && "· " + room}
              </div>
              <b className={out ? "red" : "green"}>
                {out ? "−" : "+"}
                {vnd(gross(r))}
              </b>
            </div>
            <div className="between">
              <p>
                {channel(r)} · {r.collector} · {stamp(r.stamp)}
              </p>
              <span
                className={
                  "tag " + (approved(r) ? "in" : waiting(r) ? "wait" : "out")
                }
              >
                {r.status}
              </span>
            </div>
            {r.ref && <p>Mã giao dịch · {r.ref}</p>}
            {r.note && <p>{r.note}</p>}
            {!!r.fee && (
              <p>
                Tiền phòng {vnd(r.amount)} + POS {vnd(r.fee)}
              </p>
            )}
            {!!r.usd && (
              <p>
                {r.usd} USD × {r.rate} · {r.quote}
              </p>
            )}
            {r.hasImage && <Proof entry={e} proof={proof} />}
            <div className="between">
              <small title={r.id}>
                #{r.id.slice(0, 8)}{" "}
                {r.at && "· " + r.reviewer + " · " + stamp(r.at)}{" "}
                {r.reason && "· " + r.reason}
              </small>
              {review &&
                waiting(r) &&
                (own ? (
                  <small>Chờ người khác duyệt</small>
                ) : (
                  <div className="actions">
                    <button className="red" onClick={() => decide(e, false)}>
                      Từ chối
                    </button>
                    <button className="main" onClick={() => decide(e, true)}>
                      Duyệt phiếu
                    </button>
                  </div>
                ))}
            </div>
          </article>
        );
      })}
    </section>
  );
}
function Reconcile({
  props,
  day,
  entries,
}: {
  props: Props;
  day: string;
  entries: Entry[];
}) {
  const { state, send } = props,
    b = state.board;
  const data = journal(b.receipts, b.payments, day),
    last = closeFor(b.closings, day),
    locked = last?.kind === "close";
  const [values, V] = useState<Record<string, string>>({}),
    [note, N] = useState("");
  const items = data.lines.map((l) => {
    const val = values[l.key] ?? "";
    const actual = locked
      ? last.lines.find((x) => x.key === l.key)?.actual
      : val === ""
        ? undefined
        : Math.round(Number(val) * (l.usd ? 100 : 1));
    return {
      ...l,
      actual,
      diff: actual === undefined ? undefined : actual - l.expected,
    };
  });
  const missing = items.some((x) => x.actual === undefined),
    diff = items.some((x) => !!x.diff);
  const stats = [
    ["Thu trực tiếp", data.incoming, "Gồm phụ thu POS và USD quy đổi"],
    ["Chi phát sinh", data.outgoing, "Phiếu chi đã duyệt"],
    [
      "Thu trừ chi",
      data.incoming - data.outgoing,
      "Biến động theo phiếu trong ngày",
    ],
    ["Chờ duyệt", data.pending, "Cần xử lý trước khi chốt"],
  ] as const;
  return (
    <>
      <div className="stats">
        {stats.map(([label, v, text], i) => (
          <section key={label}>
            <span>{label}</span>
            <strong>{i === 3 ? v + " phiếu" : vnd(v)}</strong>
            <small>{text}</small>
          </section>
        ))}
      </div>
      <section className="card">
        <div className="between">
          <h2>
            Đối chiếu từng kênh{" "}
            <span className={"tag " + (locked ? "in" : "wait")}>
              {locked ? "Đã chốt" : "Đang mở"}
            </span>
          </h2>
          <button
            onClick={() =>
              csv("doi-chieu-" + day, [
                [
                  "Ngày VN",
                  "Kênh",
                  "Đơn vị",
                  "Thu",
                  "Chi",
                  "Theo sổ",
                  "Thực tế",
                  "Chênh lệch",
                  "Trạng thái",
                  "Ghi chú",
                ],
                ...items.map((x) => {
                  const scale = x.usd ? 100 : 1;
                  return [
                    day,
                    x.key,
                    x.usd ? "USD" : "VND",
                    x.incoming / scale,
                    x.outgoing / scale,
                    x.expected / scale,
                    x.actual === undefined ? "" : x.actual / scale,
                    x.diff === undefined ? "" : x.diff / scale,
                    locked ? "Đã chốt" : "Nháp",
                    locked ? last.note : note,
                  ];
                }),
              ])
            }
          >
            ↓ Bảng đối chiếu
          </button>
        </div>
        <p className="hint">
          Nhập số thực tế thu trừ chi trong ngày, có thể âm. Dùng số gốc USD và
          tổng quẹt POS trước phí ngân hàng. Không nhập số dư cuối tài khoản.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (locked) return;
            if (
              confirm(
                "Chốt " +
                  dateLabel(day) +
                  (diff ? " có chênh lệch" : "") +
                  "? Chỉ Admin có thể mở lại.",
              )
            )
              await send({
                op: "close",
                day,
                note,
                actual: items.map((x) => ({ key: x.key, actual: x.actual })),
              });
          }}
        >
          <div className="ledgerGrid heading">
            <span>Kênh</span>
            <span>Thu</span>
            <span>Chi</span>
            <span>Theo sổ</span>
            <span>Thực tế</span>
            <span>Chênh lệch</span>
          </div>
          {items.map((l) => (
            <div key={l.key} className="ledgerGrid">
              <b>
                {l.key}
                <small>{l.count} phiếu</small>
              </b>
              <span data-title="Thu">{unit(l.incoming, l.usd)}</span>
              <span data-title="Chi">{unit(l.outgoing, l.usd)}</span>
              <strong data-title="Theo sổ">{unit(l.expected, l.usd)}</strong>
              <span data-title="Thực tế">
                {locked && l.actual !== undefined ? (
                  unit(l.actual, l.usd)
                ) : (
                  <input
                    type="number"
                    aria-label={"Thực tế " + l.key}
                    step={l.usd ? "0.01" : "1"}
                    required
                    disabled={locked}
                    placeholder={l.usd ? "USD" : "VND"}
                    value={values[l.key] ?? ""}
                    onChange={(e) => V({ ...values, [l.key]: e.target.value })}
                  />
                )}
              </span>
              <b data-title="Chênh lệch" className={l.diff ? "red" : "green"}>
                {l.diff === undefined ? "—" : unit(l.diff, l.usd)}
              </b>
            </div>
          ))}
          {!items.length && (
            <div className="empty">Chưa có giao dịch trực tiếp đã duyệt.</div>
          )}
          <p className="hint">
            Phụ thu POS đã tính trong thu trực tiếp · {vnd(data.fees)}. Tiền
            phòng đã duyệt trên tất cả kênh · {vnd(data.base)}.
          </p>
          <p className="tip">
            Theo dõi riêng ngoài quỹ trực tiếp · OTA thu hộ {vnd(data.ota)} ·
            Khác {vnd(data.other)}. Sổ này chưa cộng chi phí tháng và thanh toán
            Host.
          </p>
          {locked ? (
            <div className="between">
              <b>
                Đã chốt bởi {last.by} · {stamp(last.stamp)} ·{" "}
                {last.note || "Khớp sổ"}
              </b>
              {state.me.role === "admin" && (
                <button
                  type="button"
                  className="red"
                  onClick={() => {
                    const reason = prompt(
                      "Mở lại ngày " +
                        dateLabel(day) +
                        " để điều chỉnh. Nhập lý do",
                    )?.trim();
                    if (reason) void send({ op: "reopen", day, note: reason });
                  }}
                >
                  Mở lại ngày
                </button>
              )}
            </div>
          ) : (
            <div className="closeRow">
              <input
                aria-label="Ghi chú chốt"
                maxLength={500}
                placeholder={
                  diff ? "Bắt buộc giải thích chênh lệch" : "Ghi chú chốt ngày"
                }
                value={note}
                required={diff}
                onChange={(e) => N(e.target.value)}
              />
              <button
                className="main"
                disabled={
                  data.pending > 0 ||
                  missing ||
                  day > state.today ||
                  (diff && !note.trim())
                }
              >
                Chốt ngày {dateLabel(day)}
              </button>
            </div>
          )}
          {!!data.pending && (
            <p className="warn">
              Còn {data.pending} phiếu chờ. Mở mục Duyệt để xử lý.
            </p>
          )}
          {!locked && diff && (
            <p className="warn">
              Có chênh lệch. Kiểm tra lại và ghi rõ lý do nếu vẫn chốt.
            </p>
          )}
        </form>
        {last && (
          <details>
            <summary>Lịch sử chốt và mở lại</summary>
            {b.closings
              .filter((x) => x.day === day)
              .sort((x, y) => y.rev - x.rev)
              .map((x) => (
                <div key={x.id}>
                  <p>
                    {stamp(x.stamp)} · {x.by} ·{" "}
                    {x.kind === "close" ? "Chốt" : "Mở lại"} · {x.note}
                  </p>
                  {x.lines.map((l) => (
                    <small key={l.key}>
                      {l.key} · Thực tế {unit(l.actual, l.usd)} · Lệch{" "}
                      {unit(l.actual - l.expected, l.usd)}
                    </small>
                  ))}
                </div>
              ))}
          </details>
        )}
      </section>
      <ReviewList
        props={props}
        entries={entries.filter((e) => vnDay(e.r.stamp) === day)}
        selected=""
      />
    </>
  );
}
export default function Finance(props: Props) {
  useEffect(() => {
    const menu = document.querySelector<HTMLElement>(".tm.moneyPage > header");
    const selected = menu?.querySelector<HTMLElement>("button.go");
    if (menu && selected && menu.scrollWidth > menu.clientWidth)
      menu.scrollLeft +=
        selected.getBoundingClientRect().left -
        menu.getBoundingClientRect().left -
        menu.clientWidth / 2 +
        selected.offsetWidth / 2;
  }, [props.tab]);

  const { state, tab, initial, send } = props,
    b = state.board;
  const [day, D] = useState(props.focus?.day || state.today),
    [order, O] = useState(initial);
  const review = tab === "Duyệt",
    book = tab === "Sổ quỹ",
    spend = tab === "Phiếu chi";
  const lookup = new Map(b.rooms.map((r) => [r.id, r.code])),
    orders = new Map(b.orders.map((o) => [o.id, o]));
  const entries: Entry[] = [
    ...b.receipts
      .filter((r) => !!r.method)
      .map((r) => {
        const o = orders.get(r.order);
        return {
          r,
          out: false,
          who: o?.name || "Khách",
          label: r.order,
          room: Array.from(
            new Set(o?.stays.map((s) => lookup.get(s.room)).filter(Boolean)),
          ).join(", "),
        };
      }),
    ...b.payments.map((r: Payment) => ({
      r,
      out: true,
      who: r.payee,
      label: r.category,
      room: lookup.get(r.roomId) || "",
    })),
  ].sort((x, y) => y.r.stamp.localeCompare(x.r.stamp));
  return (
    <div className="rgMoney">
      <div className="between mast">
        <div>
          <small>RIVERGATE / TÀI CHÍNH · V1.8D</small>
          <h1>
            {book
              ? "Sổ quỹ theo ngày"
              : review
                ? "Kế toán duyệt"
                : spend
                  ? "Chi phát sinh"
                  : "Thu tiền khách"}
          </h1>
        </div>
        {book ? (
          <div className="actions">
            <input
              aria-label="Ngày đối chiếu"
              type="date"
              max={state.today}
              value={day}
              onChange={(e) => {
                if (e.target.value) D(e.target.value);
              }}
            />
            <button onClick={() => D(state.today)}>Hôm nay</button>
          </div>
        ) : (
          <span>{dateLabel(state.today)} · Giờ Việt Nam</span>
        )}
      </div>
      {book ? (
        <Reconcile
          props={props}
          day={day}
          entries={entries}
          key={day + state.rev}
        />
      ) : review ? (
        <ReviewList props={props} entries={entries} selected="" />
      ) : (
        <div className="columns">
          {state.closed ? (
            <section className="card">
              <h2>Ngày đã chốt</h2>
              <p>Liên hệ Admin nếu cần mở lại ngày.</p>
            </section>
          ) : spend ? (
            <Spend {...props} />
          ) : (
            <Cash
              admin={state.me.role === "admin"}
              name={state.me.display_name}
              orders={b.orders}
              rows={b.receipts}
              accounts={b.accounts}
              qrAccounts={b.qrAccounts || []}
              saveQR={(label, bank) => send({ op: "receiveQR", label, bank })}
              initial={initial}
              selectOrder={O}
              write={async (rows, _, accounts) =>
                accounts.length > b.accounts.length
                  ? send({ op: "account", label: accounts.at(-1) })
                  : send({ op: "collect", receipt: rows[0] })
              }
            />
          )}
          <ReviewList
            props={props}
            entries={entries.filter((e) => e.out === spend)}
            selected={spend ? "" : order}
          />
        </div>
      )}
    </div>
  );
}
