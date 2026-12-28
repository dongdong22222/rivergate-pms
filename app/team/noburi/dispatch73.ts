import {
  active,
  overlap,
  validate,
  nights,
  type Order,
  type Stay,
} from "../../schedule";
import { roomBranch, orderBranch, normCode, type Branch } from "../branches";
import type { Board } from "../model";
import { date } from "./syncModel";
import { isSnapshot, matching73, type FullSnapshot } from "./fullSync";
export type Assignment = {
  id: string;
  from: string;
  to: string;
  code: string;
  start: string;
  end: string;
};
const sofa = "Studio sofa";
const normalize = (v: string) => v.trim().normalize("NFC").toLowerCase();
export function inspect73(b: Board, day: string) {
  const seen = new Map<string, string>(),
    issues = new Map<string, string>();
  for (const o of b.orders) {
    if (!active(o) || !o.stays.some((t) => t.end > day)) continue;
    if (o.noburi && !o.branch) issues.set(o.id, "Thiếu chủ đơn Noburi");
    if (
      o.stays.some((t) => {
        const r = b.rooms.find((x) => x.id === t.room);
        return (
          r?.kind === "internal" && roomBranch(r) !== orderBranch(o, b.rooms)
        );
      })
    )
      issues.set(o.id, "Căn khác chủ đơn");
    const a = o.noburi;
    if (!a) continue;
    for (const key of [
      a.id && "id:" + a.id,
      a.key && "key:" + a.key,
      a.code && "ota:" + normalize(a.channel) + ":" + normalize(a.code),
    ]) {
      if (!key) continue;
      const prev = seen.get(key);
      if (prev) {
        issues.set(prev, "Trùng định danh OTA/Noburi");
        issues.set(o.id, "Trùng định danh OTA/Noburi");
      }
      seen.set(key, o.id);
    }
  }
  return issues;
}
export function dispatch73(
  b: Board,
  snap: FullSnapshot,
  today: string,
  branch: Branch,
  upgrade: boolean,
) {
  const actions: Assignment[] = [],
    changed: Order[] = [];
  const empty = { actions: [] as Assignment[], changed: [] as Order[] };
  if (
    !isSnapshot(snap) ||
    !date(today) ||
    snap.branch !== branch ||
    validate(b.orders, b.rooms)
  )
    return empty;
  const rooms = b.rooms
    .filter(
      (r) =>
        r.kind === "internal" &&
        roomBranch(r) === branch &&
        r.active &&
        !r.maintenance &&
        r.code.trim() &&
        b.rooms.filter((t) => normCode(t.code) === normCode(r.code)).length ===
          1,
    )
    .sort((a, b) => a.code.localeCompare(b.code));
  const issues = inspect73(b, today);
  const orders = b.orders.slice();
  // Pending reservations of unknown ownership cannot be treated as free inventory for upgrades.
  const unknownSofa = b.orders
    .filter((x) => !x.branch && active(x))
    .flatMap((x) => x.stays.filter((t) => !t.room && t.type === sofa));
  const candidates = orders
    .filter(
      (o) =>
        o.branch === branch &&
        o.status === "Đã xác nhận" &&
        !o.locked &&
        !o.printed &&
        !o.localAssignment &&
        o.stays.length === 1 &&
        !o.stays[0].room &&
        o.stays[0].start === today &&
        !issues.has(o.id) &&
        matching73(b, o, snap),
    )
    .sort(
      (a, b) =>
        Number(a.stays[0].type === "Studio") -
          Number(b.stays[0].type === "Studio") ||
        b.stays[0].end.localeCompare(a.stays[0].end) ||
        a.id.localeCompare(b.id),
    );
  const remote = new Map<string, FullSnapshot["items"]>();
  for (const r of snap.items)
    if (r.status === "ACTIVE") {
      const k = normCode(r.room);
      if (!remote.has(k)) remote.set(k, []);
      remote.get(k)!.push(r);
    }
  const busy = (id: string, s: Stay) =>
    orders.some(
      (o) => active(o) && o.stays.some((t) => t.room === id && overlap(t, s)),
    ) ||
    (remote.get(normCode(b.rooms.find((x) => x.id === id)!.code)) || []).some(
      (r) =>
        !date(r.start) || !date(r.end) || (r.start < s.end && s.start < r.end),
    );
  for (const o of candidates) {
    const s = o.stays[0];
    if (
      !date(s.end) ||
      nights(today, s.end) > 90 ||
      !["Studio", sofa, "2PN", "3PN"].includes(s.type)
    )
      continue;
    const available = (type: string) =>
      rooms.find((r) => r.type === type && !busy(r.id, s));
    let unit = available(s.type);
    if (
      !unit &&
      branch === "rem" &&
      upgrade &&
      s.type === "Studio" &&
      rooms.some((r) => r.type === "Studio")
    ) {
      // Never take inventory from an outstanding Sofa reservation.
      const reserved =
        unknownSofa.some((t) => overlap(t, s)) ||
        orders.some(
          (x) =>
            active(x) &&
            orderBranch(x, b.rooms) === branch &&
            x.stays.some((t) => !t.room && t.type === sofa && overlap(t, s)),
        ) ||
        snap.items.some(
          (x) =>
            x.status === "ACTIVE" &&
            /sofa/i.test(x.room) &&
            x.start < s.end &&
            s.start < x.end &&
            !orders.some(
              (y) =>
                y.noburi?.key === x.key &&
                active(y) &&
                y.stays.some(
                  (t) =>
                    t.room &&
                    t.type === sofa &&
                    t.start === x.start &&
                    t.end === x.end,
                ),
            ),
        );
      if (!reserved) unit = available(sofa);
    }
    if (!unit) continue;
    const next: Order = {
      ...o,
      localAssignment: true,
      stays: [{ ...s, room: unit.id, type: unit.type }],
    };
    orders[orders.indexOf(o)] = next;
    changed.push(next);
    actions.push({
      id: o.id,
      from: s.type,
      to: unit.type,
      code: unit.code,
      start: s.start,
      end: s.end,
    });
  }
  return validate(orders, b.rooms) ? empty : { changed, actions };
}
