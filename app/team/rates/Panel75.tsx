"use client";
import { useState } from "react";
import type { PriceRoom } from "./priceModel";
export type Row75 = {
  room: PriceRoom;
  date: string;
  free: number | null;
  stock: string;
  capacity: number;
  noburiTotal?: number;
  available?: number;
  base?: number;
  rate: number | null;
  ota?: number;
  noburi?: number;
  why: string[];
  at: number;
  map75?: string;
  booking?: number;
};
export type Audit75 = { report?: Row75[]; notes?: string[]; note?: string };
const money = (v?: number | null) => v?.toLocaleString("vi-VN") ?? "—";
const exception = (r: Row75) =>
  r.why.length === 1 &&
  r.why[0] === "Vượt biên độ" &&
  !!r.map75 &&
  !!r.rate &&
  !!r.base;
export function Panel75({
  check,
  approve,
}: {
  check: () => Promise<Audit75>;
  approve: (r: Row75) => Promise<string>;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [rows, setRows] = useState<Row75[]>([]),
    [filter, setFilter] = useState("all");
  async function go() {
    setBusy(true);
    setRows([]);
    setMessage("Đang đọc Noburi…");
    try {
      const a = await check();
      if (!a.report?.length || !a.report[0].at)
        throw Error(a.note || "Cập nhật tiện ích V7.6 trên VPS.");
      setRows(a.report);
      setMessage(
        new Date().toLocaleTimeString("vi-VN", {
          timeZone: "Asia/Ho_Chi_Minh",
        }) +
          " giờ VN · " +
          a.report.filter((r) => !r.why.length).length +
          "/" +
          a.report.length +
          " ô qua kiểm tra giá tại tiện ích · " +
          a.report.filter(exception).length +
          " ô cần duyệt biên độ. Máy chủ kiểm tra riêng. " +
          (a.notes || []).join(" "),
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Chưa đọc được lịch.");
    } finally {
      setBusy(false);
    }
  }
  async function confirmOne(r: Row75) {
    if (
      !exception(r) ||
      !confirm(
        "Gửi giá thật một lần cho REM Rivergate · " +
          r.room +
          " · " +
          r.date +
          "?\nGốc Expedia " +
          money(r.base) +
          " → " +
          money(r.rate) +
          " đ (" +
          ((r.rate! / r.base! - 1) * 100).toFixed(2) +
          "%).\nBooking dự kiến " +
          money(Math.round(r.rate! * 1.25)) +
          " đ. Không đổi tồn.",
      )
    )
      return;
    setBusy(true);
    setMessage("Đang kiểm tra lại trước khi gửi…");
    try {
      setMessage(await approve(r));
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : "Đọc lại Noburi để xác minh.",
      );
    } finally {
      setBusy(false);
      setRows([]);
    }
  }
  const visible = rows.filter(
    (r) =>
      filter === "all" ||
      (filter === "stock"
        ? !["Giữ tồn", "Giữ đóng"].includes(r.stock)
        : filter === "review"
          ? exception(r)
          : filter === "blocked"
            ? r.why.length
            : !r.why.length),
  );
  return (
    <section
      style={{
        margin: "12px",
        padding: 14,
        border: "1px solid #8daea8",
        borderRadius: 14,
      }}
    >
      <strong>REM Rivergate · Đối chiếu 30 ngày · V7.6</strong>
      <p>
        Sức chứa và phòng trống theo PMS REM. Nút bên dưới chỉ đọc. Tự giảm tồn
        cần quyền riêng trong Chrome. Giá gốc Expedia 1:1 · Booking +25% tại
        Noburi. Duyệt từng ô trong 2 phút sau khi đọc.
      </p>
      <button type="button" className="p26-btn" disabled={busy} onClick={go}>
        Đối chiếu PMS và Noburi
      </button>
      <p role="status">{message}</p>
      {!!rows.length && (
        <>
          <select
            aria-label="Lọc kết quả đối chiếu"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">Tất cả</option>
            <option value="review">Admin duyệt biên độ</option>
            <option value="stock">Tồn cần xem</option>
            <option value="blocked">Giá bị chặn</option>
            <option value="pass">Giá qua kiểm tra</option>
          </select>
          <div style={{ overflow: "auto", maxHeight: 420 }}>
            <table
              style={{
                minWidth: 1170,
                width: "100%",
                textAlign: "left",
                fontSize: 13,
              }}
            >
              <thead>
                <tr>
                  {[
                    "Ngày",
                    "Hạng",
                    "Sức chứa REM / Noburi",
                    "Trống REM",
                    "Tồn OTA",
                    "Đơn OTA REM / Noburi",
                    "Xử lý tồn",
                    "Gốc cũ → mới",
                    "Booking cũ → dự kiến",
                    "Kiểm tra giá",
                  ].map((h) => (
                    <th style={{ padding: 7 }} key={h}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => (
                  <tr key={r.date + r.room}>
                    {[
                      r.date,
                      r.room,
                      r.capacity + " / " + (r.noburiTotal ?? "—"),
                      r.free ?? "—",
                      r.available ?? "—",
                      (r.ota ?? "—") + " / " + (r.noburi ?? "—"),
                      r.stock,
                      money(r.base) + " → " + money(r.rate),
                      money(r.booking) +
                        " → " +
                        money(r.rate ? Math.round(r.rate * 1.25) : null),
                      r.why.join(" · ") || "Qua kiểm tra",
                    ].map((s, i) => (
                      <td
                        key={i}
                        style={{
                          padding: 7,
                          borderTop: "1px solid #899a9938",
                          fontWeight: i === 6 ? 700 : 400,
                        }}
                      >
                        {s}
                        {i === 9 && exception(r) && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => confirmOne(r)}
                          >
                            Duyệt và gửi ô này
                          </button>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
