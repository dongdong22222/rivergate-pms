"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  type ReactNode,
} from "react";
import {
  type AskQR,
  type Bank,
  type Transfer,
  banks,
  bankError,
  bankLine,
  emptyBank,
  sameBank,
  payload,
  validateAmount,
} from "./transfer";
import { vnd } from "../ledger";
import "./transfer.css";

type Preview = (p: AskQR) => Promise<Transfer>;
const QrContext = createContext<((p: AskQR) => void) | null>(null);

export function Transfers({
  children,
  preview,
  rev,
  blocked,
}: {
  children: ReactNode;
  preview: Preview;
  rev: number;
  blocked: boolean;
}) {
  const [target, set] = useState<{ qr: AskQR; version: number } | null>(null);
  return (
    <QrContext.Provider value={(p) => set({ qr: p, version: rev })}>
      {children}
      {target && (
        <QrSheet
          qr={target.qr}
          blocked={blocked || rev !== target.version}
          close={() => set(null)}
          preview={preview}
        />
      )}
    </QrContext.Provider>
  );
}
export function QrButton({
  qr,
  label,
  disabled = false,
}: {
  qr: AskQR;
  label: string;
  disabled?: boolean;
}) {
  const open = useContext(QrContext);
  return (
    <button
      type="button"
      className="rqOpen"
      disabled={!open || disabled}
      onClick={() => open?.(qr)}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 18 18"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      >
        <path d="M2 2h5v5H2zM11 2h5v5h-5zM2 11h5v5H2zM10 10h3v3h3v3h-3m-3 0v-2m6-3V9" />
      </svg>
      {label}
    </button>
  );
}

const options = Object.entries(banks).sort((a, b) =>
  a[1].localeCompare(b[1], "vi"),
);
export function BankFields({
  value,
  set,
}: {
  value: Bank;
  set: (v: Bank) => void;
}) {
  return (
    <div className="rqFields">
      <label>
        Ngân hàng nhận
        <select
          value={value.bin}
          onChange={(e) => set({ ...value, bin: e.target.value })}
        >
          <option value="">Chọn ngân hàng</option>
          {options.map(([bin, name]) => (
            <option key={bin} value={bin}>
              {name} · {bin}
            </option>
          ))}
        </select>
      </label>
      <label>
        Số tài khoản
        <input
          type="text"
          autoComplete="off"
          inputMode="numeric"
          placeholder="Giữ số 0 ở đầu"
          value={value.number}
          onChange={(e) =>
            set({ ...value, number: e.target.value.replace(/\s/g, "") })
          }
        />
      </label>
      <label>
        Tên chủ tài khoản
        <input
          autoComplete="off"
          placeholder="Tên đăng ký tại ngân hàng"
          maxLength={80}
          value={value.holder}
          onChange={(e) =>
            set({ ...value, holder: e.target.value.toUpperCase() })
          }
        />
      </label>
    </div>
  );
}

export function ReceiveSetup({
  admin,
  account,
  bank,
  amount,
  id,
  available,
  save,
}: {
  admin: boolean;
  account: string;
  bank?: Bank | null;
  amount: number;
  id: string;
  available: number;
  save: (bank: Bank | null) => Promise<boolean>;
}) {
  const [edit, toggle] = useState(false),
    [draft, set] = useState(bank || emptyBank),
    [busy, wait] = useState(false);
  const issue = bankError(draft);
  async function change(v: Bank | null) {
    if (
      busy ||
      !confirm(
        (v
          ? "Lưu tài khoản nhận tiền cho " + account + "?\n" + bankLine(v)
          : "Tắt QR của " + account + "?") +
          "\nÁp dụng cho cả nhóm. Kiểm tra kỹ trước khi xác nhận.",
      )
    )
      return;
    wait(true);
    try {
      if (await save(v)) toggle(false);
    } finally {
      wait(false);
    }
  }
  const problem = !id
    ? "Chọn booking để tạo QR."
    : available <= 0
      ? "Đã đủ tiền hoặc đang chờ duyệt."
      : amount > available
        ? "Vượt số có thể thu."
        : validateAmount(amount);
  return (
    <div className="rqSetup">
      <div className="rqLine">
        <b>QR nhận tiền khách</b>
        {admin && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              set(bank || emptyBank);
              toggle(!edit);
            }}
          >
            {edit ? "Hủy" : bank ? "Sửa QR" : "Cài QR"}
          </button>
        )}
      </div>
      {edit ? (
        <div
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
        >
          <BankFields value={draft} set={set} />
          <small>
            {issue || "Đối chiếu tên và số tài khoản trước khi lưu."}
          </small>
          <div className="rqLine">
            {bank && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void change(null)}
              >
                Tắt QR
              </button>
            )}
            <button
              type="button"
              className="main"
              disabled={busy || !!issue || sameBank(draft, bank)}
              onClick={() =>
                void change({ ...draft, holder: draft.holder.trim() })
              }
            >
              Lưu tài khoản QR
            </button>
          </div>
        </div>
      ) : bank ? (
        <>
          <small>{bankLine(bank)}</small>
          <QrButton
            label={"QR thu tiền" + (problem ? "" : " · " + vnd(amount))}
            disabled={!!problem}
            qr={{ kind: "guest", id, label: account, amount }}
          />
          <small>
            {problem || "Chỉ gửi phiếu sau khi đã kiểm tra tiền vào tài khoản."}
          </small>
        </>
      ) : (
        <small>
          {admin
            ? "Bấm Cài QR để liên kết với tài khoản đã chọn."
            : "Admin chưa cài QR cho tài khoản này."}
        </small>
      )}
    </div>
  );
}

