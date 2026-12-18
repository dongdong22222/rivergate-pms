"use client";
import { useState } from "react";
import { active, uid, type Order } from "../schedule";
const methods = [
  "Tiền mặt VND",
  "Chuyển khoản",
  "POS",
  "Tiền mặt USD",
  "OTA thu hộ",
  "Khác",
];
const money = (n: number) => n.toLocaleString("vi-VN") + " đ";
const time = (d: string) =>
  new Date(d).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
export type Receipt = {
  id: string;
  order: string;
  amount: number;
  fee: number;
  method: string;
  account: string;
  collector: string;
  note: string;
  stamp: string;
  status: "Chờ duyệt" | "Đã duyệt" | "Từ chối";
  reviewer?: string;
  at?: string;
  reason?: string;
  usd?: number;
  rate?: number;
  quote?: string;
  image?: string;
};
export const pending = (rows: Receipt[], id: string) =>
  rows.reduce(
    (n, r) => n + (r.order === id && r.status === "Chờ duyệt" ? r.amount : 0),
    0,
  );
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
  initial,
  review,
  write,
}: {
  name: string;
  admin: boolean;
  orders: Order[];
  rows: Receipt[];
  accounts: string[];
  initial: string;
  review: boolean;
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
    [account, C] = useState(accounts[0] || ""),
    [err, X] = useState(""),
    [filter, F] = useState(review ? "Chờ duyệt" : "Tất cả"),
    [query, Q] = useState(""),
    [day, D] = useState(""),
    [fx, R] = useState<{ rate: number; quote: string } | null>(null),
    [busy, L] = useState(false),
    [img, P] = useState(""),
    [fileKey, K] = useState(0);
  const order = orders.find((o) => o.id === id && active(o));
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
      F("Tất cả");
      Q("");
      D("");
    }
  }
  async function decide(r: Receipt, ok: boolean) {
    const o = orders.find((x) => x.id === r.order);
    if (!who.trim()) return X("Nhập tên kế toán trước khi duyệt.");
    if (
      r.status !== "Chờ duyệt" ||
      !o ||
      !active(o) ||
      o.paid + r.amount > o.gross
    )
      return X("Cần kiểm tra lại booking.");
    const reason = ok ? "" : prompt("Lý do từ chối")?.trim();
    if (!ok && !reason) return;
    if (
      ok &&
      !confirm(
        "Duyệt " +
          money(r.amount) +
          " tiền phòng cho " +
          o.id +
          " · " +
          o.name +
          "?",
      )
    )
      return;
    const next: Receipt = {
      ...r,
      status: ok ? "Đã duyệt" : "Từ chối",
      reason,
      at: new Date().toISOString(),
      reviewer: who.trim(),
    };
    if (
      await write(
        rows.map((x) => (x.id === r.id ? next : x)),
        orders.map((x) =>
          ok && x.id === o.id ? { ...x, paid: x.paid + r.amount } : x,
        ),
        accounts,
        ok ? "Đã duyệt và cập nhật lịch." : "Đã từ chối phiếu.",
      )
    )
      X("");
  }
  const shown = rows.filter(
    (r) =>
      (review || !id || r.order === id) &&
      (filter === "Tất cả" || r.status === filter) &&
      (!day ||
        new Date(r.stamp).toLocaleDateString("sv-SE", {
          timeZone: "Asia/Ho_Chi_Minh",
        }) === day) &&
      [
        r.order,
        r.method,
        r.account,
        r.collector,
        r.note,
        orders.find((o) => o.id === r.order)?.name,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <div className="space-y-4 text-sm">
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
        Phiếu được ghi theo tài khoản đăng nhập. Chỉ phiếu đã duyệt mới trừ số
        còn thiếu.
      </div>
      {err && (
        <p role="alert" className="bg-red-50 p-3 text-red-800">
          {err}
        </p>
      )}
      <section className="rounded-xl border border-teal-100 bg-white p-5">
        <label>
          {review ? "Tên kế toán" : "Người thu"}
          <input className={field} value={who} readOnly />
        </label>
        {!review && (
          <form
            className="mt-3 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <label>
              Booking
              <select
                required
                className={field}
                value={id}
                onChange={(e) => {
                  I(e.target.value);
                  A("");
                  N("");
                  P("");
                  K(fileKey + 1);
                  X("");
                }}
              >
                <option value="">Chọn booking</option>
                {orders.filter(active).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.id} · {o.name} · {money(o.gross - o.paid)}
                  </option>
                ))}
              </select>
            </label>
            {order && (
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-teal-50 p-4 md:grid-cols-4">
                {[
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
                    A("");
                    R(null);
                    X("");
                  }}
                >
                  {methods.map((m) => (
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
                <div hidden={!admin} className={admin ? "flex gap-2" : ""}>
                  <input
                    className={field}
                    placeholder="Ngân hàng · tên · 4 số cuối"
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
                        accounts.some(
                          (x) => x.toLowerCase() === a.toLowerCase(),
                        )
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
              Nội dung / mã giao dịch
              <input
                className={field}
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
          </form>
        )}
      </section>
      <section className="rounded-xl border border-teal-100 bg-white p-4">
        <div className="grid gap-2 md:grid-cols-3">
          <select
            className={field}
            value={filter}
            onChange={(e) => F(e.target.value)}
          >
            {["Tất cả", "Chờ duyệt", "Đã duyệt", "Từ chối"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <input
            type="date"
            className={field}
            value={day}
            onChange={(e) => D(e.target.value)}
          />
          <input
            className={field}
            placeholder="Khách, mã đơn, người thu, tài khoản"
            value={query}
            onChange={(e) => Q(e.target.value)}
          />
        </div>
        <p className="my-3">
          {shown.length} phiếu · Tiền phòng{" "}
          {money(shown.reduce((s, r) => s + r.amount, 0))} · Phụ thu{" "}
          {money(shown.reduce((s, r) => s + r.fee, 0))} theo bộ lọc
        </p>
        {shown.map((r) => (
          <article
            key={r.id}
            className="space-y-1 border-t border-slate-200 py-4"
          >
            <strong>
              {r.order} · {orders.find((o) => o.id === r.order)?.name} ·{" "}
              {money(r.amount)} · {r.status}
            </strong>
            <p>
              {r.method} {r.account} · {r.collector} · {time(r.stamp)} ·{" "}
              {r.note}
            </p>
            {!!r.fee && (
              <p>
                Phụ thu {money(r.fee)} · Tổng POS {money(r.amount + r.fee)}
              </p>
            )}
            {r.usd && (
              <p>
                {r.usd} USD × {r.rate} · {r.quote}
              </p>
            )}
            {r.image && (
              <details>
                <summary>Xem chứng từ</summary>
                <img alt="Chứng từ" src={r.image} className="max-h-80" />
              </details>
            )}
            {r.at && (
              <p>
                {r.reviewer} · {time(r.at)} · {r.reason}
              </p>
            )}
            {review && r.status === "Chờ duyệt" && (
              <div className="flex gap-3">
                <button className={button} onClick={() => decide(r, true)}>
                  Duyệt
                </button>
                <button
                  className="text-red-700"
                  onClick={() => decide(r, false)}
                >
                  Từ chối
                </button>
              </div>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
