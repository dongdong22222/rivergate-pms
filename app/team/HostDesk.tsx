"use client";
import { useMemo, useState, useEffect, useRef, type ReactNode } from "react";
import { kinds, uid, nights } from "../schedule";
import { dateLabel as date, vnd } from "./ledger";
import { mayReport } from "./insights";
import {
  hostLedger,
  sums,
  distribute,
  payCode,
  type HostLine,
} from "./hostLedger";
import type { State, Host, HostPay } from "./model";
type Send = (p: Record<string, unknown>) => Promise<boolean>;
const methods = ["Chuyển khoản", "Tiền mặt"];
const paths = {
  plus: "M12 5v14M5 12h14",
  cash: "M20 8V5H5a2 2 0 0 0 0 4h16v11H5a2 2 0 0 1-2-2V7m18 6h-5v3h5",
  paid: "M21 12a9 9 0 1 1-4-7.5M8 11l4 4 9-10",
  rent: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h5",
  chart: "M3 17l7-7 4 4 7-9m-6 0h6v6M3 21h18",
  search: "M17 10A7 7 0 1 1 3 10a7 7 0 1 1 14 0Zm-2 5 6 6",
  home: "M3 10l9-7 9 7v11h-7v-7h-4v7H3z",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  users:
    "M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 20a7 6 0 0 1 14 0m0-16a4 4 0 0 1 0 8m2 3q3 1 3 5",
  time: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2",
  close: "M6 6l12 12M18 6 6 18",
};
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="17"
      height="17"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      stroke="currentColor"
    >
      <path d={paths[name]} />
    </svg>
  );
}
function Buildings() {
  return (
    <svg
      aria-hidden="true"
      className="hsSky"
      width="212"
      height="114"
      viewBox="0 0 212 114"
      fill="none"
    >
      <circle cx="102" cy="63" r="58" fill="#e6f7f4" />
      <circle cx="158" cy="27" r="12" fill="#fae1a5" />
      <path
        d="M11 102h190M19 107h170M44 97V47l36-9v59m57 0V52l38 12v33"
        stroke="#86bab8"
        fill="#c6eeee"
      />
      <path
        d="M77 99V24l28-14 24 11v78"
        fill="#f4fffc"
        stroke="#2a8883"
        strokeWidth="2"
      />
      <path d="M105 11v88h24V22z" fill="#158278" />
      <path
        d="M86 33h11m-11 12h11m-11 12h11m-11 12h11m-11 12h11"
        stroke="#65c6b7"
        strokeWidth="6"
      />
      <path
        d="M112 31h10m-10 12h10m-10 12h10m-10 12h10m-10 12h10"
        stroke="#79dfc6"
        strokeWidth="5"
      />
      <path
        d="M53 58h14m-14 9h14m80 2h17m-17 9h17"
        stroke="#5caba9"
        strokeWidth="4"
      />
      <path
        d="M30 100c-11-19 4-28 15-10q7-27 21 0 14-14 17 10zm99 0q4-17 16-8 12-21 23-4 17-21 18 12"
        fill="#43ae99"
      />
    </svg>
  );
}
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const last = document.activeElement as HTMLElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      last?.focus();
    };
  }, []);
  return (
    <div
      className="hsShade"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
        if (e.key !== "Tab") return;
        const list = Array.from(
          ref.current!.querySelectorAll<HTMLElement>(
            "button:enabled,input:enabled,textarea:enabled,select:enabled",
          ),
        );
        if (
          e.shiftKey &&
          (document.activeElement === list[0] ||
            document.activeElement === ref.current)
        ) {
          e.preventDefault();
          list.at(-1)?.focus();
        } else if (!e.shiftKey && document.activeElement === list.at(-1)) {
          e.preventDefault();
          list[0]?.focus();
        }
      }}
    >
      <div
        className="hsDialog"
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="hsHead">
          <h2>{title}</h2>
          <button type="button" aria-label="Đóng" onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