function QrSheet({
  qr,
  blocked,
  preview,
  close,
}: {
  qr: AskQR;
  blocked: boolean;
  preview: Preview;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, change] = useState(qr);
  useEffect(() => {
    const el = dialog.current!;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    el.showModal();
    return () => {
      el.close();
      document.body.style.overflow = old;
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      className="rqDialog"
      aria-label="Mã QR chuyển khoản"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="rqTop">
        <b>
          RIVERGATE{" "}
          <span>
            {" "}
            / {query.kind === "rent" ? "TRẢ CHỦ NHÀ" : "THU BOOKING"}
          </span>
        </b>
        <button type="button" aria-label="Đóng QR" onClick={close}>
          ×
        </button>
      </div>
      {query.kind === "rent" && (
        <label className="rqMonth">
          Tháng tiền thuê
          <input
            aria-label="Tháng tiền thuê"
            type="month"
            min="2000-01"
            max="2099-12"
            value={query.month}
            onChange={(e) => {
              if (e.target.value && e.target.validity.valid)
                change({ ...query, month: e.target.value });
            }}
          />
        </label>
      )}
      {blocked ? (
        <p role="alert">
          Dữ liệu đã thay đổi. Đóng QR và tải lại trang để kiểm tra số tiền.
        </p>
      ) : (
        <Code key={JSON.stringify(query)} start={() => preview(query)} />
      )}
    </dialog>
  );
}

async function renderCode(t: Transfer) {
  const modules = (await import("./matrix")).matrix(payload(t));
  const canvas = document.createElement("canvas"),
    cell = 14;
  canvas.width = canvas.height = (modules.length + 8) * cell;
  const c = canvas.getContext("2d");
  if (!c) throw Error("Không vẽ được mã. Hãy thử trình duyệt khác.");
  c.fillStyle = "#fff";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = "#082f35";
  modules.forEach((line, r) =>
    line.forEach((black, col) => {
      if (black) c.fillRect((col + 4) * cell, (r + 4) * cell, cell, cell);
    }),
  );
  return canvas.toDataURL("image/png");
}
function Code({ start }: { start: () => Promise<Transfer> }) {
  const [load] = useState(() => start);
  const [data, set] = useState<{ t: Transfer; src: string } | null>(null),
    [error, fail] = useState(""),
    [copied, mark] = useState("");
  useEffect(() => {
    let live = true;
    void load()
      .then(async (t) => ({ t, src: await renderCode(t) }))
      .then((v) => {
        if (live) set(v);
      })
      .catch((e) => {
        if (live) fail(e instanceof Error ? e.message : "Không tạo được QR.");
      });
    return () => {
      live = false;
    };
  }, [load]);
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">Đang kiểm tra số tiền và tài khoản…</p>;
  const { t, src } = data;
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      mark("Đã sao chép");
    } catch {
      mark("Chạm giữ dòng cần sao chép để chọn thủ công.");
    }
  }
  return (
    <div className="rqCode">
      <h2>{t.title}</h2>
      <p>{t.detail}</p>
      <strong>{vnd(t.amount)}</strong>
      <img src={src} alt="Mã VietQR chuyển khoản bằng đồng Việt Nam" />
      <dl>
        {[
          ["Ngân hàng", banks[t.bank.bin]],
          ["Số tài khoản", t.bank.number],
          ["Tên đã nhập", t.bank.holder],
          ["Nội dung", t.memo],
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="rqBtns">
        <button type="button" onClick={() => void copy(t.bank.number)}>
          Chép STK
        </button>
        <button type="button" onClick={() => void copy(t.memo)}>
          Chép nội dung
        </button>
        <a href={src} download={t.memo.replaceAll(" ", "-") + ".png"}>
          Tải ảnh QR
        </a>
      </div>
      {copied && <p role="status">{copied}</p>}
      <p className="rqHint">
        Đối chiếu tên người nhận và số tiền trên ứng dụng ngân hàng trước khi
        xác nhận.{" "}
        {t.rent
          ? "Sau khi chuyển thành công, ghi ngày thực trả trong Chi phí."
          : "Sau khi tiền vào tài khoản, đóng QR và gửi phiếu cho kế toán."}
      </p>
    </div>
  );
}
