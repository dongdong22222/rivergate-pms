import { remDemand } from "./inventory75";
import type { Board } from "../model";
import { orderBranch, roomBranch, type Branch } from "../branches";
import { active, nights } from "../../schedule";
import {
  PRICE_ROOMS,
  amountOK,
  dateAdd,
  dateOK,
  priceKey,
  fromEntry,
  suggestedAmount,
  weekend,
  readKey,
  target,
  type Drafts,
  type PriceRoom,
  type Demand,
} from "./priceModel";
import { seasonFor, seasonalPoints, type Season } from "./season";
import { bookingPulse, pickupPoints } from "./intelligence";
export const HORIZON = 30;
export const PRICING_ENGINE = "V75";
export const largeRoom = (r: PriceRoom) => r === "2PN" || r === "3PN";
// Rate-only large-room planning is distinct from sellable inventory.
export function priceDraftEligible(room: PriceRoom, demand: Demand): boolean {
  return demand.capacity > 0
    ? demand.assigned + demand.pending < demand.capacity
    : demand.capacity === 0 && largeRoom(room);
}
export function unknownStockLabel(branch: Branch, room: PriceRoom) {
  return branch === "refined" && largeRoom(room)
    ? "Host / chưa rõ tồn"
    : "Chưa có tồn nội bộ";
}
export type References = Partial<Record<PriceRoom, number>>;
export type Policy = {
  enabled: boolean;
  market: boolean;
  autoSend?: boolean;
  sellout?: boolean;
  down: number;
  up: number;
  floors: References;
  references: References;
};
export const defaults: Policy = {
  enabled: false,
  market: false,
  autoSend: false,
  sellout: false,
  down: 15,
  up: 15,
  floors: {},
  references: {},
};
export type Quote = {
  room: PriceRoom;
  date: string;
  price: number;
  url: string;
  listing: string;
};
export type MarketEvent = {
  name: string;
  from: string;
  to: string;
  url: string;
};
export type Market = {
  status: string;
  quotes: Quote[];
  events?: MarketEvent[];
};
export type Proposal = {
  floor75b?: number;
  id: string;
  room: PriceRoom;
  date: string;
  demand: Demand;
  base: number | null;
  price: number | null;
  pct: number | null;
  basis: string;
  sample: number;
  reason: string;
  season?: Season;
  quote?: Quote;
  event?: MarketEvent;
};
export type Run = {
  id: string;
  branch: Branch;
  slot: string;
  trigger?: "manual" | "cron";
  started_at: string;
  finished_at: string | null;
  status: string;
  message: string;
  proposals: Proposal[];
  market: Market | null;
  policy?: Policy & { _ap31?: { engine?: string } };
};
export function validateReferences(v: unknown): References | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const out: References = {};
  for (const [r, n] of Object.entries(v)) {
    if (!PRICE_ROOMS.includes(r as PriceRoom) || !amountOK(n) || n < 10000)
      return null;
    out[r as PriceRoom] = n;
  }
  return out;
}
function median(values: number[]) {
  if (!values.length) return null;
  const a = [...values].sort((x, y) => x - y);
  return Math.round(
    (a[Math.floor((a.length - 1) / 2)] + a[Math.ceil((a.length - 1) / 2)]) / 2,
  );
}
// Existing branch-local draft, never a live OTA quote. Take one stable anchor per class.
export function draftReferences(
  draft: Drafts,
  branch: Branch,
  today: string,
): References {
  const out: References = {};
  for (const room of PRICE_ROOMS) {
    const values = Object.entries(draft).flatMap(([k, d]) => {
      const id = readKey(k);
      if (
        !id ||
        id.branch !== branch ||
        id.room !== room ||
        id.date < today ||
        id.date > dateAdd(today, 30)
      )
        return [];
      const price = target(branch, d);
      return amountOK(price) && price >= 10000 ? [price] : [];
    });
    const ref = median(values);
    if (ref !== null) out[room] = ref;
  }
  return out;
}
export function validatePolicy(v: unknown): Policy | null {
  if (!v || typeof v !== "object") return null;
  const x = v as Policy;
  if (
    typeof x.enabled !== "boolean" ||
    typeof x.market !== "boolean" ||
    (x.autoSend !== undefined && typeof x.autoSend !== "boolean") ||
    (x.sellout !== undefined && typeof x.sellout !== "boolean") ||
    !Number.isInteger(x.down) ||
    x.down < 0 ||
    x.down > 30 ||
    !Number.isInteger(x.up) ||
    x.up < 0 ||
    x.up > 30 ||
    !x.floors ||
    typeof x.floors !== "object" ||
    Array.isArray(x.floors)
  )
    return null;
  const floors: Policy["floors"] = {};
  for (const [r, n] of Object.entries(x.floors)) {
    if (!PRICE_ROOMS.includes(r as PriceRoom) || !amountOK(n)) return null;
    floors[r as PriceRoom] = n;
  }
  const references =
    x.references === undefined ? {} : validateReferences(x.references);
  if (!references) return null;
  return {
    enabled: x.enabled,
    market: x.market,
    autoSend: x.autoSend === true,
    sellout: x.sellout === true,
    down: x.down,
    up: x.up,
    floors,
    references,
  };
}
export function occupancy(
  b: Board,
  branch: Branch,
  r: PriceRoom,
  d: string,
): Demand {
  if (branch === "rem") return remDemand(b, r, d);
  const ids = new Set(
    b.rooms
      .filter(
        (u) =>
          u.active &&
          !u.maintenance &&
          u.kind === "internal" &&
          u.type === r &&
          roomBranch(u) === branch,
      )
      .map((u) => u.id),
  );
  const assigned = new Set<string>();
  let pending = 0,
    outside = 0;
  for (const o of b.orders.filter(active)) {
    const owner = orderBranch(o, b.rooms);
    for (const s of o.stays) {
      if (s.type !== r || s.start > d || s.end <= d) continue;
      if (ids.has(s.room)) assigned.add(s.room);
      else if (owner === branch) {
        if (!s.room) pending++;
        else if (b.rooms.some((u) => u.id === s.room && u.kind === "external"))
          outside++;
      }
    }
  }
  return { capacity: ids.size, assigned: assigned.size, pending, outside };
}
// Ignore implausible PMS totals per night; such orders need review, not automatic price anchoring.
const plausiblePmsNight = (n: number) =>
  amountOK(n) && n >= 100000 && n <= 20000000;
