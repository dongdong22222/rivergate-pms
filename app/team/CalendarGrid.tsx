import {colorStyle,type SalesChannel} from "./salesChannels";
import { ota, payLabel, sourceKey, mode } from "./smart/payment";
import { memo, type Dispatch, type SetStateAction } from "react";
import {
  type Unit,
  type Order,
  type Stay,
  nights,
  active,
  kinds,
  add,
} from "../schedule";

export const cash = (n: number) => n.toLocaleString("vi-VN") + "đ";
export const date = (d: string) => d.slice(8) + "/" + d.slice(5, 7);
export const weekday = (d: string) =>
  ["CN", "T2", "T3", "T4", "T5", "T6", "T7"][new Date(d).getUTCDay()];
export const norm = (v: string) =>
  v
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s/g, "");
// Display only. Never infer payment collection or checkout from the palette.
export const calendarTones = [
  ["booking", "Booking"],
  ["agoda", "Agoda"],
  ["expedia", "Expedia / EPX"],
  ["airbnb", "Airbnb"],
  ["direct", "Trực tiếp"],
  ["host", "Host"],
  ["out", "Đã check-out"],
  ["other", "Kênh khác"],
] as const;
type CalendarTone = (typeof calendarTones)[number][0];
export function stayTone(
  booking: Pick<Order, "source" | "status">,
  unit?: Pick<Unit, "kind">,
): CalendarTone {
  // Each segment can be assigned to a different room. Check-in leaves the source intact.
  if (booking.status === "Đã check-out") return "out";
  // External rental is independent of the booking sales source.
  const key = norm(booking.source).replace(/[^a-z0-9]/g, "");
  if (/^(host|canhost|nhahost|thuengoai)\d*$/.test(key)) return "host";
  if (/^(booking(com)?|bkg|bdc)\d*$/.test(key)) return "booking";
  if (
    /^(direct(booking)?|tructiep|dattructiep|khachtructiep|walkin|khachle)\d*$/.test(
      key,
    )
  )
    return "direct";
  if (/^(aib|aibnb|airb|abnb|airbnb)(com|aib)?\d*$/.test(key)) return "airbnb";
  if (
    /^(expedia|expediaepx|epx|exp|epedia)\d*(otacollect|collect|hotelcollect)?$/.test(
      key,
    )
  )
    return "expedia";
  switch (sourceKey(booking.source)) {
    case "Airbnb":
      return "airbnb";
    case "Agoda":
      return "agoda";
    case "Expedia":
      return "expedia";
    default:
      return "other";
  }
}

export function StayFlag({ status }: { status: string }) {
  const flag =
    status === "Đã check-in"
      ? "✓"
      : status === "Cần xử lý"
        ? "!"
        : status === "Chưa xác nhận"
          ? "?"
          : "";
  if (!flag) return null;
  return (
    <span
      className="stayFlag"
      data-icon={flag}
      title={status}
      aria-hidden="true"
    >
      {flag}
    </span>
  );
}

