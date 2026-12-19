"use client";
import { useMemo, useState, type ReactNode } from "react";
import type { State } from "./model";
import { add } from "../schedule";
import { dateLabel as date, vnd } from "./ledger";
import { norm, charges } from "./rent";
import {
  balances,
  calculate,
  cost,
  occupancy,
  profit,
  range,
  ratio,
  series,
  shift,
  type Result,
  type Interval,
  type Period,
  type Metrics,
} from "./insights";
import "./dashboard.css";

const fmt = (n: number) =>
  n.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
const pct = (n: number | null) => (n === null ? "—" : fmt(n) + "%");
const compact = (n: number) =>
  Math.abs(n) >= 1e6
    ? fmt(n / 1e6) + " tr"
    : Math.abs(n) >= 1e3
      ? fmt(n / 1000) + " k"
      : String(n);
const span = (d: Period) =>
  d.end === add(d.start, 1)
    ? date(d.start)
    : date(d.start) + " – " + date(add(d.end, -1));
const sign = (v: number) => (v > 0 ? "+" : "");
const units: Interval[] = ["Ngày", "Tháng", "Năm"];
const panels = [
  "Từng căn",
  "Nguồn đặt",
  "Cơ cấu chi",
  "Booking",
  "Công nợ",
  "Theo thời gian",
];
const clean = (s: string) => (/^[\s]*[=+@-]/.test(s) ? "'" + s : s);
function csv(file: string, rows: (string | number)[][]) {
  const encode = (value: string | number) =>
    typeof value === "number"
      ? String(value)
      : '"' + clean(value).replace(/"/g, '""') + '"';
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(
      ["\uFEFF" + rows.map((r) => r.map(encode).join(",")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  link.download = file + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
function Metric({
  label,
  value,
  info,
  delta,
  invert = false,
  unit = false,
}: {
  label: string;
  value: string;
  info: string;
  delta: number | null;
  invert?: boolean;
  unit?: boolean;
}) {
  return (
    <article>
      <span>{label}</span>
      <b>{value}</b>
      <small>{info}</small>
      <div className="dbDelta">
        {delta === null ? (
          "Chưa đủ dữ liệu so sánh"
        ) : (
          <>
            <em
              className={
                (invert ? -delta : delta) < 0
                  ? "dbBad"
                  : delta === 0
                    ? "dbFlat"
                    : ""
              }
            >
              {sign(delta)}
              {unit ? fmt(delta) + " điểm %" : vnd(delta)}
            </em>{" "}
            so kỳ trước
          </>
        )}
      </div>
    </article>
  );
}
function Trend({ report, unit }: { report: Result; unit: Interval }) {
  const points = series(report, unit);
  const [hover, focus] = useState(-1);
  const idx = hover >= 0 && hover < points.length ? hover : points.length - 1;
  if (idx < 0) return null;
  const [label, active] = points[idx];
  const low = Math.min(0, ...points.map(([, m]) => profit(m)));
  const high = Math.max(
    1,
    ...points.map(([, m]) => Math.max(m.gross, cost(m))),
  );
  const scale = Math.pow(10, Math.floor(Math.log10(high - low)));
  const step = Math.max(
    1,
    (Math.ceil(((high - low) / 4 / scale) * 5) * scale) / 5,
  );
  const bottom = Math.floor(low / step) * step,
    top = Math.ceil(high / step) * step;
  const ticks = Array.from(
    { length: Math.round((top - bottom) / step) + 1 },
    (_, i) => bottom + i * step,
  );
  const x = (i: number) => ((i + 0.5) * 660) / points.length,
    y = (n: number) => 12 + (166 * (top - n)) / (top - bottom);
  const width = Math.min(46, 380 / points.length);
  const path = points
    .map(([, v], i) => (i ? "L" : "M") + x(i) + " " + y(profit(v)))
    .join(" ");
  return (
    <article className="dbCard dbTrend">
      <div className="dbLine">
        <h2>
          {unit === "Ngày" ? "Kết quả trong ngày" : "Doanh thu và lợi nhuận"}
        </h2>
        <small>VND</small>
      </div>
      <div className="dbLegend">
        <span>Gross</span>
        <span>Chi phí</span>
        <span>Lợi nhuận</span>
      </div>
      <div className="dbPlot" onMouseLeave={() => focus(-1)}>
        <svg
          viewBox="0 0 728 210"
          role="img"
          aria-label="Biểu đồ Gross, chi phí và lợi nhuận theo kỳ"
        >
          <g transform="translate(62 0)">
            {ticks.map((t) => (
              <g key={t}>
                <text x="-9" y={y(t) + 4} textAnchor="end">
                  {compact(t)}
                </text>
                <line
                  x1={0}
                  x2={660}
                  y1={y(t)}
                  y2={y(t)}
                  stroke={t === 0 ? "#b1c8c8" : "#e1eaeb"}
                  strokeDasharray={t === 0 ? "" : "3 4"}
                />
              </g>
            ))}
            {points.map(([t, m], i) => (
              <g key={t}>
                <rect
                  x={x(i) - width / 2}
                  width={width * 0.55}
                  y={y(m.gross)}
                  height={y(0) - y(m.gross)}
                  rx="2"
                  fill={i === idx ? "#00796e" : "#39b8a6"}
                />
                <rect
                  x={x(i) + width * 0.08}
                  width={width * 0.42}
                  y={y(cost(m))}
                  height={y(0) - y(cost(m))}
                  rx="1.5"
                  fill="#f0b369"
                />
                {(points.length <= 17 || i % 2 === 0) && (
                  <text x={x(i)} y="201" textAnchor="middle">
                    {t}
                  </text>
                )}
              </g>
            ))}
            <path
              d={path}
              fill="none"
              stroke="#254575"
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            {points.map(([t, m], i) => (
              <circle
                key={t}
                cx={x(i)}
                cy={y(profit(m))}
                fill="#254575"
                r={i === idx ? 4.5 : 2.5}
              />
            ))}
          </g>
        </svg>
        <div className="dbCatch">
          {points.map(([t, m], i) => (
            <button
              key={t}
              aria-label={
                t +
                " · Gross " +
                vnd(m.gross) +
                " · Chi phí " +
                vnd(cost(m)) +
                " · Lợi nhuận " +
                vnd(profit(m))
              }
              onMouseEnter={() => focus(i)}
              onFocus={() => focus(i)}
              onClick={() => focus(i)}
            />
          ))}
        </div>
      </div>
      <div className="dbReadout">
        <b>{unit === "Năm" ? label : "Ngày " + label}</b>
        <span>
          Gross <strong>{vnd(active.gross)}</strong>
        </span>
        <span>
          Chi phí <strong>{vnd(cost(active))}</strong>
        </span>
        <span>
          Lợi nhuận <strong>{vnd(profit(active))}</strong>
        </span>
      </div>
    </article>
  );
}
function DataTable({
  titles,
  rows,
}: {
  titles: string[];
  rows: ReactNode[][];
}) {
  return rows.length ? (
    <div className="dbScroll">
      <table>
        <thead>
          <tr>
            {titles.map((t) => (
              <th key={t}>{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="dbEmpty">Không có dữ liệu phù hợp.</p>
  );
}
const net = (r: Metrics) => (
  <strong className={profit(r) < 0 ? "dbLoss" : "dbPositive"}>
    {vnd(profit(r))}
  </strong>
);
function Breakdown({
  unit,
  report,
  dues,
  period,
  forecast,
  panel,
  change,
  query,
  find,
}: {
  unit: Interval;
  report: Result;
  dues: ReturnType<typeof balances>;
  period: Period;
  forecast: boolean;
  panel: number;
  change: (i: number) => void;
  query: string;
  find: (q: string) => void;
}) {
  const [sort, setSort] = useState("Lợi nhuận cao");
  const [group, groupBy] = useState("Tất cả");
  const match = (...values: string[]) =>
    norm(values.join(" ")).includes(norm(query));
  const categories = [
    "Tất cả",
    "Nội bộ",
    "Host",
    "Chờ xếp",
    "Chi chung",
    "Thiếu tiền thuê",
  ];
  const rows = report.rooms.filter(
    (r) =>
      match(r.name, r.type) &&
      (group === "Tất cả" ||
        (group === "Thiếu tiền thuê" && r.missing) ||
        group ===
          (
            {
              internal: "Nội bộ",
              external: "Host",
              shared: "Chi chung",
              unassigned: "Chờ xếp",
            } as Record<string, string>
          )[r.kind]),
  );
  if (sort === "Mã căn")
    rows.sort((a, b) => a.name.localeCompare(b.name, "vi", { numeric: true }));
  if (sort === "Lợi nhuận thấp") rows.sort((a, b) => profit(a) - profit(b));
  if (sort === "Doanh thu cao") rows.sort((a, b) => b.gross - a.gross);
  const origins = report.sources.filter((s) => match(s.name));
  const details = report.details.filter((s) => match(s.code, s.room, s.source));
  const debtRows = [
    ...dues.guests.map((g) => [g.code, "Còn thu", g.source, g.amount] as const),
    ...dues.partners.map(
      (h) => [h.code, "Trả Host", h.name + " · " + h.room, h.amount] as const,
    ),
  ].filter(([code, type, label]) => match(code, type, label));
  const amounts = [...report.breakdown, report.total.host, report.total.other];
  const labels = [...charges, "Thuê Host theo chặng", "Phiếu chi đã duyệt"];
  const timeline = series(report, unit);
  const headers = [
    [
      "Căn",
      "Loại",
      "Đêm",
      "Công suất",
      "Gross",
      "Chi phí tháng",
      "Host",
      "Phát sinh",
      "Lợi nhuận",
    ],
    ["Nguồn", "Số đơn", "Đêm", "Gross", "Tỷ trọng", "Giá / đêm"],
    ["Khoản chi", "Số tiền", "Tỷ trọng"],
    [
      "Mã đơn",
      "Căn",
      "Nguồn",
      "Trạng thái",
      "Từ ngày",
      "Đến trước",
      "Đêm",
      "Gross",
      "Thuê Host",
    ],
    ["Mã đơn", "Khoản", "Nguồn / Host", "Số tiền"],
    [
      unit,
      "Đêm",
      "Công suất",
      "Gross",
      "Chi phí",
      "Lợi nhuận",
      "Biên lợi nhuận",
    ],
  ];
  const data: (string | number)[][] =
    panel === 0
      ? rows.map((r) => [
          r.name,
          (r.kind === "external" ? "Host · " : "") + r.type,
          r.sold,
          pct(occupancy(r)),
          r.gross,
          r.monthly,
          r.host,
          r.other,
          profit(r),
        ])
      : panel === 1
        ? origins.map((s) => [
            s.name,
            s.orders.size,
            s.sold,
            s.gross,
            pct(ratio(s.gross, report.total.gross)),
            Math.round(s.gross / s.sold),
          ])
        : panel === 2
          ? amounts.map((v, i) => [
              labels[i],
              v,
              pct(ratio(v, cost(report.total))),
            ])
          : panel === 3
            ? details.map((d) => [
                d.code,
                d.room,
                d.source,
                d.status,
                date(d.start),
                date(d.end),
                d.sold,
                d.gross,
                d.host,
              ])
            : panel === 4
              ? debtRows.map((d) => [...d])
              : timeline.map(([label, v]) => [
                  label,
                  v.sold,
                  pct(occupancy(v)),
                  v.gross,
                  cost(v),
                  profit(v),
                  pct(ratio(profit(v), v.gross)),
                ]);
  const moneyCols = [[4, 5, 6, 7, 8], [3, 5], [1], [7, 8], [3], [3, 4, 5]][
    panel
  ];
  const formatted = data.map((line, i) =>
    line.map((v, j): ReactNode => {
      if (!j && panel === 0) {
        const r = rows[i];
        return (
          <>
            <b>{v}</b>
            {!!r.missing ? (
              <small className="dbLoss">Thiếu tiền thuê</small>
            ) : !!r.estimated ? (
              <small>Ước theo hợp đồng</small>
            ) : null}
          </>
        );
      }
      if (panel === 5 && j === 5) return net(timeline[i][1]);
      if (panel === 0 && j === 8) return net(rows[i]);
      return moneyCols.includes(j) ? vnd(+v) : v;
    }),
  );
  const tips = [
    "Chi chung và đơn chờ xếp nằm ở dòng riêng. Công suất chỉ tính căn nội bộ. Bộ lọc chỉ áp dụng cho bảng bên dưới.",
    "Mỗi đơn tính một lần theo nguồn. Tỷ trọng dựa trên Gross toàn kỳ.",
    "Phí tháng đã chia theo ngày, kể cả khoản chưa trả. Nếu cùng một khoản được nhập thêm ở Phiếu chi, hãy kiểm tra để tránh tính hai lần.",
    "Mỗi dòng là phần chặng nằm trong kỳ. Ngày cuối là ngày rời căn và không tính thêm đêm.",
    "Số còn thu và còn trả hiện tại của mọi đơn chưa hủy, kể cả đơn tương lai. Không lọc theo kỳ báo cáo. Phiếu chờ duyệt chưa trừ vào số còn thu.",
    "Chi tiết từng cột trên biểu đồ. Chọn Năm để so sánh các tháng, chọn Tháng để so sánh các ngày.",
  ];
  return (
    <section className="dbCard dbPanel" id="rvg-report-detail">
      <div className="dbLine dbPanelTop">
        <div className="dbTabs">
          {panels.map((t, i) => (
            <button
              key={t}
              aria-pressed={panel === i}
              onClick={() => {
                change(i);
                find("");
              }}
            >
              {t}
            </button>
          ))}
        </div>
        <button
          className="dbDownload"
          disabled={!data.length}
          onClick={() =>
            csv(
              "RVG-" +
                panels[panel] +
                "-" +
                (panel === 4
                  ? "hien-tai"
                  : period.start + "-" + (forecast ? "du-kien" : "da-o")),
              [
                [
                  panels[panel],
                  panel === 4 ? "Hiện tại" : span(period),
                  panel === 4 ? "" : forecast ? "Dự kiến" : "Đã ở",
                  "Gross chưa trừ hoa hồng OTA",
                ],
                headers[panel],
                ...data,
              ],
            )
          }
        >
          ↓ Xuất CSV
        </button>
      </div>
      {panel === 4 && (
        <div className="dbBalances">
          <span>
            Đơn còn thu <b>{vnd(dues.collect)}</b>
          </span>
          <span>
            Còn trả Host <b>{vnd(dues.pay)}</b>
          </span>
        </div>
      )}
      <p>{tips[panel]}</p>
      {panel !== 2 && panel !== 5 && (
        <div className="dbFilter">
          <input
            type="search"
            aria-label="Tìm trong bảng"
            placeholder={
              [
                "Mã căn, loại căn",
                "Tên nguồn",
                "",
                "Mã đơn, căn, nguồn",
                "Mã đơn, Host, nguồn",
              ][panel]
            }
            value={query}
            onChange={(e) => find(e.target.value)}
          />
          {panel === 0 && (
            <>
              <select
                aria-label="Nhóm căn"
                value={group}
                onChange={(e) => groupBy(e.target.value)}
              >
                {categories.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <select
                aria-label="Sắp xếp"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                {[
                  "Lợi nhuận cao",
                  "Lợi nhuận thấp",
                  "Doanh thu cao",
                  "Mã căn",
                ].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </>
          )}
          <small>{data.length} dòng</small>
        </div>
      )}
      <DataTable titles={headers[panel]} rows={formatted} />
    </section>
  );
}
export default function Dashboard({ state }: { state: State }) {
  const { board, today } = state;
  const [unit, mode] = useState<Interval>("Tháng");
  const [day, pick] = useState(today);
  const [plan, toggle] = useState(false);
  const [estimate, guess] = useState(true);
  const [panel, tab] = useState(0),
    [query, find] = useState("");
  const future =
    day.slice(0, unit === "Năm" ? 4 : unit === "Tháng" ? 7 : 10) >
    today.slice(0, unit === "Năm" ? 4 : unit === "Tháng" ? 7 : 10);
  const forecast = plan || future;
  const { current, prior } = useMemo(
    () => range(day, unit, today, forecast),
    [day, unit, today, forecast],
  );
  const report = useMemo(
    () => calculate(board, current, forecast, estimate),
    [board, current, forecast, estimate],
  );
  const previous = useMemo(
    () => calculate(board, prior, forecast, estimate),
    [board, prior, forecast, estimate],
  );
  const dues = useMemo(() => balances(board), [board]);
  const v = report.total,
    p = previous.total,
    a = occupancy(v),
    b = occupancy(p);
  const open = (index: number, text = "") => {
    tab(index);
    find(text);
    document
      .getElementById("rvg-report-detail")
      ?.scrollIntoView({ block: "start" });
  };
  function move(delta: number) {
    const next = shift(current.start, unit, delta);
    if (next.slice(0, 4) >= "2000" && next.slice(0, 4) <= "2099")
      pick(
        next === today.slice(0, 7) + "-01" && unit === "Tháng" ? today : next,
      );
  }
  const alerts = [
    report.missing ? report.missing + " lượt căn/tháng thiếu tiền thuê" : "",
    report.provisional
      ? report.provisional +
        " lượt căn/tháng " +
        (estimate ? "tạm tính theo hợp đồng" : "chưa ghi chi phí")
      : "",
    report.review ? report.review + " phiếu chi đang chờ duyệt" : "",
    report.unassigned ? report.unassigned + " đêm chờ xếp căn" : "",
    report.skipped ? report.skipped + " đơn chưa tính theo trạng thái" : "",
    !previous.orders
      ? "kỳ trước chưa có đơn được tính"
      : previous.missing || previous.provisional
        ? "chi phí kỳ trước chưa đủ hoặc đang ước tính"
        : "",
  ].filter(Boolean);
  return (
    <section className="rvgDb">
      <div className="dbLine dbTitle">
        <div>
          <small>RIVERGATE &nbsp; / &nbsp; BÁO CÁO &nbsp; · &nbsp; V1.7A</small>
          <h1>Doanh thu và lợi nhuận</h1>
        </div>
        <div className="dbControls">
          <div className="dbGroup">
            {units.map((u) => (
              <button key={u} aria-pressed={u === unit} onClick={() => mode(u)}>
                {u}
              </button>
            ))}
          </div>
          <div className="dbPeriod">
            <button
              disabled={current.start === "2000-01-01"}
              aria-label="Kỳ trước"
              onClick={() => move(-1)}
            >
              ‹
            </button>
            {unit === "Năm" ? (
              <select
                aria-label="Năm báo cáo"
                value={day.slice(0, 4)}
                onChange={(e) => pick(e.target.value + day.slice(4, 7) + "-01")}
              >
                {Array.from({ length: 100 }, (_, i) => (
                  <option key={i}>{2000 + i}</option>
                ))}
              </select>
            ) : (
              <input
                aria-label="Kỳ báo cáo"
                key={unit}
                type={unit === "Tháng" ? "month" : "date"}
                min={unit === "Tháng" ? "2000-01" : "2000-01-01"}
                max={unit === "Tháng" ? "2099-12" : "2099-12-31"}
                value={unit === "Tháng" ? day.slice(0, 7) : day}
                onChange={(e) => {
                  if (e.target.validity.valid && e.target.value)
                    pick(e.target.value + (unit === "Tháng" ? "-01" : ""));
                }}
              />
            )}
            <button
              disabled={shift(current.start, unit, 1).startsWith("2100")}
              aria-label="Kỳ sau"
              onClick={() => move(1)}
            >
              ›
            </button>
          </div>
          <button
            onClick={() => {
              pick(today);
              toggle(false);
            }}
          >
            Hiện tại
          </button>
        </div>
      </div>
      <div className="dbLine dbCompare">
        <div className="dbGroup">
          <button
            disabled={future}
            aria-pressed={!forecast}
            onClick={() => toggle(false)}
          >
            Đã ở
          </button>
          <button aria-pressed={forecast} onClick={() => toggle(true)}>
            Dự kiến
          </button>
        </div>
        <span>
          <b>{span(current)}</b> &nbsp; so với &nbsp; {span(prior)}
        </span>
        <label title="Lấy tiền thuê, quản lý và Internet từ hợp đồng khi chưa ghi chi phí tháng">
          <input
            type="checkbox"
            checked={estimate}
            onChange={(e) => guess(e.target.checked)}
          />{" "}
          Ước tính tháng chưa ghi
        </label>
        <small>Gross chưa trừ hoa hồng OTA</small>
      </div>
      <div className="dbMetrics">
        <Metric
          label="Doanh thu Gross"
          value={vnd(v.gross)}
          info={report.orders + " đơn · " + v.sold + " đêm phòng"}
          delta={previous.orders ? v.gross - p.gross : null}
        />
        <Metric
          label="Chi phí vận hành"
          value={vnd(cost(v))}
          info={"Thuê Host " + vnd(v.host)}
          delta={previous.orders || cost(p) ? cost(v) - cost(p) : null}
          invert
        />
        <Metric
          label="Lợi nhuận tạm tính"
          value={vnd(profit(v))}
          info={"Biên lợi nhuận " + pct(ratio(profit(v), v.gross))}
          delta={previous.orders ? profit(v) - profit(p) : null}
        />
        <Metric
          label="Công suất nội bộ"
          value={pct(a)}
          info={v.internal + " / " + v.available + " đêm có thể bán"}
          delta={a === null || b === null || !previous.orders ? null : a - b}
          unit
        />
      </div>
      {!!alerts.length && (
        <div className="dbCaution">
          <b>Cần kiểm tra</b> {alerts.join(" · ")}
          {report.missing > 0 && " · Lợi nhuận có thể cao hơn thực tế."}
        </div>
      )}
      <div className="dbCharts">
        <Trend key={unit + current.start} report={report} unit={unit} />
        <article className="dbCard dbOrigins">
          <div className="dbLine">
            <h2>Nguồn đặt phòng</h2>
            <button onClick={() => open(1)}>Xem tất cả ›</button>
          </div>
          {report.sources.length ? (
            report.sources.slice(0, 5).map((s) => (
              <button
                className="dbSource"
                key={s.name}
                onClick={() => open(3, s.name)}
              >
                <span>
                  <b>{s.name}</b>
                  <strong>{vnd(s.gross)}</strong>
                  <small>{pct(ratio(s.gross, v.gross))}</small>
                </span>
                <i>
                  <i style={{ width: (ratio(s.gross, v.gross) || 0) + "%" }} />
                </i>
              </button>
            ))
          ) : (
            <p className="dbEmpty">
              Chưa có đơn trong chế độ này. Chọn Dự kiến để xem thêm đơn đã xác
              nhận.
            </p>
          )}
          <div className="dbAdr">
            Giá bình quân / đêm{" "}
            <b>{v.sold ? vnd(Math.round(v.gross / v.sold)) : "—"}</b>
          </div>
        </article>
      </div>
      <Breakdown
        unit={unit}
        report={report}
        dues={dues}
        period={current}
        forecast={forecast}
        panel={panel}
        change={tab}
        query={query}
        find={find}
      />
      <details className="dbCard dbRules">
        <summary>Cách tính và phạm vi dữ liệu</summary>
        <p>
          <b>Đã ở</b> tính đơn đã check-in hoặc đã check-out, đến hết ngày hôm
          nay theo giờ Việt Nam. <b>Dự kiến</b> tính trọn kỳ và thêm đơn đã xác
          nhận. Đơn đã hủy, chưa xác nhận hoặc cần xử lý đều được loại ra. Đêm
          trả phòng không tính. Kỳ đang diễn ra được so với cùng phần thời gian
          kỳ trước.
        </p>
        <p>
          <b>Gross</b> là tổng giá đặt phòng, chia đều theo số đêm của tất cả
          căn trong đơn. Phần lẻ được phân bổ theo từng đồng. Tiền khách đã trả
          theo ngày và phụ thu POS nằm ở Sổ quỹ, không cộng thêm vào Gross.
        </p>
        <p>
          <b>Lợi nhuận tạm tính</b> bằng Gross trừ chi phí tháng, giá thuê Host
          theo đêm của từng chặng và phiếu chi đã duyệt theo ngày lập tại Việt
          Nam. Chưa trừ hoa hồng OTA. Không tính tiền cọc, không trừ lần thứ hai
          khi trả tiền chủ nhà hay Host. Chi chung không phân bổ về từng căn.
        </p>
        <p>
          <b>Chi phí tháng</b> chia đều theo ngày lịch. Khi bật Ước tính tháng
          chưa ghi, hệ thống tạm lấy tiền thuê, phí quản lý và Internet từ hợp
          đồng hiện có cho những tháng chưa có bảng phí của căn. Nếu tắt, chỉ
          dùng bảng phí đã ghi. Khoản chưa nhập tính bằng 0. Tháng lẻ vẫn dùng
          đủ tiền tháng nếu chưa chỉnh ở Chi phí. Số kỳ trước cũng phụ thuộc vào
          dữ liệu đã nhập.
        </p>
        <p>
          <b>Công suất</b> ước tính theo đêm đã xếp căn nội bộ trên số đêm có
          thể bán, dựa vào thời hạn hợp đồng và trạng thái hiện tại. Đêm đã có
          khách vẫn được tính. Không có lịch sử ngày bảo trì nên công suất quá
          khứ có thể thay đổi khi đổi trạng thái căn.
        </p>
        <p>
          <b>Công nợ</b> dùng số dư hiện tại của toàn bộ đơn chưa hủy, gồm cả
          đơn chưa xác nhận, không dùng để tính lợi nhuận trong kỳ. Sử dụng nút
          ↻ Bản ở thanh menu để tải thay đổi từ nhóm.
        </p>
      </details>
    </section>
  );
}
