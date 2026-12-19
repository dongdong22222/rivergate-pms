import { active, type Order, type Unit, type Stay } from "../../schedule";
import { dateLabel } from "../ledger";
export type Stop = Pick<Stay, "line" | "room" | "start" | "end">;
export type Move = { from: string; to: string; day: string };
type Log = {
  action: "mark" | "clear" | "change";
  by: string;
  user: string;
  stamp: string;
  day: string;
  rev: number;
  until: string;
  count: number;
  places: Stop[];
  changedGuest?: boolean;
  restart?: boolean;
};
type Tracked = Order & { registration?: Log[] };
export function records(o: Order) {
  return (o as Tracked).registration ?? [];
}
export function bounds(o: Order) {
  const a = o.stays[0];
  return {
    from: o.stays.reduce((d, s) => (s.start < d ? s.start : d), a?.start || ""),
    until: o.stays.reduce((d, s) => (s.end > d ? s.end : d), a?.end || ""),
  };
}
function stops(o: Order): Stop[] {
  return o.stays
    .map(({ room, line, start, end }) => ({ line, start, end, room }))
    .sort((a, b) => a.line - b.line || a.start.localeCompare(b.start));
}
function transitions(o: Order) {
  const all = stops(o),
    list: Move[] = [];
  for (let i = 1; i < all.length; i++) {
    const prev = all[i - 1],
      s = all[i];
    if (
      prev.line === s.line &&
      prev.end === s.start &&
      prev.room &&
      prev.room !== s.room
    )
      list.push({ from: prev.room, to: s.room, day: s.start });
  }
  return list.sort((a, b) => a.day.localeCompare(b.day));
}
type Actor = Pick<Log, "by" | "user" | "stamp" | "day" | "rev">;
// A new approval applies to the whole booking as known on that date.
// Never accept history, actor or timestamps from a planner payload.
export function updateRecord(o: Tracked, prev: Order | undefined, who: Actor) {
  delete o.registration;
  if (!prev) return;
  const history = records(prev);
  if (history.length) o.registration = history;
  const before = stops(prev),
    next = stops(o);
  const guest = prev.name.trim() !== o.name.trim() || prev.guests !== o.guests;
  const shifted = JSON.stringify(before) !== JSON.stringify(next);
  if (
    !guest &&
    !shifted &&
    active(prev) === active(o) &&
    !(
      o.status === "Đã check-in" &&
      prev.status !== "Đã check-in" &&
      history.length
    )
  )
    return;
  if (
    !history.length &&
    (prev.status !== "Đã check-in" || !before.some((s) => s.room))
  )
    return;
  // Store the previous itinerary for a room reassignment even before the first check.
  const changed: Log = {
    ...who,
    action: "change",
    changedGuest: guest,
    restart: o.status === "Đã check-in" && prev.status !== "Đã check-in",
    until: bounds(prev).until,
    count: prev.guests,
    places: before,
  };
  o.registration = [...history, changed];
}
export function writeRecord(o: Tracked, done: boolean, who: Actor) {
  o.registration = [
    ...records(o),
    {
      ...who,
      action: done ? "mark" : "clear",
      until: bounds(o).until,
      count: o.guests,
      places: stops(o),
    },
  ];
}
export function roomLabel(units: Map<string, Unit>, room: string) {
  return room ? units.get(room)?.code || "Căn cũ" : "Chờ xếp";
}
export function moving(m: Move, units: Map<string, Unit>) {
  return roomLabel(units, m.from) + " → " + roomLabel(units, m.to);
}
export function registration(o: Order, today: string) {
  const history = records(o),
    last = history.at(-1);
  let i = history.length - 1;
  while (i >= 0 && history[i].action === "change") i--;
  const proof = i >= 0 && history[i].action === "mark" ? history[i] : undefined;
  const { from, until } = bounds(o);
  const departed = o.status === "Đã check-out" || !active(o);
  const inside = o.status === "Đã check-in";
  const live = !departed && (until >= today || inside);
  const future = from > today && !inside;
  const plans = transitions(o);
  const due = plans.filter(
    (m) => m.day <= today && (!proof || m.day > proof.day),
  );
  const moves: Move[] = [...due];
  const pending = history.slice(i + 1);
  const recent = pending
    .slice()
    .reverse()
    .flatMap((c) => c.places);
  const past = proof?.places || pending[0]?.places || [];
  // Compare the room occupied at the same time, even if a drag created new stay IDs.
  for (const s of o.stays) {
    if (s.end <= today && s.end !== until) continue;
    const day = s.start > today ? s.start : today < s.end ? today : s.start;
    const previous = past.filter((p) => p.line === s.line);
    const old =
      previous.find((p) => p.start <= day && p.end > day) ??
      previous.filter((p) => p.end <= day).at(-1);
    if (!old?.room || old.room === s.room) continue;
    if (
      (s.start > today && s.start !== from) ||
      due.some((m) => m.day === s.start && m.to === s.room)
    )
      continue;
    const origin =
      recent.find(
        (p) =>
          p.line === s.line &&
          p.start <= day &&
          day < p.end &&
          p.room &&
          p.room !== s.room,
      )?.room || old.room;
    if (!moves.some((x) => x.from === origin && x.to === s.room))
      moves.push({ from: origin, to: s.room, day });
  }
  const extension =
    !!proof &&
    (until > proof.until ||
      o.stays.some((s) => {
        const group = proof.places.filter((p) => p.line === s.line);
        return group.length && group.every((p) => p.end < s.end);
      }));
  const changed =
    !!proof &&
    (pending.some((c) => c.changedGuest || c.restart) ||
      o.stays.some(
        (s) =>
          s.start <= today &&
          today < s.end &&
          !proof.places.some(
            (p) =>
              p.line === s.line &&
              p.start <= today &&
              today < p.end &&
              s.room === p.room,
          ),
      ));
  const done = !!proof && !changed && !moves.length && !extension;
  const triggered = !!(extension || changed || moves.length);
  const needs = inside && !done;
  const next = plans.filter((m) => m.day > today);
  const key = done
    ? "done"
    : extension
      ? "extend"
      : moves.length
        ? "move"
        : changed
          ? "review"
          : future
            ? "future"
            : "waiting";
  const title = done
    ? "Đã ĐKLT"
    : !inside
      ? "Chưa đánh dấu"
      : extension && moves.length
        ? "Gia hạn và chuyển căn · Nhớ cập nhật ĐKLT"
        : extension
          ? "Gia hạn · Nhớ cập nhật ĐKLT"
          : moves.length
            ? "Chuyển căn · Nhớ cập nhật ĐKLT"
            : changed
              ? "Kiểm tra lại ĐKLT"
              : "Nhớ đăng ký lưu trú";
  const actual = from > today ? from : today;
  const current = o.stays.filter((s) => s.start <= actual && actual < s.end);
  const places = current.length
    ? current
    : o.stays.filter((s) => s.end === until);
  return {
    from,
    until,
    proof,
    extension,
    done,
    needs,
    live,
    future,
    inside,
    key,
    title,
    next,
    moves,
    changed,
    places,
    triggered,
    last,
  };
}
export type Status = ReturnType<typeof registration>;
export function detail(r: Status, units: Map<string, Unit>) {
  const a = r.moves.map((m) => moving(m, units));
  if (r.extension && r.proof)
    a.push(
      r.until > r.proof.until
        ? "Ngày trả " + dateLabel(r.proof.until) + " → " + dateLabel(r.until)
        : "Thời gian ở một căn đã dài hơn",
    );
  if (!a.length && r.changed) a.push("Thông tin khách hoặc lịch ở đã thay đổi");
  if (!a.length)
    a.push(
      r.places.map((s) => roomLabel(units, s.room)).join(", ") +
        " · Trả " +
        dateLabel(r.until),
    );
  return a.join(" · ");
}
export function account(r: Status, units: Map<string, Unit>) {
  const ids = [...new Set(r.places.map((p) => p.room))];
  return ids
    .map((id) => {
      const unit = units.get(id);
      return !unit
        ? "Cần xếp căn"
        : unit.kind === "external"
          ? "Phối hợp Host căn " + unit.code
          : "Căn " + unit.code;
    })
    .join(" · ");
}
