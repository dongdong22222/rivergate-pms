"use client";
import { ota, mode, sourceKey } from "./smart/payment";
import { useState } from "react";
import { ReceiveSetup } from "./qr/TransferView";
import type { Bank, Receive } from "./qr/transfer";
import { active, uid, type Order } from "../schedule";
import {
  methods,
  vnd as money,
  pending,
  type Income as Receipt,
} from "./ledger";
const field =
  "block w-full rounded-lg border border-slate-200 bg-white p-2 text-sm";
const button =
  "rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white disabled:opacity-40";
function parse(xml: string) {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  const raw = doc
    .querySelector('Exrate[CurrencyCode="USD"]')
    ?.getAttribute("Buy");
  const rate = Number(raw?.replaceAll(",", ""));
  const quote = doc.querySelector("DateTime")?.textContent?.trim();
  if (
    doc.querySelector("parsererror") ||
    !quote ||
    !(rate > 0 && Number.isFinite(rate))
  )
    throw Error();
  return { rate, quote };
}
export default function Cash({
  name,
  admin,
  orders,
  rows,
  accounts,
  qrAccounts,
  saveQR,
  initial,
  selectOrder,
  write,
}: {
  name: string;
  admin: boolean;
  orders: Order[];
  rows: Receipt[];
  accounts: string[];
  qrAccounts: Receive[];
  saveQR: (label: string, bank: Bank | null) => Promise<boolean>;
  initial: string;
  selectOrder: (s: string) => void;
  write: (
    rows: Receipt[],
    orders: Order[],
    accounts: string[],
    msg: string,
  ) => Promise<boolean>;
}) {
  const [id, I] = useState(initial),
    [method, M] = useState(methods[0]),
    [amt, A] = useState(""),
    [who] = useState(name),
    [note, N] = useState(""),
    [bank, B] = useState(""),
    [account, C] = useState(""),
    [err, X] = useState(""),
    [search, find] = useState(""),
    [ref, Ref] = useState(""),
    [fx, R] = useState<{ rate: number; quote: string } | null>(null),
    [busy, L] = useState(false),
    [img, P] = useState(""),
    [fileKey, K] = useState(0);
  const order = orders.find((o) => o.id === id && active(o) && !ota(o));
  const outstanding = order ? order.gross - order.paid : 0;
  const wait = pending(rows, id),
    available = outstanding - wait;
  const usd = method === methods[3],
    transfer = method === methods[1];
  const amount = usd ? Math.round(Number(amt) * (fx?.rate || 0)) : Number(amt);
  const fee = method === "POS" ? Math.round(amount * 0.03) : 0;
  async function load(file?: File) {
    X("");
    L(true);
    R(null);
    try {
      const xml = file
        ? await file.text()
        : await (await fetch("/api/usd", { cache: "no-store" })).text();
      R(parse(xml));
    } catch {
      X(
        "Không đọc được tỷ giá USD. Hãy tải XML từ trang Vietcombank và chọn file bên dưới.",
      );
    } finally {
      L(false);
    }
  }
  async function send() {
    if (
      !order ||
      !who.trim() ||
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      amount > available ||
      busy
    )
      return X("Kiểm tra booking, người thu và số tiền có thể thu thêm.");
    if (transfer && !account) return X("Chọn tài khoản nhận tiền.");
    if (
      usd &&
      (!fx ||
        !confirm(
          "Xác nhận tỷ giá mua tiền mặt " +
            fx.rate +
            " VND/USD, bảng ngày " +
            fx.quote +
            "?",
        ))
    )
      return;
    if (
      !usd &&
      !confirm(
        "Gửi phiếu " +
          money(amount + fee) +
          " · " +
          method +
          (transfer ? " · " + account : "") +
          " cho " +
          order.name +
          " (" +
          order.id +
          ")?",
      )
    )
      return;
    const r: Receipt = {
      id: uid(),
      order: id,
      method,
      amount,
      fee,
      collector: who.trim(),
      account: transfer ? account : "",
      stamp: new Date().toISOString(),
      status: "Chờ duyệt",
      note,
      ref,
      image: img,
      ...(usd ? { usd: Number(amt), rate: fx?.rate, quote: fx?.quote } : {}),
    };
    if (
      await write(
        [r, ...rows],
        orders,
        accounts,
        "Đã gửi kế toán. Chưa trừ vào số còn thiếu.",
      )
    ) {
      A("");
      N("");
      P("");
      K(fileKey + 1);
      X("");
      R(null);
      Ref("");
      C("");
      if (usd) void load();
    }
  }
  return (
    <section className="card capture">
      <h2>Lập phiếu thu</h2>
      <p>Người lập · {who}</p>
      {err && (
        <p className="warn" role="alert">
          {err}
        </p>
      )}
      <form
        className="rgForm"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <fieldset disabled={busy}>
          <label>
            Tìm nhanh
            <input
              type="search"
              value={search}
              onChange={(e) => find(e.target.value)}
              placeholder="Khách, điện thoại hoặc mã booking"
            />
          </label>
          <label>
            Booking
            <select
              required
              className={field}
              value={id}
              onChange={(e) => {
                I(e.target.value);
                selectOrder(e.target.value);
                Ref("");
                const o = orders.find(
                  (o) => o.id === e.target.value && active(o),
                );
                if (
                  o &&
                  mode(o) === "hotel" &&
                  sourceKey(o.source) === "Expedia" &&
                  method === "OTA thu hộ"
                )
                  M(methods[0]);
                const rest = o ? o.gross - o.paid - pending(rows, o.id) : 0;
                A(transfer && rest > 0 ? String(rest) : "");
                N("");
                P("");
                K(fileKey + 1);
                X("");
              }}
            >
              <option value="">Chọn booking</option>
              {orders
                .filter(
                  (o) =>
                    active(o) &&
                    !ota(o) &&
                    (o.id === id ||
                      [o.id, o.name, o.phone]
                        .join(" ")
                        .toLowerCase()
                        .includes(search.trim().toLowerCase())),
                )
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id} · {o.name} · {money(o.gross - o.paid)}
                  </option>
                ))}
            </select>
          </label>
          {order && (
            <div className="rgmetrics">
              {[
                ["Giá booking", order.gross],
                ["Đã ghi nhận", order.paid],
                ["Còn thiếu trên lịch", outstanding],
                ["Đang chờ duyệt", wait],
                ["Có thể thu thêm", available],
              ].map(([k, n]) => (
                <div key={k}>
                  {k}
                  <strong className="block text-lg text-teal-900">
                    {money(Number(n))}
                  </strong>
                </div>
              ))}
            </div>
          )}
          <div className="grid gap-3 md:grid-cols-2">
            <label>
              Phương thức
              <select
                className={field}
                value={method}
                onChange={(e) => {
                  M(e.target.value);
                  Ref("");
                  const useBank = e.target.value === methods[1];
                  C(useBank && accounts.length === 1 ? accounts[0] : "");
                  if (e.target.value === "Tiền mặt USD") void load();
                  A(useBank && available > 0 ? String(available) : "");
                  R(null);
                  X("");
                }}
              >
                {methods
                  .filter(
                    (m) =>
                      m !== "OTA thu hộ" ||
                      !order ||
                      mode(order) !== "hotel" ||
                      sourceKey(order.source) !== "Expedia",
                  )
                  .map((m) => (
                    <option key={m}>{m}</option>
                  ))}
              </select>
            </label>
            <label>
              {usd ? "Số USD" : "Tiền phòng (VND)"}
              <input
                className={field}
                required
                type="number"
                min={usd ? 0.01 : 1}
                step={usd ? 0.01 : 1}
                value={amt}
                onChange={(e) => A(e.target.value)}
              />
            </label>
          </div>
          {!usd && available > 0 && (
            <button type="button" onClick={() => A(String(available))}>
              Thu hết · {money(available)}
            </button>
          )}
          {transfer && (
            <div className="space-y-2">
              <label>
                Tài khoản nhận
                <select
                  className={field}
                  value={account}
                  onChange={(e) => C(e.target.value)}
                  required
                >
                  <option value="">Chọn tài khoản</option>
                  {accounts.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </label>
              {account && (
                <ReceiveSetup
                  key={account}
                  admin={admin}
                  account={account}
                  bank={qrAccounts.find((a) => a.id === account)?.bank}
                  id={order?.id || ""}
                  amount={amount}
                  available={available}
                  save={(bank) => saveQR(account, bank)}
                />
              )}
              <div hidden={!admin} className={admin ? "flex gap-2" : ""}>
                <input
                  className={field}
                  placeholder="Tên gợi nhớ, ví dụ VCB · 1234"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.preventDefault();
                  }}
                  value={bank}
                  onChange={(e) => B(e.target.value)}
                />
                <button
                  type="button"
                  className={button}
                  onClick={async () => {
                    const a = bank.trim();
                    if (
                      !a ||
                      accounts.some((x) => x.toLowerCase() === a.toLowerCase())
                    )
                      return X("Tên tài khoản trống hoặc đã có.");
                    if (
                      await write(
                        rows,
                        orders,
                        [...accounts, a],
                        "Đã thêm tài khoản.",
                      )
                    ) {
                      C(a);
                      B("");
                      X("");
                    }
                  }}
                >
                  Thêm tài khoản
                </button>
              </div>
            </div>
          )}
          {usd && (
            <div className="space-y-2">
              <button
                className={button}
                disabled={busy}
                type="button"
                onClick={() => load()}
              >
                Lấy tỷ giá Vietcombank
              </button>{" "}
              <a
                className="underline"
                href="https://www.vietcombank.com.vn/vi-VN/To-chuc/Trang-chu-DCTC/KHTC---Ti-gia---DCTC"
                target="_blank"
                rel="noreferrer"
              >
                Bảng tỷ giá
              </a>
              <label className="block">
                Hoặc đọc XML ngân hàng
                <input
                  type="file"
                  accept=".xml"
                  disabled={busy}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) load(f);
                  }}
                />
              </label>
              {fx && (
                <p>
                  Mua tiền mặt {fx.rate} VND/USD · {fx.quote} · Kiểm tra thời
                  điểm trước khi gửi.
                </p>
              )}
            </div>
          )}
          <label className="block">
            Mã giao dịch (nếu có)
            <input
              maxLength={100}
              value={ref}
              onChange={(e) => Ref(e.target.value)}
            />
          </label>
          <label>
            Ghi chú
            <input
              className={field}
              maxLength={1000}
              value={note}
              onChange={(e) => N(e.target.value)}
            />
          </label>
          <label className="block">
            Ảnh chứng từ tùy chọn, tối đa 300 KB
            <input
              key={fileKey}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className={field}
              onChange={(e) => {
                P("");
                const f = e.target.files?.[0];
                if (!f) return;
                if (
                  f.size > 300000 ||
                  !["image/jpeg", "image/png", "image/webp"].includes(f.type)
                ) {
                  e.target.value = "";
                  return X("Chọn ảnh PNG, JPG hoặc WebP dưới 300 KB.");
                }
                const reader = new FileReader();
                L(true);
                reader.onload = () => P(String(reader.result));
                reader.onerror = () =>
                  X("Không thể đọc ảnh. Vui lòng chọn lại.");
                reader.onloadend = () => L(false);
                reader.readAsDataURL(f);
              }}
            />
          </label>
          <p>
            Tiền phòng {money(amount)}{" "}
            {method === "POS" && " · Phụ thu POS 3% " + money(fee)} ·{" "}
            <strong>Tổng {money(amount + fee)}</strong>
          </p>
          {amount > available && (
            <p className="text-red-700">
              Vượt số có thể thu thêm. Kiểm tra các phiếu đang chờ.
            </p>
          )}
          <button
            className={button}
            disabled={busy || !order || amount <= 0 || amount > available}
          >
            Gửi kế toán
          </button>
        </fieldset>
      </form>
    </section>
  );
}
