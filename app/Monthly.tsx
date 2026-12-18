import { useState } from "react";
import { balance, type Lease } from "./Lease";

type Unit = {
  id: string;
  code: string;
  active: boolean;
  monthlyRent: number;
  lease?: Lease;
  maintenance?: boolean;
};
type Bill = { amounts: string[]; paid: string[]; due: string; note: string };
export type Books = Record<string, Record<string, Bill>>;
const labels = [
  "Thuê nhà",
  "Phí quản lý",
  "Internet",
  "Điện",
  "Nước",
  "Sửa chữa",
  "Khác",
];
const fmt = (n: number) => n.toLocaleString("vi-VN") + " đ";
const sum = (b: Bill) => b.amounts.reduce((a, v) => a + Number(v), 0);
const debt = (b: Bill) =>
  b.amounts.reduce((a, v, i) => a + (b.paid[i] ? 0 : Number(v)), 0);
const style = "rounded-lg border border-slate-200 bg-white p-2 text-sm";
function defaults(r: Unit): Bill {
  return {
    amounts: [
      String(r.monthlyRent),
      r.lease?.management || "",
      r.lease?.internet || "",
      "",
      "",
      "",
      "",
    ],
    paid: labels.map(() => ""),
    due: r.lease?.due || "",
    note: "",
  };
}
export default function Monthly({
  rooms,
  books,
  commit,
}: {
  rooms: Unit[];
  books: Books;
  commit: (next: Books) => boolean;
}) {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  const [month, setMonth] = useState(today.slice(0, 7));
  const [filter, setFilter] = useState("");
  const [err, setErr] = useState("");
  const ledger = books[month] || {};
  const rows = rooms.filter(
    (r) =>
      ledger[r.id] ||
      ((r.active || r.maintenance) &&
        (!r.lease?.start || r.lease.start.slice(0, 7) <= month) &&
        (!r.lease?.end || r.lease.end.slice(0, 7) >= month)),
  );
  const recorded = rows.map((r) => ledger[r.id]).filter(Boolean);
  const total = recorded.reduce((a, b) => a + sum(b), 0);
  const owed = recorded.reduce((a, b) => a + debt(b), 0);
  const last = new Date(
    Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0),
  ).getUTCDate();
  const save = (next: Record<string, Bill>) =>
    setErr(commit({ ...books, [month]: next }) ? "" : "Chưa lưu được dữ liệu.");
  function create() {
    const next = { ...ledger };
    for (const r of rows) if (!next[r.id]) next[r.id] = defaults(r);
    save(next);
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          aria-label="Tháng"
          type="month"
          className={style}
          value={month}
          onChange={(e) => {
            if (/^\d{4}-\d{2}$/.test(e.target.value)) setMonth(e.target.value);
          }}
        />
        <input
          className={style}
          placeholder="Tìm mã căn"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <button
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          disabled={rows.length === recorded.length}
          onClick={create}
        >
          Tạo chi phí cho {rows.length - recorded.length} căn còn thiếu
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Chi phí đã ghi", total],
          ["Đã trả", total - owed],
          ["Còn phải trả", owed],
          [
            "Cọc chủ nhà đang giữ · hiện tại",
            rooms.reduce((a, r) => a + balance(r.lease), 0),
          ],
        ].map(([title, n]) => (
          <div
            key={title}
            className="rounded-xl border border-teal-100 bg-white p-4"
          >
            <p className="text-xs text-slate-500">{title}</p>
            <strong className="text-xl text-teal-800">{fmt(Number(n))}</strong>
          </div>
        ))}
      </div>
      <p className="text-sm text-slate-600">
        Tạo tháng lấy nguyên mức thuê, quản lý và Internet từ hợp đồng, kể cả
        tháng lẻ. Điều chỉnh từng ô nếu cần. Nhập VNĐ, chọn ngày thực trả khi đã
        trả đủ. Tự lưu trên trình duyệt.
      </p>
      {err && <p role="alert">{err}</p>}
      <div className="max-h-[65vh] overflow-auto rounded-xl border border-teal-100 bg-white">
        <table className="w-full whitespace-nowrap text-left text-sm">
          <thead className="sticky top-0 z-20 bg-teal-900 text-white">
            <tr>
              {["Căn", ...labels, "Tổng / Còn nợ", "Ghi chú"].map((t) => (
                <th className="p-3" key={t}>
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows
              .filter((r) => r.code.includes(filter.trim().toUpperCase()))
              .map((r) => {
                const b = ledger[r.id];
                if (!b)
                  return (
                    <tr key={r.id}>
                      <th className="p-3">{r.code}</th>
                      <td colSpan={9}>Chưa tạo chi phí tháng này</td>
                    </tr>
                  );
                const due = b.due
                  ? month +
                    "-" +
                    String(Math.min(last, Number(b.due))).padStart(2, "0")
                  : "";
                const days = (Date.parse(due) - Date.parse(today)) / 86400000;
                const update = (x: Bill) => save({ ...ledger, [r.id]: x });
                return (
                  <tr key={r.id} className="border-b border-slate-100">
                    <th className="sticky left-0 bg-teal-50 p-3 text-teal-900">
                      {r.code}
                      {due && Number(b.amounts[0]) > 0 && !b.paid[0] && (
                        <div
                          className={
                            days < 0
                              ? "text-red-700"
                              : days <= 3
                                ? "text-amber-700"
                                : "text-slate-500"
                          }
                        >
                          {days < 0
                            ? "Quá hạn"
                            : days === 0
                              ? "Đến hạn"
                              : days <= 3
                                ? "Sắp đến hạn"
                                : "Hạn thuê"}{" "}
                          {due.slice(8)}/{due.slice(5, 7)}
                        </div>
                      )}
                    </th>
                    {labels.map((name, i) => (
                      <td className="p-2" key={name}>
                        <input
                          className={style + " block w-36 text-right"}
                          aria-label={r.code + " " + name}
                          inputMode="numeric"
                          placeholder="Chưa nhập"
                          readOnly={!!b.paid[i]}
                          value={b.amounts[i]}
                          onChange={(e) => {
                            const v = e.target.value.replace(/[. ]/g, "");
                            if (/^\d{0,12}$/.test(v))
                              update({
                                ...b,
                                amounts: b.amounts.map((x, j) =>
                                  i === j ? v : x,
                                ),
                              });
                          }}
                        />
                        <input
                          type="date"
                          aria-label={"Ngày trả " + r.code + " " + name}
                          max={today}
                          disabled={!Number(b.amounts[i])}
                          className={
                            "mt-1 w-36 rounded p-1 text-xs " +
                            (b.paid[i]
                              ? "bg-teal-50 text-teal-800"
                              : "text-slate-500")
                          }
                          value={b.paid[i]}
                          onChange={(e) => {
                            const v = e.target.value;
                            if (v <= today)
                              update({
                                ...b,
                                paid: b.paid.map((x, j) => (i === j ? v : x)),
                              });
                          }}
                        />
                      </td>
                    ))}
                    <td className="p-3 text-right">
                      {fmt(sum(b))}
                      <div className="text-amber-800">{fmt(debt(b))}</div>
                    </td>
                    <td className="p-2">
                      <input
                        className={style}
                        aria-label={"Ghi chú " + r.code}
                        value={b.note}
                        onChange={(e) => update({ ...b, note: e.target.value })}
                      />
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
        {!rows.length && (
          <p className="p-6">Chưa có căn nội bộ phù hợp trong tháng này.</p>
        )}
      </div>
      <p className="text-xs text-slate-500">
        Ô trống chưa được cộng. Xóa ngày trả để sửa số tiền. Tiền cọc được theo
        dõi riêng. Hạn thuê ngày 29–31 được chuyển về cuối tháng nếu cần.
      </p>
    </div>
  );
}