export function historical(
  b: Board,
  branch: Branch,
  r: PriceRoom,
  today: string,
) {
  const values: number[] = [];
  for (const o of b.orders) {
    if (
      o.status !== "Đã check-out" ||
      o.stays.length !== 1 ||
      orderBranch(o, b.rooms) !== branch ||
      !amountOK(o.gross)
    )
      continue;
    const s = o.stays[0],
      n = nights(s.start, s.end);
    if (
      s.type !== r ||
      !dateOK(s.start) ||
      !dateOK(s.end) ||
      s.end > today ||
      s.end < dateAdd(today, -90) ||
      !Number.isInteger(n) ||
      n <= 0
    )
      continue;
    // Gross recorded in PMS is only a historical reference, not a verified OTA customer rate.
    const p = Math.round(o.gross / n);
    if (plausiblePmsNight(p)) values.push(p);
  }
  values.sort((a, b) => a - b);
  return {
    count: values.length,
    median:
      values.length >= 3
        ? Math.round(
            (values[Math.floor((values.length - 1) / 2)] +
              values[Math.ceil((values.length - 1) / 2)]) /
              2,
          )
        : null,
  };
}
// A confirmed one-room order can supply a fallback even before check-out.
// Recorded Gross/nights is not independently verified guest-visible rate or market data.
export function bookingReference(
  b: Board,
  branch: Branch,
  r: PriceRoom,
  today: string,
) {
  const values: number[] = [];
  for (const o of b.orders) {
    if (
      !["Đã xác nhận", "Đã check-in", "Đã check-out"].includes(o.status) ||
      o.stays.length !== 1 ||
      orderBranch(o, b.rooms) !== branch ||
      !amountOK(o.gross)
    )
      continue;
    const s = o.stays[0];
    if (
      s.type !== r ||
      !dateOK(s.start) ||
      !dateOK(s.end) ||
      s.end < dateAdd(today, -90) ||
      s.start > dateAdd(today, 60)
    )
      continue;
    const n = nights(s.start, s.end);
    if (!Number.isInteger(n) || n <= 0) continue;
    const value = Math.round(o.gross / n);
    if (plausiblePmsNight(value)) values.push(value);
  }
  return { count: values.length, median: median(values) };
}
// Local Vietnam time; stable reference, never compound cuts on the last written price.
export function selloutStage(now: number, ratio: number) {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  const step =
    hour >= 22
      ? 40
      : hour >= 20
        ? 35
        : hour >= 18
          ? 25
          : hour >= 15
            ? 20
            : hour >= 12
              ? 15
              : hour >= 10
                ? 10
                : 0;
  return ratio >= 1 ? 0 : ratio >= 0.85 ? Math.floor(step / 2) : step;
}
// Only REM. The stored public floor is the lowest permitted price.
export function band75b(
  days: number,
  occupancy: number,
  peak: boolean,
  last: boolean,
  down: number,
  up: number,
) {
  const maxCut =
    last || occupancy >= 0.85
      ? 0
      : peak
        ? 5
        : days <= 1 && occupancy < 0.3
          ? 25
          : days <= 3 && occupancy < 0.5
            ? 20
            : days <= 7
              ? 15
              : 10;
  return {
    down: Math.min(down, maxCut),
    up: Math.min(
      up,
      last || occupancy >= 0.85 ? 30 : peak || occupancy >= 0.7 ? 25 : 15,
    ),
  };
}
export function generate(
  b: Board,
  branch: Branch,
  today: string,
  p: Policy,
  market: Market | null,
  now = Date.now(),
): Proposal[] {
  return PRICE_ROOMS.flatMap((room) => {
    const h = historical(b, branch, room, today),
      bookedRef = bookingReference(b, branch, room, today),
      ref = p.references?.[room] ?? null;
    return Array.from({ length: HORIZON }, (_, i) => {
      const date = dateAdd(today, i),
        demand = occupancy(b, branch, room, date),
        season = seasonFor(date);
      const quotes =
        market?.quotes
          .filter((q) => q.room === room && q.date === date)
          .sort((a, b) => a.price - b.price) || [];
      const quote = quotes[Math.floor(quotes.length / 2)];
      const event = market?.events?.find((e) => date >= e.from && date <= e.to);
      const base = h.median ?? ref ?? bookedRef.median ?? quote?.price ?? null;
      const basis =
        h.median !== null
          ? "Gross lịch sử (" + h.count + " đơn)"
          : ref !== null
            ? "Giá tham chiếu đã lưu"
            : bookedRef.median !== null
              ? "Gross đơn PMS (" + bookedRef.count + " đơn)"
              : quote
                ? "AI tìm giá công khai"
                : "Thiếu dữ liệu";
      const sample =
        h.median !== null ? h.count : ref !== null ? 0 : bookedRef.count;
      let pct = 0,
        reason = "",
        price: number | null = null,
        boost = 0;
      const booked = demand.assigned + demand.pending;
      const ratio = demand.capacity ? booked / demand.capacity : null;
      const flex = branch === "rem" && ratio !== null && ratio < 1 && !!base;
      const peak = !!season || !!event;
      const band = flex
        ? band75b(i, ratio!, peak, demand.capacity - booked === 1, p.down, p.up)
        : p;
      const floor75b =
        flex && p.floors[room]
          ? Math.max(
              p.floors[room]!,
              Math.ceil((base! * (100 - band.down)) / 100),
            )
          : undefined;
      if (!demand.capacity)
        reason = largeRoom(room)
          ? unknownStockLabel(branch, room) +
            "; " +
            (base
              ? "chỉ lập giá, cần xác minh tồn và chi phí trước khi bán."
              : "thiếu giá tham chiếu.")
          : "Chưa có căn nội bộ; không lập giá bán.";
      else if (booked >= demand.capacity)
        reason = "Đã xếp/chờ đủ sức chứa nội bộ; không tạo giá bán mới.";
      else if (!base)
        reason =
          "Chưa có giá tham chiếu. Cần đơn xác nhận có Gross, giá đã soạn hoặc nguồn thị trường.";
      else {
        if (ratio !== null && ratio < 0.3)
          pct = i <= 1 ? -15 : i <= 3 ? -10 : i <= 7 ? -5 : 0;
        else if (ratio !== null && ratio < 0.6)
          pct = i <= 2 ? -10 : i <= 7 ? -5 : 0;
        else if (ratio !== null && ratio >= 0.85) pct = i <= 14 ? 15 : 10;
        else if (ratio !== null && ratio >= 0.7) pct = 5;
        if (weekend(date) && i > 1) pct += 5;
        pct += seasonalPoints(season, i, ratio);
        if (event && !season && ratio !== null && ratio >= 0.6) pct += 5;
        if (quote && quotes.length >= 2 && quote.price < base * 0.9) pct -= 5;
        if (quote && quote.price > base * 1.1) pct += 5;
        if (flex) {
          if (!peak && i <= 1 && ratio! < 0.3) pct -= 5;
          if (ratio! >= 0.85) pct += 5;
          if (demand.capacity - booked === 1) pct = Math.max(pct, 15);
        }
        boost = pickupPoints(
          bookingPulse(b, branch, room, date, now),
          i,
          ratio,
        );
        if (boost && p.floors[room] && basis !== "AI tìm giá công khai") {
          const prior = Math.max(-band.down, Math.min(band.up, pct));
          pct = Math.min(band.up, prior + boost);
          boost = pct - prior;
        } else boost = 0;
        const rescue =
          p.sellout &&
          i === 0 &&
          p.floors[room] &&
          basis !== "AI tìm giá công khai" &&
          ratio !== null
            ? selloutStage(now, ratio)
            : 0;
        if (rescue) pct = Math.min(pct, -rescue);
        pct = Math.max(-band.down, Math.min(band.up, pct));
        price = suggestedAmount(
          {
            id: priceKey(branch, room, date),
            room,
            date,
            price: base,
            demand,
            market: quote?.price ?? null,
            floor: floor75b ?? p.floors[room] ?? null,
          },
          pct,
          band.down,
          band.up,
        );
        if (
          price !== null &&
          !fromEntry(
            branch,
            branch === "refined" ? "expedia" : "planned",
            price,
          )
        )
          price = null;
        reason =
          price === null
            ? "Giá sàn hoặc quy đổi vượt giới hạn; bỏ qua."
            : pct < 0
              ? "Còn căn, ưu tiên tăng khả năng đặt."
              : pct > 0
                ? "Nhu cầu/giá tham chiếu cao hơn, giữ biên doanh thu."
                : i > 7
                  ? "Còn xa ngày đến, giữ mức tham chiếu."
                  : "Giữ mức tham chiếu.";
        if (rescue && price !== null && pct < 0)
          reason +=
            " Auto Sell-Out hôm nay: mục tiêu giảm " +
            -pct +
            "% từ mốc, có giá sàn.";
      }
      // Unknown availability: provide a price-only 2PN/3PN plan, not a sellable quantity.
      // No reductions based on unknown occupancy; retain the stable source anchor.
      if (!demand.capacity && largeRoom(room) && base) {
        pct = Math.min(
          p.up,
          (weekend(date) ? 5 : 0) +
            (demand.outside + demand.pending >= 2 ? 5 : 0) +
            seasonalPoints(season, i, null),
        );
        const candidate = suggestedAmount(
          {
            id: priceKey(branch, room, date),
            room,
            date,
            price: base,
            demand,
            market: quote?.price ?? null,
            floor: p.floors[room] ?? null,
          },
          pct,
          p.down,
          p.up,
        );
        if (
          candidate !== null &&
          fromEntry(
            branch,
            branch === "refined" ? "expedia" : "planned",
            candidate,
          )
        )
          price = candidate;
        else reason += " Giá sàn hoặc quy đổi vượt giới hạn.";
      }
      if (boost && price !== null)
        reason +=
          " Tín hiệu booking 24h: +" + boost + " điểm % từ mốc giá ổn định.";
      if (event && price !== null)
        reason += " Sự kiện có nguồn AI: " + event.name + ".";
      if (season && price !== null)
        reason +=
          " " + season.name + ": tính thêm tín hiệu mùa vụ theo công suất.";
      if (price !== null && sample > 0 && sample < 3)
        reason += " Mẫu ít, chỉ tham khảo.";
      if (floor75b) {
        if (price !== null) pct = Math.round((price / base! - 1) * 1000) / 10;
        reason +=
          " Sàn theo ngày " +
          floor75b.toLocaleString("vi-VN") +
          " đ. Biên theo mốc −" +
          band.down +
          "% / +" +
          band.up +
          "%.";
      }
      return {
        ...(floor75b ? { floor75b } : {}),
        id: priceKey(branch, room, date),
        room,
        date,
        demand,
        base,
        price,
        pct: price === null ? null : pct,
        basis,
        sample,
        reason,
        ...(quote ? { quote } : {}),
        ...(season ? { season } : {}),
        ...(event ? { event } : {}),
      };
    });
  });
}