function PartnerForm({
  partners,
  initial,
  editing,
  send,
  done,
  close,
}: {
  partners: Host[];
  initial: string;
  editing: boolean;
  send: Send;
  done: (id: string) => void;
  close: () => void;
}) {
  const [id, set] = useState(initial),
    host = partners.find((h) => h.id === id);
  return (
    <Modal
      title={editing ? "Thông tin Host" : "Thêm căn thuê ngoài"}
      close={close}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const values = Object.fromEntries(new FormData(e.currentTarget));
          if (
            await send({
              ...values,
              op: editing ? "editHost" : "host",
              hostId: id,
              name: editing ? values.name : host?.name || values.name,
            })
          )
            done(id);
        }}
      >
        <div className="hsFields">
          {!editing && (
            <label className="hsFull">
              Đối tác
              <select value={id} onChange={(e) => set(e.target.value)}>
                <option value="">＋ Tạo Host mới</option>
                {partners.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} · {h.phone}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(!id || editing) && (
            <>
              <label>
                Tên Host
                <input
                  name="name"
                  required
                  maxLength={100}
                  defaultValue={host?.name}
                  placeholder="Họ tên đối tác"
                />
              </label>
              <label>
                Điện thoại
                <input
                  name="phone"
                  type="tel"
                  maxLength={32}
                  defaultValue={host?.phone}
                  placeholder="Số liên hệ"
                />
              </label>
              <label className="hsFull">
                Ghi chú
                <input
                  name="note"
                  defaultValue={host?.note}
                  maxLength={300}
                  placeholder="Thông tin cần lưu ý"
                />
              </label>
            </>
          )}
          {!editing && (
            <>
              <label>
                Mã căn
                <input
                  name="code"
                  required
                  maxLength={8}
                  placeholder="Ví dụ B18.05"
                />
              </label>
              <label>
                Loại căn
                <select name="type">
                  {kinds.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <p className="hsDesc hsFull">
                Sau khi thêm căn, vào Lịch để xếp khách và nhập giá thuê cho
                từng chặng.
              </p>
            </>
          )}
        </div>
        <footer>
          <button type="button" onClick={close}>
            Hủy
          </button>
          <button className="hsMain">
            {editing ? "Lưu thay đổi" : "Thêm căn"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
const num = (n: number) => (n ? n.toLocaleString("vi-VN") : "");
function CashInput({
  label,
  value,
  change,
}: {
  label: string;
  value: number;
  change: (n: number) => void;
}) {
  return (
    <input
      aria-label={label}
      inputMode="numeric"
      placeholder="0"
      autoComplete="off"
      value={num(value)}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const v = e.currentTarget.value.trim().replaceAll(".", "");
        if (/^\d{0,12}$/.test(v)) change(Number(v));
      }}
    />
  );
}
function SettleForm({
  all,
  partners,
  initial,
  focus,
  day,
  send,
  close,
  done,
}: {
  all: HostLine[];
  partners: Host[];
  initial: string;
  focus?: string;
  day: string;
  send: Send;
  close: () => void;
  done: (id: string) => void;
}) {
  const [id, set] = useState(initial),
    [token] = useState(uid),
    [method, via] = useState(methods[0]);
  const rows = useMemo(
    () => all.filter((x) => x.host.id === id && x.due > 0),
    [all, id],
  );
  const [picked, choose] = useState(
    () =>
      new Set(
        rows.filter((x) => !focus || focus === x.stay.id).map((x) => x.stay.id),
      ),
  );
  const [amounts, split] = useState(
    () =>
      new Map(
        rows
          .filter((x) => picked.has(x.stay.id))
          .map((x) => [x.stay.id, x.due]),
      ),
  );
  const [input, write] = useState<number | null>(null);
  const chosen = rows.filter((x) => picked.has(x.stay.id)),
    cap = sums(chosen).due;
  const parts = chosen
    .map((x) => ({
      orderId: x.order.id,
      stayId: x.stay.id,
      amount: amounts.get(x.stay.id) || 0,
    }))
    .filter((x) => x.amount > 0);
  const total = parts.reduce((v, x) => v + x.amount, 0);
  const invalid =
    chosen.some((x) => (amounts.get(x.stay.id) || 0) > x.due) ||
    (input !== null && input > cap) ||
    total > 999999999999;
  const options = new Set(all.filter((x) => x.due > 0).map((x) => x.host.id));
  const partner = partners.find((h) => h.id === id);
  const select = (next: HostLine[]) => {
    choose(new Set(next.map((x) => x.stay.id)));
    split(new Map(next.map((x) => [x.stay.id, x.due])));
    write(null);
  };
  return (
    <Modal title="Ghi trả Host" close={close}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const note = new FormData(e.currentTarget).get("note");
          if (
            !partner ||
            invalid ||
            !total ||
            !confirm(
              "Xác nhận đã trả " +
                vnd(total) +
                " cho " +
                partner.name +
                " qua " +
                method.toLowerCase() +
                " (" +
                parts.length +
                " chặng)?",
            )
          )
            return;
          if (
            await send({
              op: "payHost",
              id: token,
              hostId: id,
              method,
              note,
              amount: total,
              parts,
            })
          )
            done(id);
        }}
      >
        <div className="hsFields">
          <label>
            Host
            <select
              aria-label="Chọn Host nhận tiền"
              value={id}
              required
              onChange={(e) => {
                const h = e.target.value;
                set(h);
                select(all.filter((x) => x.host.id === h && x.due > 0));
              }}
            >
              <option value="" disabled>
                Chọn một Host
              </option>
              {partners
                .filter((h) => options.has(h.id))
                .map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} · {h.phone}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Hình thức
            <select value={method} onChange={(e) => via(e.target.value)}>
              {methods.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          {id && (
            <>
              <div className="hsFull hsAlloc">
                <label>
                  Số tiền đã trả lần này (đ)
                  <CashInput
                    label="Tổng trả lần này"
                    value={input ?? total}
                    change={(n) => {
                      write(n);
                      split(distribute(chosen, n));
                    }}
                  />
                </label>
                <div>
                  <small>Nợ các chặng đã chọn</small>
                  <strong>{vnd(cap)}</strong>
                </div>
              </div>
              <p className="hsFull hsDesc">
                Nhập tổng để trả chặng đến sớm nhất trước, hoặc sửa trực tiếp
                từng dòng. Chỉ ghi các dòng có số tiền lớn hơn 0.
              </p>
              <div className="hsFull hsBreak">
                <label className="hsCheck">
                  <input
                    type="checkbox"
                    checked={!!rows.length && rows.length === chosen.length}
                    onChange={(e) => select(e.target.checked ? rows : [])}
                  />
                  Chọn tất cả · {rows.length} chặng
                </label>
                {rows.map(({ order, stay, unit, due }) => {
                  const has = picked.has(stay.id);
                  return (
                    <div className="hsAllocation" key={stay.id}>
                      <label className="hsCheck">
                        <input
                          type="checkbox"
                          checked={has}
                          onChange={() => {
                            const next = new Set(picked);
                            if (has) next.delete(stay.id);
                            else next.add(stay.id);
                            choose(next);
                            split(new Map(amounts).set(stay.id, has ? 0 : due));
                            write(null);
                          }}
                        />
                        <span>
                          {order.id} · {unit.code}
                          <small>
                            {date(stay.start)} · Nợ {vnd(due)}
                          </small>
                        </span>
                      </label>
                      {has && (
                        <div>
                          <CashInput
                            label={"Trả " + order.id + " " + unit.code}
                            value={amounts.get(stay.id) || 0}
                            change={(n) => {
                              split(new Map(amounts).set(stay.id, n));
                              write(null);
                            }}
                          />
                          {(amounts.get(stay.id) || 0) > due && (
                            <small className="hsBad">Vượt nợ</small>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              {invalid && (
                <p role="alert" className="hsFull hsBad">
                  Số tiền vượt mức cho phép. Kiểm tra tổng và từng chặng.
                </p>
              )}
              <label className="hsFull">
                Ghi chú hoặc mã giao dịch
                <input
                  key={id}
                  name="note"
                  maxLength={300}
                  placeholder="Tùy chọn"
                />
              </label>
            </>
          )}
          <p className="hsFull hsDesc">
            {date(day)} · Chỉ ghi nhận khoản đã trả. Hệ thống không chuyển tiền
            và không cộng khoản này vào sổ quỹ trực tiếp.
          </p>
        </div>
        <footer>
          <span>
            <small>{parts.length} chặng · Trả lần này</small>
            <strong>{vnd(total)}</strong>
          </span>
          <button type="button" onClick={close}>
            Hủy
          </button>
          <button className="hsMain" disabled={!total || invalid}>
            Xác nhận ghi trả
          </button>
        </footer>
      </form>
    </Modal>
  );
}
function PaymentRecord({
  p,
  admin,
  send,
  close,
}: {
  p: HostPay;
  admin: boolean;
  send: Send;
  close: () => void;
}) {
  const [cancel, setCancel] = useState(false);
  return (
    <Modal title={"Phiếu " + payCode(p)} close={close}>
      <div className="hsFields">
        <div>
          <small>Host khi ghi phiếu</small>
          <strong>{p.hostName}</strong>
        </div>
        <div>
          <small>{p.method}</small>
          <strong>{vnd(p.amount)}</strong>
        </div>
        <p className="hsFull">
          {p.by} ·{" "}
          {new Date(p.stamp).toLocaleString("vi-VN", {
            timeZone: "Asia/Ho_Chi_Minh",
          })}{" "}
          {p.note && " · " + p.note}
        </p>
        <div className="hsFull hsBreak">
          {p.parts.map((x) => (
            <div className="hsAllocation" key={x.stayId}>
              <div>
                {x.orderId} · {x.code}
                <small>
                  {date(x.start)} → {date(x.end)}
                </small>
              </div>
              <b>{vnd(x.amount)}</b>
            </div>
          ))}
        </div>
        {p.voided && (
          <div className="hsFull hsBad">
            Đã hủy · {p.voided.by} ·{" "}
            {new Date(p.voided.stamp).toLocaleString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
            })}
            <p>{p.voided.reason}</p>
          </div>
        )}
      </div>
      {admin && !p.voided && cancel ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const reason = new FormData(e.currentTarget).get("reason");
            if (
              confirm(
                "Hủy cả phiếu và cộng lại " + vnd(p.amount) + " vào công nợ?",
              ) &&
              (await send({ op: "voidHost", id: p.id, reason }))
            )
              close();
          }}
        >
          <label className="hsReason">
            Lý do hủy phiếu
            <input name="reason" required maxLength={300} />
          </label>
          <footer>
            <button type="button" onClick={() => setCancel(false)}>
              Quay lại
            </button>
            <button className="hsBad">Xác nhận hủy</button>
          </footer>
        </form>
      ) : (
        <footer>
          {admin && !p.voided && (
            <button className="hsBad" onClick={() => setCancel(true)}>
              Hủy phiếu
            </button>
          )}
          <button onClick={close}>Đóng</button>
        </footer>
      )}
    </Modal>
  );
}
const norm = (s: string) =>
  s
    .normalize("NFD")
    .toLowerCase()
    .replace(/[\u0300-\u036f\s.]/g, "")
    .replaceAll("đ", "d");
type Popup =
  | { mode: "edit" | "add" | "pay"; hostId: string; focus?: string }
  | { mode: "receipt"; id: string };
export default function HostDesk({
  initialOrder,
  state,
  manage,
  settle,
  send,
}: {
  state: State;
  initialOrder?: string;
  manage: boolean;
  settle: boolean;
  send: Send;
}) {
  const [tab, show] = useState(settle ? "Booking" : "Đối tác"),
    [host, filter] = useState(""),
    [status, pick] = useState(""),
    [search, find] = useState(initialOrder || ""),
    [limit, more] = useState(60);
  const [popup, open] = useState<Popup | null>(null),
    [exporting, wait] = useState(false),
    [error, fail] = useState("");
  const { lines, partners, payments, units } = useMemo(
    () => hostLedger(state.board),
    [state.board],
  );
  const financial = mayReport(state.me),
    admin = state.me.role === "admin";
  const data = useMemo(() => {
    const map = new Map(
      partners.map((h) => [
        h.id,
        { h, lines: [] as HostLine[], units: [] as typeof units },
      ]),
    );
    for (const x of lines) map.get(x.host.id)?.lines.push(x);
    for (const r of units) map.get(r.hostId)?.units.push(r);
    return [...map.values()]
      .map((x) => ({ ...x, stats: sums(x.lines) }))
      .sort((a, b) => (settle ? b.stats.due - a.stats.due : 0));
  }, [lines, units, partners, settle]);
  const selected = data.find((x) => x.h.id === host),
    scope = selected?.lines ?? lines;
  const history = host ? payments.filter((p) => p.hostId === host) : payments,
    summary = sums(scope);
  const change = (t: string, h = host) => {
    show(t);
    filter(h);
    find("");
    pick("");
    more(60);
    fail("");
  };
  const term = norm(search);
  const matches = (...args: string[]) =>
    !term || norm(args.join(" ")).includes(term);
  const shown = scope.filter(
    (x) =>
      (!status ||
        (status === "open"
          ? x.due > 0
          : status === "part"
            ? x.due > 0 && x.stay.sent > 0
            : x.due === 0)) &&
      matches(x.order.id, x.host.name, x.order.name, x.unit.code),
  );
  const records = history.filter((p) =>
    matches(
      payCode(p),
      p.hostName,
      p.note,
      ...p.parts.flatMap((x) => [x.orderId, x.code]),
    ),
  );
  const prior = scope.filter(
    (x) => x.legacy > 0 && matches(x.host.name, x.order.id, x.unit.code),
  );
  const directory = data.filter(
    (x) =>
      (!host || host === x.h.id) &&
      matches(x.h.name, x.h.phone, ...x.units.map((u) => u.code)),
  );
  const size =
    tab === "Booking"
      ? shown.length
      : tab === "Đối tác"
        ? directory.length
        : records.length + prior.length;
  const totalHosts = selected ? 1 : partners.length;
  const owing = data.filter((x) => x.stats.due > 0);
  const pay = (id: string, focus?: string) =>
    open({
      mode: "pay",
      hostId: id || (owing.length === 1 ? owing[0].h.id : ""),
      focus,
    });
  const close = () => open(null);
  const current =
    popup?.mode === "receipt" ? history.find((p) => p.id === popup.id) : null;
  async function download() {
    wait(true);
    fail("");
    try {
      const { workbook } = await import("./hostExcel");
      const url = URL.createObjectURL(workbook(scope, history, financial));
      const a = document.createElement("a");
      a.download =
        "RiverGate-Host-" +
        (host ? "doi-tac-" : "tat-ca-") +
        state.today +
        ".xlsx";
      a.href = url;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      fail("Chưa xuất được Excel. Hãy thử lại.");
    } finally {
      wait(false);
    }
  }
  const add = (id: string) => open({ mode: "add", hostId: id });
  const count = selected?.units.length ?? units.length;
  const f = financial
    ? ({
        name: "Lãi gộp dự kiến",
        value: vnd(summary.margin),
        icon: "chart",
        detail: "Gross phân bổ trừ tiền thuê",
      } as const)
    : ({
        name: "Căn thuê ngoài",
        value: count,
        icon: "home",
        detail: totalHosts + " Host",
      } as const);
  const stats = settle
    ? ([
        {
          name: "Còn nợ Host",
          value: vnd(summary.due),
          icon: "cash",
          detail: summary.open + " chặng chưa trả đủ",
        },
        {
          name: "Tổng tiền thuê",
          value: vnd(summary.cost),
          icon: "rent",
          detail: scope.length + " chặng · " + count + " căn",
        },
        {
          name: "Đã trả",
          value: vnd(summary.sent),
          icon: "paid",
          detail:
            history.filter((p) => !p.voided).length +
            " phiếu" +
            (scope.some((x) => x.legacy > 0) ? " + số đã trả trước V1.7C" : ""),
        },
        f,
      ] as const)
    : ([] as const);
  return (
    <section className="hsDesk">
      <div className="hsTitle">
        <div>
          <div className="hsEyebrow">
            RIVERGATE · {totalHosts} HOST · {count} CĂN
          </div>
          <h1>{settle ? "Công nợ Host" : "Host & căn thuê ngoài"}</h1>
        </div>
        <div className="hsActions">
          {settle && (
            <button
              onClick={download}
              disabled={exporting || (!scope.length && !history.length)}
              title="Toàn bộ công nợ và lịch sử theo Host đang chọn"
            >
              <Icon name="download" />
              {exporting ? "Đang xuất…" : "Xuất Excel"}
            </button>
          )}
          {manage && (
            <button
              className={!summary.due || !settle ? "hsMain" : ""}
              onClick={() => add(host)}
            >
              <Icon name="plus" />
              Thêm căn Host
            </button>
          )}
          {settle && summary.due > 0 && (
            <button
              className="hsMain"
              onClick={() => pay(host)}
              disabled={state.closed}
            >
              <Icon name="cash" />
              Ghi trả Host
            </button>
          )}
        </div>
      </div>
      {error && <p className="hsBad">{error}</p>}
      {settle && state.closed && (
        <p className="hsInfo">
          Ngày {date(state.today)} đã chốt. Liên hệ Admin nếu cần ghi trả hôm
          nay.
        </p>
      )}
      {settle && (
        <div className="hsStats">
          {stats.map((x, i) => (
            <div key={x.name}>
              <div>
                <span>{x.name}</span>
                <i>
                  <Icon name={x.icon} />
                </i>
              </div>
              <strong
                className={
                  i === 3 && financial && summary.margin < 0 ? "hsBad" : ""
                }
              >
                {x.value}
              </strong>
              <small>{x.detail}</small>
            </div>
          ))}
        </div>
      )}
      <div className="hsPanel">
        <div className="hsTool">
          <div className="hsSwitch">
            {(settle ? ["Booking", "Đối tác", "Lịch sử"] : ["Đối tác"]).map(
              (t) => (
                <button
                  key={t}
                  aria-pressed={t === tab}
                  onClick={() => change(t)}
                >
                  <Icon
                    name={
                      t === "Booking"
                        ? "rent"
                        : t === "Đối tác"
                          ? "users"
                          : "time"
                    }
                  />
                  {t}
                </button>
              ),
            )}
          </div>
          {partners.length > 0 && (
            <div className="hsFilters">
              <select
                aria-label="Lọc theo Host"
                value={host}
                onChange={(e) => change(tab, e.target.value)}
              >
                <option value="">Tất cả Host</option>
                {partners.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} · {h.phone}
                  </option>
                ))}
              </select>
              {tab === "Booking" && (
                <select
                  aria-label="Trạng thái thanh toán"
                  value={status}
                  onChange={(e) => {
                    pick(e.target.value);
                    more(60);
                  }}
                >
                  <option value="">Mọi trạng thái</option>
                  <option value="open">Còn nợ</option>
                  <option value="part">Trả một phần</option>
                  <option value="paid">Đã trả đủ</option>
                </select>
              )}
              <label className="hsSearch">
                <Icon name="search" />
                <input
                  type="search"
                  placeholder={
                    tab === "Booking"
                      ? "Booking, căn, khách, Host"
                      : tab === "Đối tác"
                        ? "Host, SĐT, mã căn"
                        : "Phiếu, căn, mã đơn"
                  }
                  aria-label="Tìm trong Host"
                  value={search}
                  onChange={(e) => {
                    find(e.target.value);
                    more(60);
                  }}
                />
              </label>
            </div>
          )}
        </div>
        {size === 0 ? (
          <div className="hsEmpty">
            <Buildings />
            <h2>
              {!partners.length
                ? "Chưa có căn thuê ngoài"
                : term || status
                  ? "Không có kết quả"
                  : tab === "Lịch sử"
                    ? "Chưa có phiếu trả Host"
                    : "Chưa có booking thuê ngoài"}
            </h2>
            {!partners.length ? (
              <>
                <p>
                  {manage
                    ? "Thêm đối tác và căn đầu tiên. Sau đó vào Lịch để xếp khách và nhập giá thuê."
                    : "Khi lễ tân thêm căn đối tác và xếp khách, tiền thuê sẽ xuất hiện ở đây."}
                </p>
                {manage && (
                  <button className="hsMain" onClick={() => add("")}>
                    <Icon name="plus" />
                    Thêm căn đầu tiên
                  </button>
                )}
              </>
            ) : term || status ? (
              <button onClick={() => change(tab, "")}>Xóa bộ lọc</button>
            ) : (
              <>
                <p>
                  {tab === "Lịch sử"
                    ? "Sau khi ghi trả, bạn có thể mở từng phiếu để kiểm tra số tiền."
                    : "Vào Lịch, xếp khách vào căn Host và nhập giá thuê theo chặng."}
                </p>
                <button onClick={() => change("Đối tác")}>Xem đối tác</button>
              </>
            )}
          </div>
        ) : tab === "Đối tác" ? (
          <div className="hsDirectory">
            {directory.slice(0, limit).map(({ h, units, stats }) => (
              <article key={h.id}>
                <div className="hsPartner">
                  <b>{h.name.trim().slice(0, 1).toUpperCase()}</b>
                  <div>
                    <h2>{h.name}</h2>
                    <small>{h.phone || "Chưa có số điện thoại"}</small>
                  </div>
                  {manage && (
                    <button
                      onClick={() => open({ mode: "edit", hostId: h.id })}
                    >
                      Sửa
                    </button>
                  )}
                </div>
                {h.note && <p>{h.note}</p>}
                <div className="hsTags">
                  {units.map((r) => (
                    <span key={r.id}>
                      {r.code} · {r.type}
                      {!r.active || r.maintenance ? " · Tạm dừng" : ""}
                    </span>
                  ))}
                </div>
                {settle && (
                  <div className="hsBalance">
                    Còn nợ <b>{vnd(stats.due)}</b>
                  </div>
                )}
                <div className="hsActions">
                  {manage && <button onClick={() => add(h.id)}>＋ Căn</button>}
                  {settle && (
                    <button onClick={() => change("Booking", h.id)}>
                      Booking
                    </button>
                  )}
                  {settle && stats.due > 0 && (
                    <button
                      className="hsMain"
                      disabled={state.closed}
                      onClick={() => pay(h.id)}
                    >
                      Ghi trả
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : tab === "Booking" ? (
          <div className="hsTable">
            <table>
              <thead>
                <tr>
                  <th>Booking / Khách</th>
                  <th>Host / Căn</th>
                  <th>Thời gian ở</th>
                  <th className="hsN">Tiền thuê</th>
                  <th className="hsN">Đã trả</th>
                  <th className="hsN">Còn nợ</th>
                  {financial && <th className="hsN">Lãi dự kiến</th>}
                  <th>Thanh toán</th>
                </tr>
              </thead>
              <tbody>
                {shown.slice(0, limit).map((x) => (
                  <tr key={x.stay.id}>
                    <td>
                      <strong>{x.order.id}</strong>
                      <small>{x.order.name}</small>
                    </td>
                    <td>
                      <b>{x.host.name}</b>
                      <small>
                        {x.unit.code} · {x.unit.type}
                      </small>
                    </td>
                    <td>
                      {date(x.stay.start)}
                      <small>
                        → {date(x.stay.end)} ·{" "}
                        {nights(x.stay.start, x.stay.end)} đêm
                      </small>
                    </td>
                    <td className="hsN" data-label="Tiền thuê">
                      {vnd(x.stay.cost)}
                    </td>
                    <td className="hsN" data-label="Đã trả">
                      {vnd(x.stay.sent)}
                    </td>
                    <td className="hsN" data-label="Còn nợ">
                      <b className={x.due ? "hsOwe" : "hsGood"}>{vnd(x.due)}</b>
                      {x.due > 0 && x.stay.sent > 0 && (
                        <small>Trả một phần</small>
                      )}
                    </td>
                    {financial && (
                      <td className="hsN" data-label="Lãi dự kiến">
                        <b
                          className={
                            x.gross >= x.stay.cost ? "hsGood" : "hsBad"
                          }
                        >
                          {vnd(x.gross - x.stay.cost)}
                        </b>
                        <small>Gross {vnd(x.gross)}</small>
                      </td>
                    )}
                    <td>
                      {x.due > 0 ? (
                        <button
                          disabled={state.closed}
                          onClick={() => pay(x.host.id, x.stay.id)}
                        >
                          Ghi trả
                        </button>
                      ) : (
                        <span className="hsPill">✓ Đã đủ</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="hsList">
            {records.slice(0, limit).map((p) => (
              <button
                className="hsEntry"
                key={p.id}
                onClick={() => open({ mode: "receipt", id: p.id })}
              >
                <span>
                  <b>
                    {payCode(p)} · {p.hostName}
                  </b>
                  <small>
                    {date(p.day)} · {p.by}
                  </small>
                </span>
                <span>
                  {p.method} · {p.parts.length} chặng
                  <small>{p.note || p.parts[0]?.orderId}</small>
                </span>
                <span className={p.voided ? "hsBad" : "hsGood"}>
                  <b>{vnd(p.amount)}</b>
                  <small>{p.voided ? "Đã hủy" : "Xem chi tiết →"}</small>
                </span>
              </button>
            ))}
            {prior.slice(0, Math.max(0, limit - records.length)).map((x) => (
              <div className="hsEntry" key={x.stay.id}>
                <span>
                  <b>
                    {x.host.name} · {x.order.id}
                  </b>
                  <small>{x.unit.code}</small>
                </span>
                <span>
                  Đã trả trước V1.7C<small>Chưa có chi tiết từng lần</small>
                </span>
                <b>{vnd(x.legacy)}</b>
              </div>
            ))}
          </div>
        )}
        {size > limit && (
          <div className="hsMore">
            <button onClick={() => more(limit + 60)}>
              Xem thêm · {limit}/{size}
            </button>
          </div>
        )}
      </div>
      {settle && (
        <p className="hsNote">
          Tổng và Excel theo Host đã chọn, gồm mọi chặng chưa hủy. Bộ lọc trạng
          thái và tìm kiếm chỉ áp dụng cho danh sách.
          {financial &&
            " Lãi dự kiến = Gross phân bổ theo đêm căn trừ giá thuê Host, chưa trừ hoa hồng OTA."}
        </p>
      )}
      {(popup?.mode === "add" || popup?.mode === "edit") && manage && (
        <PartnerForm
          initial={popup.hostId}
          partners={partners}
          editing={popup.mode === "edit"}
          send={send}
          close={close}
          done={(id) => {
            close();
            change("Đối tác", id);
          }}
        />
      )}
      {popup?.mode === "pay" && settle && (
        <SettleForm
          all={lines}
          partners={partners}
          initial={popup.hostId}
          focus={popup.focus}
          day={state.today}
          send={send}
          close={close}
          done={(id) => {
            close();
            change("Lịch sử", id);
          }}
        />
      )}
      {current && (
        <PaymentRecord p={current} admin={admin} send={send} close={close} />
      )}
    </section>
  );
}