export const statuses = [
  "Chưa xác nhận",
  "Đã xác nhận",
  "Đã check-in",
  "Đã check-out",
  "Cần xử lý",
  "Đã hủy",
];
export const categories = [...kinds, "Căn Host"];
type Pair = { s: Stay; b: Order };
const sorter = new Intl.Collator("vi", { numeric: true });
export function indexSchedule(
  rooms: Unit[],
  orders: Order[],
  hosts: { id: string; name: string }[],
) {
  const units = new Map(rooms.map((r) => [r.id, r]));
  const partners = new Map(hosts.map((h) => [h.id, h.name]));
  const pool = rooms
    .filter((r) => r.active && !r.maintenance)
    .sort((a, b) => sorter.compare(a.code, b.code));
  const byRoom = new Map<string, Pair[]>(),
    byStay = new Map<string, Pair>();
  const all: Pair[] = [],
    text = new Map<string, string>();
  for (const b of orders) {
    if (!active(b)) continue;
    text.set(
      b.id,
      norm(
        [
          b.name,
          b.id,
          b.source,
          b.phone,
          b.noburi?.code || "",
          ...b.stays.map((s) => units.get(s.room)?.code),
        ].join(" "),
      ),
    );
    for (const s of b.stays) {
      const x = { s, b };
      all.push(x);
      byStay.set(s.id, x);
      if (s.room) {
        if (!byRoom.has(s.room)) byRoom.set(s.room, []);
        byRoom.get(s.room)!.push(x);
      }
    }
  }
  return { units, partners, pool, byRoom, byStay, all, text };
}
type Data = ReturnType<typeof indexSchedule>;
// A stay removes one unit at check-in and returns it at checkout. Include the waiting list.
export function inventory(data: Data, start: string, count: number) {
  const end = add(start, count);
  const deltas = Array.from({ length: count + 1 }, () => kinds.map(() => 0));
  for (const r of data.pool) {
    const i = kinds.indexOf(r.type);
    if (r.kind === "internal" && i >= 0) deltas[0][i]++;
  }
  for (const { s } of data.all) {
    if (s.end <= start || s.start >= end) continue;
    const r = data.units.get(s.room),
      i = kinds.indexOf(r?.type ?? s.type);
    if (
      i < 0 ||
      (s.room && (!r || r.kind !== "internal" || !r.active || r.maintenance))
    )
      continue;
    deltas[s.start <= start ? 0 : nights(start, s.start)][i]--;
    deltas[s.end >= end ? count : nights(start, s.end)][i]++;
  }
  deltas.pop();
  for (let j = 1; j < count; j++)
    for (let i = 0; i < kinds.length; i++) deltas[j][i] += deltas[j - 1][i];
  return deltas;
}
type Props = {
  data: Data;
  channels: SalesChannel[];
  days: string[];
  kind: string;
  term: string;
  fold: string[];
  F: Dispatch<SetStateAction<string[]>>;
  zoom: number;
  label: number;
  pending: Map<string, number>;
  assign: boolean;
  today: string;
  open: (b: Order) => void;
  quick: (b: Order) => void;
  viewport: number;
};
const money = new Intl.NumberFormat("vi-VN");
function RoomLines({
  data,
  channels,
  days,
  kind,
  term,
  fold,
  F,
  zoom,
  label,
  pending,
  assign,
  open,
  quick,
  today,
  viewport,
}: Props) {
  const start = days[0],
    end = add(start, days.length),
    tomorrow = add(today, 1);
  return categories.map((g) => {
    if (kind && kind !== g && g !== "Căn Host") return null;
    const rows = data.pool.filter((r) =>
      g === "Căn Host"
        ? r.kind === "external" && (!kind || kind === g || kind === r.type)
        : r.type === g && r.kind === "internal",
    );
    if (!rows.length) return null;
    const closed = fold.includes(g);
    return (
      <div key={g} className="calGroup">
        <button
          className="groupRow"
          style={{ width: viewport || "100%" }}
          aria-expanded={!closed}
          onClick={() =>
            F((prev) =>
              prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g],
            )
          }
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M4 6l4 4 4-4"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          {g}
          <span>{rows.length} căn</span>
        </button>
        {!closed &&
          rows.map((r) => {
            const host = data.partners.get(r.hostId) || "";
            return (
              <div
                key={r.id}
                className={
                  "line unit" +
                  (term && norm(r.code).includes(term) ? " codeHit" : "")
                }
                data-room={r.id}
                id={"unit-" + r.id}
                tabIndex={-1}
              >
                <b title={host || r.code} style={{ width: label }}>
                  {r.code}
                  {r.kind === "external" && <small> {host}</small>}
                </b>
                {data.byRoom.get(r.id)?.map(({ b, s }) => {
                  if (s.end <= start || s.start >= end) return null;
                  const a = Math.max(0, nights(start, s.start)),
                    w =
                      (Math.min(days.length, nights(start, s.end)) - a) * zoom;
                  const wait = pending.get(b.id) || 0,
                    due = ota(b) ? 0 : Math.max(0, b.gross - b.paid - wait);
                  const info = b.sharedHostBlock ? ("Host đã giữ · "+(b.sharedHostBlock==="rem"?"REM":"Refined Saigon")+" · "+date(s.start)+" → "+date(s.end)) : [
                    b.name,
                    b.id,
                    r.code,
                    b.status,
                    r.kind === "external" ? "Căn Host" : "",
                    date(s.start) + " → " + date(s.end),
                    s.type !== r.type ? "Đặt "+s.type+" → ở "+r.type : "",
                    b.arrival,
                    b.source,
                    cash(b.gross),
                    payLabel(b, wait),
                    b.printed ? "Đã in" : "Chưa in",
                    b.note,
                  ]
                    .filter(Boolean)
                    .join(" · ");
                  const drag = assign && !b.locked && !s.sent;
                  return (
                    <button
                      key={s.id}
                      className={
                        "bar" +
                        (w < 77 ? " tiny" : w < 175 ? " short" : "") +
                        (s.start < start ? " before" : "") +
                        (s.end > end ? " after" : "")
                      }
                      aria-label={info}
                      data-ota={!b.sharedHostBlock && (ota(b) || undefined)}
                      data-shared-host={b.sharedHostBlock||undefined}
                      data-stay={s.id}
                      data-moved77={s.type!==r.type||undefined}
                      data-rg-tone={stayTone(b, r)}
                      draggable={drag}
                      onDragStart={(e) =>
                        e.dataTransfer.setData("text/plain", s.id)
                      }
                      onContextMenu={(e) => {
                        e.preventDefault();
                        quick(b);
                      }}
                      onClick={() => open(b)}
                      style={{
                        ...colorStyle(b.source,b.status,channels),
                        left: label + a * zoom + 1.5,
                        width: Math.max(w - 3, 1),
                        opacity:
                          !term || data.text.get(b.id)?.includes(term)
                            ? 1
                            : 0.19,
                      }}
                    >
                      {drag &&
                        w >= 45 &&
                        s.end <= end &&
                        !b.stays.some(
                          (t) => t.line === s.line && t.start === s.end,
                        ) && (
                          <span
                            className="handle"
                            title="Kéo để đổi ngày đi"
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              e.dataTransfer.setData(
                                "text/plain",
                                "end:" + s.id,
                              );
                            }}
                          />
                        )}
                      {b.sharedHostBlock?<span className="calName">▣ Host · {b.sharedHostBlock==="rem"?"REM":"Refined"}</span>:<span className="calName">
                        {s.type!==r.type&&<span className="mark77" title={"Đặt "+s.type+" → ở "+r.type}>⇄{w>180?" "+s.type:""}</span>}
                        <StayFlag status={b.status} />
                        {ota(b) && w >= 60 && (
                          <span className="soTag">OTA</span>
                        )}
                        {w >= 80 &&
                          mode(b) === "hotel" &&
                          sourceKey(b.source) === "Expedia" && (
                            <span className="soTag soHotel">Quầy</span>
                          )}
                        {b.locked ? "▣ " : ""}
                        {w < 45
                          ? b.locked
                            ? ""
                            : b.name
                                .trim()
                                .split(/\s+/)
                                .at(-1)
                                ?.slice(0, w < 32 ? 1 : 2)
                          : b.name}
                      </span>}
                      {!b.sharedHostBlock&&<>
                      <span className="calMeta">
                        {b.arrival && b.arrival + " · "}
                        {b.printed ? "Đã in" : "Chưa in"}
                        {b.note && " · ✎ " + b.note}
                      </span>
                      <span className="calPrice">
                        <em
                          className={
                            !due ? "ok" : s.end <= tomorrow ? "late" : ""
                          }
                        >
                          {ota(b)
                            ? "Không thu khách"
                            : due
                              ? "Còn " + money.format(due) + "đ"
                              : wait
                                ? "Đợi duyệt"
                                : "✓ Đủ"}
                          {wait > 0
                            ? " · " + (due ? "Chờ " : "") + cash(wait)
                            : ""}
                        </em>{" "}
                        · {b.source} · {cash(b.gross)}
                      </span>
                      {w < 175 && (
                        <i
                          aria-hidden="true"
                          className={
                            ota(b) ? "soDot" : due || wait ? "unpaid" : "paid"
                          }
                        />
                      )}
                      </>}
                    </button>
                  );
                })}
              </div>
            );
          })}
      </div>
    );
  });
}
export const Lanes = memo(RoomLines);
