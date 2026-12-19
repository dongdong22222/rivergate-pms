"use client";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { kinds } from "../schedule";
import { balance, type Lease } from "../Lease";
import { dateLabel as date, vnd } from "./ledger";
import type { Room, State } from "./model";
import {
  applies,
  billing,
  charges,
  columns,
  dayIn,
  fromExcel,
  makeBill,
  norm,
  ownerKey,
  problem,
  status,
  type Bill,
} from "./rent";
import "./property.css";
import { QrButton, BankFields } from "./qr/TransferView";
import { emptyBank, sameBank, bankError, bankLine } from "./qr/transfer";

type Send = (p: Record<string, unknown>) => Promise<boolean>;
type Item = { room: Room; m: string; b: Bill; saved: boolean };
const sum = <T,>(rows: T[], value: (r: T) => number) =>
  rows.reduce((a, r) => a + value(r), 0);
const total = (b: Bill, paid = false) =>
  b.amounts.reduce((a, v, i) => a + (paid && !b.paid[i] ? 0 : Number(v)), 0);
const left = (b: Bill) => total(b) - total(b, true);
const blank: Room = {
  code: "",
  id: "",
  active: true,
  kind: "internal",
  maintenance: false,
  hostId: "",
  type: kinds[0],
  monthlyRent: 0,
  lease: {},
  property: "RiverGate",
  note: "",
};
const statuses = ["Kinh doanh", "Bảo trì", "Đã trả nhà"];
function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const old = document.activeElement as HTMLElement | null;
    root.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      old?.focus();
    };
  }, []);
  return (
    <div className="pvShade">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="pvSheet"
        ref={root}
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === "Escape") close();
          if (e.key !== "Tab") return;
          const fields = Array.from(
            e.currentTarget.querySelectorAll<HTMLElement>(
              "button:enabled,input:enabled,select:enabled,textarea:enabled",
            ),
          );
          const last = fields[fields.length - 1],
            first = fields[0];
          if (
            e.shiftKey &&
            (document.activeElement === first ||
              document.activeElement === root.current)
          ) {
            last?.focus();
            e.preventDefault();
          } else if (!e.shiftKey && document.activeElement === last) {
            first?.focus();
            e.preventDefault();
          }
        }}
      >
        <div className="pvLine pvTop">
          <h2>{title}</h2>
          <button aria-label="Đóng" onClick={close}>
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
function Money({
  label,
  value,
  set,
  locked = false,
}: {
  label: string;
  value: string;
  set: (s: string) => void;
  locked?: boolean;
}) {
  return (
    <input
      aria-label={label}
      inputMode="numeric"
      placeholder="0"
      readOnly={locked}
      value={value ? Number(value).toLocaleString("vi-VN") : ""}
      onChange={(e) => {
        const s = e.target.value.replace(/[. ]/g, "");
        if (/^\d{0,12}$/.test(s)) set(s);
      }}
    />
  );
}
type EditorProps = { admin: boolean; save: Send; close: () => void };
function Contract({
  room,
  admin,
  save,
  close,
  setupQR,
}: EditorProps & { room: Room; setupQR: boolean }) {
  const qrBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (setupQR) qrBox.current?.scrollIntoView({ block: "center" });
  }, [setupQR]);
  const [r, set] = useState({
    ...room,
    ownerBank: setupQR ? emptyBank : room.ownerBank,
    lease: room.lease || {},
    note: room.note || "",
    maintenance: !!room.maintenance,
  });
  const update = (key: keyof Lease, value: string) =>
    set({ ...r, lease: { ...r.lease, [key]: value } });
  const field = (key: keyof Lease, title: string, type = "text") => (
    <label>
      {title}
      {type === "money" ? (
        <Money
          label={title}
          value={r.lease[key] || ""}
          set={(s) => update(key, s)}
        />
      ) : (
        <input
          type={type}
          min={type === "number" ? 1 : undefined}
          max={type === "number" ? 31 : undefined}
          maxLength={180}
          value={r.lease[key] || ""}
          onChange={(e) => update(key, e.target.value)}
        />
      )}
    </label>
  );
  const changed = !sameBank(room.ownerBank, r.ownerBank);
  const error =
    problem(r) ||
    (r.ownerBank &&
      (bankError(r.ownerBank) ||
        (!r.lease.owner?.trim()
          ? "Nhập tên chủ nhà trước khi lưu tài khoản."
          : !changed &&
              (room.lease?.owner?.trim() !== r.lease.owner.trim() ||
                (room.lease?.phone || "") !== (r.lease.phone || ""))
            ? "Gỡ tài khoản cũ và kiểm tra lại khi đổi chủ nhà hoặc số điện thoại."
            : "")));
  return (
    <Sheet
      title={room.id ? "Hợp đồng · " + room.code : "Thêm căn nội bộ"}
      close={close}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (
            changed &&
            !error &&
            !confirm(
              (r.ownerBank
                ? "Liên kết tài khoản nhận tiền thuê căn " +
                  r.code +
                  "?\n" +
                  bankLine(r.ownerBank)
                : "Gỡ tài khoản nhận tiền thuê căn " + r.code + "?") +
                "\nKiểm tra với chủ nhà trước khi lưu.",
            )
          )
            return;
          if (!error) void save({ op: "lease", rooms: [r] });
        }}
      >
        <div className="pvBody">
          <h3>Thông tin căn hộ</h3>
          <div className="pvGrid">
            <label>
              Mã căn
              <input
                readOnly={!!room.id}
                placeholder="A4.06"
                value={r.code}
                onChange={(e) =>
                  set({ ...r, code: e.target.value.toUpperCase().trim() })
                }
              />
            </label>
            <label>
              Loại căn
              <select
                disabled={!admin}
                value={r.type}
                onChange={(e) => set({ ...r, type: e.target.value })}
              >
                {kinds.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
            {field("block", "Tòa")}
            {field("floor", "Tầng")}
            <label>
              Trạng thái
              <select
                disabled={!admin}
                value={status(r)}
                onChange={(e) =>
                  set({
                    ...r,
                    active: e.target.value === statuses[0],
                    maintenance: e.target.value === statuses[1],
                  })
                }
              >
                {statuses.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </label>
          </div>
          <h3>Chủ nhà và thời hạn</h3>
          <div className="pvGrid">
            {field("owner", "Tên chủ nhà")}
            {field("phone", "Điện thoại", "tel")}
            {field("start", "Bắt đầu", "date")}
            {field("end", "Kết thúc", "date")}
          </div>
          <div className="rqSetup" ref={qrBox}>
            <div className="rqLine">
              <b>Chuyển khoản cho chủ nhà</b>
              {admin && (
                <button
                  type="button"
                  onClick={() =>
                    set({ ...r, ownerBank: r.ownerBank ? null : emptyBank })
                  }
                >
                  {r.ownerBank ? "Gỡ tài khoản" : "+ Tài khoản chủ nhà"}
                </button>
              )}
            </div>
            {r.ownerBank ? (
              admin ? (
                <BankFields
                  value={r.ownerBank}
                  set={(ownerBank) => set({ ...r, ownerBank })}
                />
              ) : (
                <small>{bankLine(r.ownerBank)}</small>
              )
            ) : (
              <small>
                {admin
                  ? "Thêm ngân hàng, số tài khoản và tên người nhận để tạo QR thuê nhà."
                  : "Admin chưa liên kết tài khoản chủ nhà."}
              </small>
            )}
            {r.ownerBank && (
              <small>
                Lưu hợp đồng rồi bấm QR thuê ở danh sách căn. QR chỉ gồm tiền
                thuê nhà.
              </small>
            )}
          </div>
          <h3>Tiền thuê và chi phí · VND</h3>
          <div className="pvGrid">
            <label>
              Thuê nhà / tháng
              <Money
                label="Thuê nhà / tháng"
                value={String(r.monthlyRent || "")}
                set={(s) => set({ ...r, monthlyRent: Number(s) })}
              />
            </label>
            {field("due", "Ngày trả tiền thuê (1–31)", "number")}
            {field("management", "Phí quản lý / tháng", "money")}
            {field("internet", "Internet / tháng", "money")}
            {field("deposit", "Cọc đã giao", "money")}
            {field("returned", "Cọc nhận lại", "money")}
          </div>
          <p className="pvInfo">
            Chủ nhà đang giữ <b>{vnd(balance(r.lease))}</b> tiền cọc. Nếu tháng
            thiếu ngày hẹn, hạn trả là ngày cuối tháng.
          </p>
          <label>
            Ghi chú
            <textarea
              maxLength={1000}
              value={r.note}
              onChange={(e) => set({ ...r, note: e.target.value })}
            />
          </label>
          <p>
            Thay đổi giá chỉ áp dụng cho các tháng chưa ghi chi phí. Căn bảo trì
            vẫn tính tiền theo hợp đồng.
          </p>
        </div>
        <div className="pvFoot">
          {error && <span className="pvRed">{error}</span>}
          <button type="button" onClick={close}>
            Hủy
          </button>
          <button disabled={!!error} className="pvPrimary">
            Lưu hợp đồng
          </button>
        </div>
      </form>
    </Sheet>
  );
}
function Cost({
  item,
  admin,
  save,
  close,
  today,
}: EditorProps & { item: Item; today: string }) {
  const { room, m, b: old } = item;
  const [b, set] = useState(old),
    [reason, why] = useState("");
  const update = (key: "paid" | "amounts", i: number, s: string) =>
    set({ ...b, [key]: b[key].map((x, j) => (j === i ? s : x)) });
  const undo = old.paid.some((d, i) => d && !b.paid[i]);
  return (
    <Sheet title={room.code + " · Chi phí " + date(m)} close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save({ op: "bill", id: room.id, month: m, bill: b, reason });
        }}
      >
        <div className="pvBody">
          <h3>
            {b.owner || "Chưa có tên chủ nhà"} {b.phone && " · " + b.phone}
          </h3>
          <div className="pvGrid">
            <label>
              Ngày trả tiền thuê (1–31)
              <input
                type="number"
                min={1}
                max={31}
                value={b.due}
                onChange={(e) => set({ ...b, due: e.target.value })}
              />
            </label>
            <label>
              Hạn trả<strong>{date(dayIn(m, b.due)) || "Chưa đặt"}</strong>
            </label>
          </div>
          <p className="pvInfo">
            Chỉ chọn ngày thực trả khi đã thanh toán đủ từng khoản. Để trống
            ngày nếu chưa trả. Tiền điện và nước nhập theo hóa đơn tháng.
          </p>
          <div className="pvCharge pvHead">
            <b>Khoản chi</b>
            <b>Số tiền (VND)</b>
            <b>Ngày thực trả</b>
          </div>
          {charges.map((name, i) => (
            <div className="pvCharge" key={name}>
              <b>
                {name}
                {i < 2 && <small>{i === 0 ? "Chủ nhà" : "Chung cư"}</small>}
              </b>
              <Money
                label={name}
                value={b.amounts[i]}
                locked={!!old.paid[i]}
                set={(s) => update("amounts", i, s)}
              />
              {old.paid[i] ? (
                <div>
                  <strong>{b.paid[i] ? date(b.paid[i]) : "Sẽ hủy"}</strong>
                  {admin && (
                    <button
                      className="pvLink"
                      type="button"
                      onClick={() =>
                        update("paid", i, b.paid[i] ? "" : old.paid[i])
                      }
                    >
                      {b.paid[i] ? "Hủy ghi trả" : "Giữ lại"}
                    </button>
                  )}
                </div>
              ) : (
                <input
                  type="date"
                  aria-label={"Ngày trả " + name}
                  max={today}
                  disabled={!Number(b.amounts[i]) && !b.paid[i]}
                  value={b.paid[i]}
                  onChange={(e) => update("paid", i, e.target.value)}
                />
              )}
            </div>
          ))}
          {undo && (
            <label>
              Lý do hủy ghi trả
              <input
                required
                maxLength={300}
                value={reason}
                onChange={(e) => why(e.target.value)}
              />
            </label>
          )}
          <p className="pvInfo">
            Tổng <b>{vnd(total(b))}</b> · Còn trả <b>{vnd(left(b))}</b>
          </p>
          <label>
            Ghi chú tháng
            <textarea
              maxLength={1000}
              value={b.note}
              onChange={(e) => set({ ...b, note: e.target.value })}
            />
          </label>
        </div>
        <div className="pvFoot">
          <button type="button" onClick={close}>
            Hủy
          </button>
          <button className="pvPrimary" disabled={undo && !reason.trim()}>
            Lưu chi phí
          </button>
        </div>
      </form>
    </Sheet>
  );
}
function Paste({ rooms, save, close }: EditorProps & { rooms: Room[] }) {
  const [text, edit] = useState(""),
    [msg, set] = useState("");
  const { edits, errors } = fromExcel(text, rooms);
  const template = [columns.join("\t"), ...rooms.map((r) => r.code)].join("\n");
  async function copy() {
    try {
      await navigator.clipboard.writeText(template);
      set("Đã sao chép. Dán vào ô A1 trên trang Excel trống.");
    } catch {
      edit(template);
      set("Chọn toàn bộ nội dung ô bên dưới rồi nhấn Ctrl+C để sao chép mẫu.");
    }
  }
  return (
    <Sheet title="Nhập hợp đồng từ Excel" close={close}>
      <div className="pvBody">
        <button onClick={copy}>Sao chép mẫu {rooms.length} căn</button>
        <p>
          {msg ||
            "Dán mẫu vào Excel, điền thông tin rồi sao chép cả bảng trở lại đây."}
        </p>
        <p className="pvInfo">{columns.join(" · ")}</p>
        <p>
          Giữ đúng thứ tự cột. Ô trống giữ nguyên dữ liệu cũ. Nhập tiền bằng số
          nguyên, ngày trả từ 1 đến 31, ngày hợp đồng dạng dd/mm/yyyy. Đặt cột
          điện thoại ở định dạng văn bản để giữ số 0 đầu.
        </p>
        <textarea
          rows={5}
          placeholder="Dán bảng từ Excel tại đây"
          value={text}
          onChange={(e) => edit(e.target.value)}
        />
        {errors.map((e) => (
          <p className="pvRed" key={e}>
            {e}
          </p>
        ))}
        <h3>{edits.length} căn sẽ thay đổi</h3>
        {edits.map((r) => (
          <details key={r.id}>
            <summary>
              {r.code} · {r.lease?.owner || "—"} · {vnd(r.monthlyRent)} · Ngày{" "}
              {r.lease?.due || "—"}
            </summary>
            <p>
              {r.lease?.phone} · {date(r.lease?.start || "")} –{" "}
              {date(r.lease?.end || "")} · Quản lý{" "}
              {vnd(Number(r.lease?.management || 0))} · Internet{" "}
              {vnd(Number(r.lease?.internet || 0))} · Cọc còn lại{" "}
              {vnd(balance(r.lease))}
            </p>
          </details>
        ))}
      </div>
      <div className="pvFoot">
        <button onClick={close}>Hủy</button>
        <button
          disabled={!edits.length || !!errors.length}
          className="pvPrimary"
          onClick={() => void save({ op: "lease", rooms: edits })}
        >
          Cập nhật {edits.length} căn
        </button>
      </div>
    </Sheet>
  );
}
function Table({
  labels,
  children,
}: {
  labels: string[];
  children: ReactNode;
}) {
  return (
    <div className="pvScroll">
      <table>
        <thead>
          <tr>
            {labels.map((l) => (
              <th key={l}>{l}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
function Metric({
  title,
  v,
  hint,
}: {
  title: string;
  v: string;
  hint: string;
}) {
  return (
    <div>
      <span>{title}</span>
      <b>{v}</b>
      <small>{hint}</small>
    </div>
  );
}
function due({ m, b }: Item) {
  return dayIn(m, b.due);
}
function Outstanding({
  items,
  show,
  today,
}: {
  items: Item[];
  show: (x: Item) => void;
  today: string;
}) {
  const groups = new Map<string, Item[]>();
  for (const x of items) {
    const k = ownerKey(x.room, x.b);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(x);
  }
  return (
    <div className="pvGroups">
      {Array.from(groups, ([k, a]) => (
        <details key={k}>
          <summary>
            {a[0].b.owner || "Chưa có tên · " + a[0].room.code}{" "}
            <span>
              {a[0].b.phone} · {a.length} khoản
            </span>
            <b>{vnd(sum(a, (x) => Number(x.b.amounts[0])))}</b>
          </summary>
          {a.map((x) => (
            <div className="pvLine" key={x.m + x.room.id}>
              <b>
                {x.room.code} · {date(x.m)}
              </b>
              <span className={due(x) && due(x) < today ? "pvRed" : ""}>
                {due(x) ? "Hạn " + date(due(x)) : "Chưa đặt hạn"}
              </span>
              <span>{vnd(+x.b.amounts[0])}</span>
              {x.room.ownerBank && (
                <QrButton
                  label="QR thuê"
                  qr={{ kind: "rent", id: x.room.id, month: x.m }}
                />
              )}
              <button onClick={() => show(x)}>Xem khoản</button>
            </div>
          ))}
        </details>
      ))}
    </div>
  );
}
function History({ items, show }: { items: Item[]; show: (x: Item) => void }) {
  const events = items
    .flatMap((x) => {
      const history = x.b.history || [];
      const entries = history.map((h, i) => ({ ...h, x, key: "h" + i }));
      charges.forEach((_, index) => {
        const paid = x.b.paid[index],
          prev = history.find((h) => h.index === index);
        const d = prev ? prev.was : paid;
        if (d)
          entries.push({
            x,
            index,
            key: "p" + index,
            was: "",
            amount: prev?.amount || x.b.amounts[index],
            date: d,
            by: "Bản cũ",
            stamp: "",
            reason: "",
          });
      });
      return entries;
    })
    .sort((a, b) => (b.stamp || b.date).localeCompare(a.stamp || a.date));
  return events.length ? (
    <Table
      labels={[
        "Căn",
        "Khoản chi",
        "Tháng phí",
        "Số tiền",
        "Ngày trả",
        "Người ghi",
        "Trạng thái / Lý do",
      ]}
    >
      {events.map((h) => (
        <tr key={h.x.room.id + "-" + h.x.m + h.key}>
          <td>
            <button className="pvLink" onClick={() => show(h.x)}>
              {h.x.room.code}
            </button>
          </td>
          <td>
            {charges[h.index]}
            <small>
              {h.index === 0 ? h.x.b.owner : h.index === 1 ? "Chung cư" : ""}
            </small>
          </td>
          <td>{date(h.x.m)}</td>
          <td>{vnd(+h.amount)}</td>
          <td>{date(h.date || h.was)}</td>
          <td>
            {h.by}
            <small>
              {h.stamp &&
                new Date(h.stamp).toLocaleString("vi-VN", {
                  timeZone: "Asia/Ho_Chi_Minh",
                })}
            </small>
          </td>
          <td className={h.date ? "" : "pvRed"}>
            {h.date ? "Ghi trả" : "Hủy ghi trả · " + h.reason}
          </td>
        </tr>
      ))}
    </Table>
  ) : (
    <p className="pvEmpty">Chưa có lần ghi trả nào trong các kỳ đã chọn.</p>
  );
}

export default function Properties({
  focus,
  state,
  send,
  costs,
}: {
  state: State;
  send: Send;
  costs: boolean;
  focus?: { day: string; room?: string };
}) {
  const { board, today } = state;
  const [month, period] = useState((focus?.day || today).slice(0, 7)),
    [view, tab] = useState(0),
    [q, search] = useState(
      board.rooms.find((r) => r.id === focus?.room)?.code || "",
    ),
    [type, kind] = useState(""),
    [filter, choose] = useState("");
  const [setupQR, setup] = useState(false);
  const [editing, contract] = useState<Room | null>(null),
    [bill, show] = useState<Item | null>(() => {
      const room = board.rooms.find(
        (r) => r.id === focus?.room && r.kind === "internal",
      );
      if (!costs || !room) return null;
      const entry = board.books[month]?.[room.id];
      return entry || applies(room, month)
        ? {
            room,
            b: entry ? billing(room, entry) : makeBill(room),
            saved: !!entry,
            m: month,
          }
        : null;
    }),
    [paste, excel] = useState(false);
  function close() {
    setup(false);
    contract(null);
    show(null);
    excel(false);
  }
  const editor = {
    admin: state.me.role === "admin",
    close,
    save: async (p: Record<string, unknown>) => {
      const ok = await send(p);
      if (ok) close();
      return ok;
    },
  };
  const all = board.rooms
    .filter((r) => r.kind === "internal")
    .sort((a, b) => a.code.localeCompare(b.code, "vi", { numeric: true }));
  const matching = (r: Room, b?: Bill) =>
    (!type || type === r.type) &&
    norm(
      [r.code, b ? b.owner : r.lease?.owner, b ? b.phone : r.lease?.phone].join(
        " ",
      ),
    ).includes(norm(q));
  const rooms = all.filter(
    (r) => matching(r) && (!filter || status(r) === filter),
  );
  const saved: Item[] = Object.keys(board.books)
    .filter((m) => m <= month)
    .flatMap((m) =>
      all.flatMap((room) => {
        const entry = board.books[m][room.id];
        return entry ? [{ room, b: billing(room, entry), saved: true, m }] : [];
      }),
    )
    .filter((x) => matching(x.room, x.b));
  const byDate = (a: Item, b: Item) =>
    (due(a) || "z").localeCompare(due(b) || "z");
  const debt = saved
    .filter((x) => +x.b.amounts[0] > 0 && !x.b.paid[0])
    .sort(byDate);
  const list: Item[] = all.flatMap((room) => {
    const entry = board.books[month]?.[room.id];
    return entry || applies(room, month)
      ? [
          {
            room,
            b: entry ? billing(room, entry) : makeBill(room),
            saved: !!entry,
            m: month,
          },
        ]
      : [];
  });
  const unrecorded = list.filter((x) => !x.saved);
  const noRent = unrecorded.filter((x) => !Number(x.b.amounts[0])).length;
  const bills = list
    .filter(
      (x) =>
        matching(x.room, x.b) &&
        (!filter ||
          (filter === "Chưa ghi"
            ? !x.saved
            : filter === "Còn trả"
              ? x.saved && left(x.b) > 0
              : x.saved && !left(x.b) && total(x.b) > 0)),
    )
    .sort(byDate);
  const recorded = bills.filter((x) => x.saved);
  const preview = bills.filter((x) => !x.saved);
  const overdue = debt.filter((x) => due(x) && due(x) < today);
  const main = view === 0 && !costs;
  const options = costs ? ["Chưa ghi", "Còn trả", "Đã trả"] : statuses;
  const line =
    view === 1
      ? debt.length
      : view === 2
        ? saved.length
        : main
          ? rooms.length
          : bills.length;
  return (
    <section className="rvgUnits">
      <div className="pvLine pvTitle">
        <div>
          <strong>
            RIVERGATE &nbsp; / &nbsp;{" "}
            {costs ? "CHI PHÍ THÁNG" : "CĂN HỘ NỘI BỘ"} &nbsp; · &nbsp; V1.8D
          </strong>
          <h1>{costs ? "Chi phí từng căn" : "Căn hộ và hợp đồng"}</h1>
        </div>
        <div className="pvActions">
          {!main && (
            <label>
              {costs ? "Tháng" : "Đến hết tháng"}
              <input
                type="month"
                aria-label="Tháng"
                min="2000-01"
                max="2099-12"
                value={month}
                onChange={(e) => {
                  if (/^20\d\d-(0[1-9]|1[0-2])$/.test(e.target.value))
                    period(e.target.value);
                }}
              />
            </label>
          )}
          {main && (
            <>
              <button onClick={() => excel(true)}>Nhập từ Excel</button>
              {editor.admin && (
                <button className="pvPrimary" onClick={() => contract(blank)}>
                  ＋ Thêm căn
                </button>
              )}
            </>
          )}
          {costs && (
            <button
              className="pvPrimary"
              disabled={!unrecorded.length}
              onClick={() => {
                if (
                  confirm(
                    "Ghi chi phí " +
                      date(month) +
                      " cho toàn bộ " +
                      unrecorded.length +
                      " căn chưa ghi, kể cả căn ngoài bộ lọc? Tổng dự kiến " +
                      vnd(sum(unrecorded, (x) => total(x.b))) +
                      "." +
                      (noRent
                        ? " Có " +
                          noRent +
                          " căn chưa nhập tiền thuê. Sau khi ghi, bạn phải nhập bù trong Chi phí từng căn."
                        : "") +
                      " Các khoản đã ghi giữ nguyên.",
                  )
                )
                  void send({ op: "monthly", month });
              }}
            >
              {unrecorded.length
                ? "Ghi " + unrecorded.length + " căn còn thiếu"
                : "Đã ghi đủ căn"}
            </button>
          )}
        </div>
      </div>
      {!costs && (
        <div className="pvTabs">
          {["Danh sách căn", "Công nợ chủ nhà", "Lịch sử trả tiền"].map(
            (t, i) => (
              <button
                key={t}
                aria-pressed={view === i}
                onClick={() => {
                  choose("");
                  tab(i);
                }}
              >
                {t}
              </button>
            ),
          )}
        </div>
      )}
      {view !== 2 && (
        <div className="pvMetrics">
          {main ? (
            <>
              <Metric
                title="Đang kinh doanh"
                v={
                  rooms.filter((r) => r.active).length +
                  " / " +
                  rooms.length +
                  " căn"
                }
                hint={
                  rooms.filter((r) => r.maintenance).length + " căn bảo trì"
                }
              />
              <Metric
                title="Tiền thuê / tháng"
                v={vnd(
                  sum(rooms, (r) =>
                    applies(r, today.slice(0, 7)) ? r.monthlyRent : 0,
                  ),
                )}
                hint={"Theo hợp đồng · " + date(today.slice(0, 7))}
              />
              <Metric
                title="Chủ nhà đang giữ"
                v={vnd(sum(rooms, (r) => balance(r.lease)))}
                hint="Cọc đã giao trừ cọc nhận lại"
              />
              <Metric
                title="Chưa đặt ngày trả"
                v={
                  rooms.filter(
                    (r) => !r.lease?.due && (r.active || r.maintenance),
                  ).length + " căn"
                }
                hint="Kể cả căn đang bảo trì"
              />
            </>
          ) : costs ? (
            <>
              <Metric
                title="Chi phí đã ghi"
                v={vnd(sum(recorded, (x) => total(x.b)))}
                hint={recorded.length + " căn · " + date(month)}
              />
              <Metric
                title="Đã trả"
                v={vnd(sum(recorded, (x) => total(x.b, true)))}
                hint="Các khoản có ngày trả"
              />
              <Metric
                title="Còn phải trả"
                v={vnd(sum(recorded, (x) => left(x.b)))}
                hint="Tất cả khoản đã ghi"
              />
              <Metric
                title="Dự kiến chưa ghi"
                v={vnd(sum(preview, (x) => total(x.b)))}
                hint={preview.length + " căn theo hợp đồng"}
              />
            </>
          ) : (
            <>
              <Metric
                title="Còn nợ chủ nhà"
                v={vnd(sum(debt, (x) => +x.b.amounts[0]))}
                hint={"Tính đến kỳ " + date(month)}
              />
              <Metric
                title="Quá hạn hôm nay"
                v={vnd(sum(overdue, (x) => +x.b.amounts[0]))}
                hint={overdue.length + " khoản quá hạn"}
              />
              <Metric
                title="Chưa đặt hạn trả"
                v={debt.filter((x) => !due(x)).length + " khoản"}
                hint="Đã ghi tiền thuê"
              />
              <Metric
                title="Căn còn nợ"
                v={new Set(debt.map((x) => x.room.id)).size + " căn"}
                hint={debt.length + " khoản chưa trả"}
              />
            </>
          )}
        </div>
      )}
      <div className="pvPanel">
        <div className="pvLine pvTools">
          <input
            type="search"
            placeholder="Tìm mã căn, chủ nhà, điện thoại"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="Loại phòng"
            value={type}
            onChange={(e) => kind(e.target.value)}
          >
            <option value="">Tất cả loại căn</option>
            {kinds.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          {!view && (
            <select
              aria-label="Lọc trạng thái"
              value={filter}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Tất cả trạng thái</option>
              {options.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          )}
          {(type || filter || q) && (
            <button
              className="pvLink"
              onClick={() => {
                search("");
                kind("");
                choose("");
              }}
            >
              Xóa lọc
            </button>
          )}
          <b>
            {line} {view === 1 ? "khoản" : view === 2 ? "dòng chi phí" : "căn"}
          </b>
        </div>
        {!main && (
          <p className="pvStrip">
            {costs
              ? "Tiền thuê, quản lý và Internet lấy theo hợp đồng, tính đủ tháng kể cả tháng lẻ. Chọn từng căn để điều chỉnh. Chỉ khoản đã ghi mới được tính vào công nợ."
              : view === 1
                ? "Chỉ tính tiền thuê đã ghi và chưa trả. Nhóm theo tên và điện thoại chủ nhà. Phí quản lý, tiền cọc và tiền thuê Host theo dõi riêng."
                : "Xem các lần ghi trả và hủy theo tháng chi phí. Chọn mã căn để xem tình trạng hiện tại."}
          </p>
        )}
        {!line ? (
          <p className="pvEmpty">
            {view === 1
              ? "Không có khoản thuê đã ghi nào còn nợ trong phạm vi này."
              : "Chưa có dữ liệu phù hợp."}
          </p>
        ) : view === 1 ? (
          <Outstanding items={debt} show={show} today={today} />
        ) : view === 2 ? (
          <History items={saved} show={show} />
        ) : main ? (
          <Table
            labels={[
              "Mã căn",
              "Loại căn",
              "Chủ nhà",
              "Tiền thuê / tháng",
              "Ngày trả",
              "Cọc đang giữ",
              "Trạng thái",
              "Hợp đồng",
            ]}
          >
            {rooms.map((r) => (
              <tr key={r.id}>
                <td>
                  <button className="pvLink" onClick={() => contract(r)}>
                    {r.code}
                  </button>
                </td>
                <td>{r.type}</td>
                <td>
                  {r.lease?.owner || "—"}
                  <small>{r.lease?.phone}</small>
                  {r.ownerBank ? (
                    <QrButton
                      label="QR thuê"
                      qr={{ kind: "rent", id: r.id, month: today.slice(0, 7) }}
                    />
                  ) : (
                    editor.admin && (
                      <button
                        type="button"
                        className="pvLink"
                        onClick={() => {
                          setup(true);
                          contract(r);
                        }}
                      >
                        + Cài QR
                      </button>
                    )
                  )}
                </td>
                <td>
                  <b>{r.monthlyRent ? vnd(r.monthlyRent) : "—"}</b>
                </td>
                <td>{r.lease?.due ? "Ngày " + r.lease.due : "Chưa đặt"}</td>
                <td>{vnd(balance(r.lease))}</td>
                <td>
                  <span className={"pvBadge " + (!r.active ? "pvMuted" : "")}>
                    {status(r)}
                  </span>
                </td>
                <td>
                  <button className="pvLink" onClick={() => contract(r)}>
                    Chi tiết ›
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Table
            labels={[
              "Mã căn",
              "Hạn thuê",
              "Thuê nhà",
              "Quản lý",
              "Internet",
              "Điện",
              "Nước",
              "Sửa chữa + khác",
              "Còn trả",
              "Trạng thái",
            ]}
          >
            {bills.map((x) => (
              <tr key={x.room.id}>
                <td>
                  <button className="pvLink" onClick={() => show(x)}>
                    {x.room.code}
                  </button>
                </td>
                <td>{date(due(x)) || "—"}</td>
                {x.b.amounts.slice(0, 5).map((v, i) => (
                  <td key={i}>
                    {Number(v) ? vnd(+v) : "—"}
                    {x.b.paid[i] && <small>✓ {date(x.b.paid[i])}</small>}
                    {i === 0 &&
                      Number(v) > 0 &&
                      !x.b.paid[0] &&
                      x.room.ownerBank && (
                        <div>
                          <QrButton
                            label="QR thuê"
                            qr={{ kind: "rent", id: x.room.id, month: x.m }}
                          />
                        </div>
                      )}
                  </td>
                ))}
                <td>{vnd(+x.b.amounts[5] + +x.b.amounts[6])}</td>
                <td>
                  <b>{x.saved ? vnd(left(x.b)) : "—"}</b>
                </td>
                <td>
                  <button onClick={() => show(x)}>
                    {!x.saved
                      ? "Chưa ghi"
                      : left(x.b)
                        ? "Còn trả"
                        : total(x.b)
                          ? "Đã trả"
                          : "Nhập phí"}{" "}
                    ›
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </div>
      {editing && <Contract {...editor} room={editing} setupQR={setupQR} />}
      {bill && <Cost {...editor} item={bill} today={today} />}
      {paste && <Paste {...editor} rooms={all} />}
    </section>
  );
}
