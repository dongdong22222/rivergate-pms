import { dueGuest } from "../smart/payment";
import { active, add, kinds, type Order, type Stay } from "../../schedule";
import { vnDay, waiting, approved, vnd, dateLabel } from "../ledger";
import { applies, makeBill, dayIn, charges } from "../rent";
import type { Board, Member } from "../model";
import { registration, detail, account } from "../stay/record";
import { operations } from "../dailyStats";

export type Notice = {
  id: string;
  level: 0 | 1 | 2;
  group: "Lưu trú" | "Vận hành" | "Tài chính" | "Căn hộ";
  title: string;
  text: string;
  day: string;
  tab:
    "Lưu trú" | "Lịch" | "Thu tiền" | "Sổ quỹ" | "Host" | "Duyệt" | "Chi phí";
  order?: string;
  room?: string;
  ref?: string;
};
type Event = { day: string; delta: number };
// For an incoming guest the checkout date of the previous guest is free.
function capacity(b: Board, today: string, push: (a: Notice) => void) {
  const pool = b.rooms.filter(
    (r) => r.active && !r.maintenance && r.kind === "internal",
  );
  const available = new Set(pool.map((r) => r.id));
  const byKind77=new Map(pool.map(r=>[r.id,r.type]));
  const slots = new Map<string, { o: Order; s: Stay }[]>();
  const events = new Map(kinds.map((k) => [k, [] as Event[]]));
  for (const o of b.orders)
    if (active(o))
      for (const s of o.stays) {
        if (s.end <= today) continue;
        if (s.room) {
          if (!slots.has(s.room)) slots.set(s.room, []);
          slots.get(s.room)!.push({ o, s });
          if (!available.has(s.room)) continue;
        }
        events
          .get(byKind77.get(s.room)??s.type)
          ?.push(
            { day: s.start < today ? today : s.start, delta: -1 },
            { day: s.end, delta: 1 },
          );
      }
  for (const [k, ev] of events) {
    let left = pool.filter((r) => r.type === k).length,
      from = "",
      max = 0;
    ev.sort((x, y) => x.day.localeCompare(y.day));
    for (let i = 0; i < ev.length;) {
      const day = ev[i].day;
      while (i < ev.length && ev[i].day === day) left += ev[i++].delta;
      if (left < 0) {
        from = from || day;
        max = Math.max(max, -left);
      } else if (from) {
        const last = add(day, -1);
        push({
          id: "short:" + k + ":" + last + ":" + max,
          group: "Vận hành",
          level: 0,
          title: "Thiếu căn · " + k,
          text:
            dateLabel(from) +
            (last === from ? "" : " – " + dateLabel(last)) +
            " · Thiếu tối đa " +
            max +
            " căn",
          tab: "Lịch",
          day: from,
        });
        max = 0;
        from = "";
      }
    }
  }
  const codes = new Map(b.rooms.map((r) => [r.id, r.code]));
  for (const [room, list] of slots) {
    list.sort(
      (a, b) =>
        a.s.start.localeCompare(b.s.start) || a.s.id.localeCompare(b.s.id),
    );
    let prev = list[0];
    for (const now of list.slice(1)) {
      if (prev.s.end > now.s.start)
        push({
          id: "overlap:" + prev.s.id + ":" + now.s.id,
          group: "Vận hành",
          level: 0,
          title: "Trùng lịch · " + codes.get(room),
          text: prev.o.id + " và " + now.o.id + " · " + dateLabel(now.s.start),
          tab: "Lịch",
          room,
          day: now.s.start < today ? today : now.s.start,
        });
      if (prev.s.end < now.s.end) prev = now;
    }
  }
}
export function clock(now: Date) {
  return new Date(now.valueOf() + 7 * 3600000).toISOString().slice(11, 16);
}
export function notices(b: Board, me: Member, today: string, time: string) {
  const rows: Notice[] = [];
  if (!me.enabled) return rows;
  const push = (a: Notice) => {
    rows.push(a);
  };
  const can = (k: string) => me.role === "admin" || me.permissions.includes(k);
  const ops = ["assign", "booking", "status"].some(can);
  const money = can("collect") || can("approve");
  const pending = new Map<string, number>();
  for (const r of b.receipts)
    if (waiting(r))
      pending.set(r.order, (pending.get(r.order) || 0) + r.amount);
  if (ops) capacity(b, today, push);
  const units = new Map(b.rooms.map((r) => [r.id, r]));
  const soon = add(today, 2),
    yesterday = add(today, -1);
  for (const o of b.orders) {
    if (!active(o) || !o.stays.length) continue;
    const start = o.stays.reduce(
      (a, s) => (s.start < a ? s.start : a),
      o.stays[0].start,
    );
    const end = o.stays.reduce(
      (a, s) => (s.end > a ? s.end : a),
      o.stays[0].end,
    );
    const out = o.status === "Đã check-out",
      inside = o.status === "Đã check-in";
    const details = o.id + " · " + o.name;
    if (can("status")) {
      const r = registration(o, today);
      if (r.needs) {
        const id = [
          "register",
          o.id,
          r.key,
          r.last?.rev || 0,
          r.until,
          ...r.moves.map((m) => m.day + "-" + m.to),
        ].join(":");
        push({
          id,
          level: 2,
          group: "Lưu trú",
          title: r.title,
          text:
            details +
            " · " +
            detail(r, units) +
            (r.triggered && !r.moves.length ? " · " + account(r, units) : ""),
          day: today,
          tab: "Lưu trú",
          order: o.id,
        });
      }
    }
    const task = (
      key: string,
      title: string,
      day: string,
      level: Notice["level"],
      extra = "",
    ) =>
      push({
        id: key + ":" + o.id + ":" + day,
        group: "Vận hành",
        level,
        title,
        text: details + " · " + dateLabel(day) + extra,
        day,
        order: o.id,
        tab: "Lịch",
      });
    if (ops && !out && o.noburi?.auto && start>soon && o.stays.some(s=>!s.room && s.end>today)) {
      task("ota-wait", o.source + " · Đơn tự động chờ xếp",start,1);
    }
    if (ops && !out) {
      const missing = o.stays
        .filter((s) => !s.room && s.start <= soon && s.end > today)
        .sort((x, y) => x.start.localeCompare(y.start));
      if (missing.length) {
        const d = missing[0].start;
        task(
          "wait" + (d <= today ? "!" : ""),
          "Chưa xếp căn" + (d === today ? " hôm nay" : ""),
          d,
          d <= today ? 0 : 1,
          " · " + missing.length + " chặng",
        );
      }
      if (
        (!can("status") || !inside) &&
        o.stays.some(
          (s) =>
            s.start === today &&
            o.stays.some(
              (t) => t.line === s.line && t.end === today && t.room !== s.room,
            ),
        )
      )
        task("move", "Chuyển căn hôm nay", today, 1);
      if (
        !o.printed &&
        o.stays.some(
          (s) =>
            s.start === today &&
            !o.stays.some((t) => t.line === s.line && t.end === today),
        )
      )
        task("print", "Chưa in booking", today, 2);
      if (
        !inside &&
        end >= today &&
        o.arrival &&
        (start < today || (start === today && o.arrival.slice(0, 5) < time))
      )
        task("late", "Quá giờ khách đến", start, 1, " · " + o.arrival);
      if ((end === today && time >= "12:00") || (inside && end < today))
        task("out", "Quá giờ trả phòng", end, 1, " · 12:00");
    }
    const amount = dueGuest(o) - (pending.get(o.id) || 0);
    if (money && amount > 0 && (out || end === today)) {
      const canCollect = can("collect");
      push({
        id: (out ? "debt:" : "leaves:") + o.id,
        group: "Tài chính",
        level: out ? 0 : 1,
        title: out
          ? "Đã trả phòng, còn thiếu tiền"
          : "Hôm nay trả phòng, còn thu",
        text: details + " · " + vnd(amount),
        day: end,
        order: o.id,
        tab: canCollect ? "Thu tiền" : "Lịch",
      });
    }
    if (can("settle")) {
      const due = o.stays.reduce((n, s) => n + Math.max(0, s.cost - s.sent), 0);
      if (due > 0)
        push({
          id: "host:" + o.id,
          group: "Tài chính",
          level: 1,
          title: "Còn nợ Host",
          text: details + " · " + vnd(due),
          day: start,
          tab: "Host",
          order: o.id,
        });
    }
  }
  if (can("approve")) {
    for (const [label, items] of [
      ["thu", b.receipts],
      ["chi", b.payments],
    ] as const)
      for (const r of items)
        if (waiting(r)) {
          const day = vnDay(r.stamp);
          push({
            id: "review:" + label + ":" + r.id,
            level: 1,
            group: "Tài chính",
            title: "Phiếu " + label + " chờ duyệt",
            text:
              (r.order ? r.order + " · " : "") +
              dateLabel(day) +
              " · " +
              vnd(r.amount),
            tab: "Duyệt",
            ref: r.id,
            day,
          });
        }
    const events = new Map<string, Board["closings"][number]>();
    for (const e of b.closings)
      if ((events.get(e.day)?.rev ?? -1) < e.rev) events.set(e.day, e);
    for (const [day, e] of events)
      if (e.kind === "close" && e.lines.some((l) => l.actual !== l.expected))
        push({
          id: "diff:" + e.id,
          level: 0,
          group: "Tài chính",
          title: "Chênh lệch quỹ đã ghi nhận",
          text: dateLabel(day) + " · Kiểm tra số thực tế từng kênh",
          tab: "Sổ quỹ",
          day,
        });
    if (
      events.get(yesterday)?.kind !== "close" &&
      ([...b.receipts, ...b.payments].some(
        (r) => (waiting(r) || approved(r)) && vnDay(r.stamp) === yesterday,
      ) ||
        events.has(yesterday))
    )
      push({
        id: "ledger:" + yesterday,
        level: 1,
        group: "Tài chính",
        title: "Hôm qua chưa chốt quỹ",
        text: dateLabel(yesterday) + " · Mở bảng đối chiếu",
        tab: "Sổ quỹ",
        day: yesterday,
      });
  }
  if (me.role === "admin" || (me.role === "accountant" && can("expenses"))) {
    const horizon = add(today, 3),
      current = today.slice(0, 7);
    const periods = new Set([
      ...Object.keys(b.books),
      current,
      horizon.slice(0, 7),
    ]);
    for (const m of periods)
      for (const room of b.rooms) {
        if (room.kind !== "internal") continue;
        const saved = b.books[m]?.[room.id];
        if (!saved && (m < current || !applies(room, m))) continue;
        const bill = saved || makeBill(room),
          date = dayIn(m, bill.due),
          base = room.id + ":" + m;
        const item = {
          group: "Căn hộ",
          tab: "Chi phí",
          room: room.id,
        } as const;
        if (
          date &&
          date <= horizon &&
          Number(bill.amounts[0]) > 0 &&
          !bill.paid[0]
        ) {
          const late = date < today,
            todayDue = date === today;
          push({
            ...item,
            id:
              "rent:" +
              base +
              ":" +
              (late ? "late" : todayDue ? "due" : "soon"),
            level: late && saved ? 0 : late || todayDue ? 1 : 2,
            day: date,
            title:
              room.code +
              " · " +
              (late
                ? saved
                  ? "Quá hạn tiền thuê"
                  : "Cần kiểm tra kỳ thuê"
                : todayDue
                  ? "Đến hạn tiền thuê"
                  : "Sắp đến hạn tiền thuê"),
            text:
              dateLabel(date) +
              " · " +
              vnd(+bill.amounts[0]) +
              (saved ? "" : " · Theo hợp đồng"),
          });
        }
        if (m > current) continue;
        const unpaid = [1, 2]
          .filter((i) => +bill.amounts[i] > 0 && !bill.paid[i])
          .map((i) => charges[i]);
        if (unpaid.length)
          push({
            ...item,
            id: "fees:" + base,
            day: m + "-01",
            level: 2,
            title: room.code + " · Phí chưa trả",
            text: m + " · " + unpaid.join(", "),
          });
        const missing = [3, 4]
          .filter((i) => bill.amounts[i] === "" || bill.amounts[i] == null)
          .map((i) => charges[i]);
        if (m === current && missing.length)
          push({
            ...item,
            id: "bills:" + base,
            day: m + "-01",
            level: 2,
            title: room.code + " · Chưa nhập chi phí",
            text: m + " · " + missing.join(", "),
          });
      }
  }
  return rows.sort(
    (a, b) =>
      a.level - b.level ||
      Number(a.group === "Căn hộ") - Number(b.group === "Căn hộ") ||
      a.day.localeCompare(b.day) ||
      a.id.localeCompare(b.id),
  );
}
export function morning(b: Board, day: string, items: Notice[]) {
  const pend = new Map<string, number>();
  for (const r of b.receipts)
    if (waiting(r)) pend.set(r.order, (pend.get(r.order) || 0) + r.amount);
  const s = operations(b, day, pend, true);
  const summary = new Map<string, number>();
  for (const x of items) {
    const label =
      x.group === "Căn hộ"
        ? x.title.split(" · ").at(-1)!
        : x.id.startsWith("overlap:")
          ? "Trùng lịch"
          : x.title;
    summary.set(label, (summary.get(label) || 0) + 1);
  }
  const count = (job: "in" | "out") =>
    s.jobs[job].reduce((n, x) => n + x.stays.length, 0);
  return [
    "REM · RiverGate Residence · " + dateLabel(day),
    "Khách đến: " +
      s.jobs.in.length +
      " đơn (" +
      count("in") +
      " lượt nhận căn)",
    "Khách đi: " +
      s.jobs.out.length +
      " đơn (" +
      count("out") +
      " lượt trả căn)",
    "Chuyển căn: " + s.jobs.move.length + " đơn",
    "Còn bán được: " + s.sellable + " căn · Thiếu: " + s.shortage,
    ...s.mix.map((x) => x.kind + ": " + x.left + " căn sau khi trừ chờ xếp"),
    "Cần thu cho các đơn liên quan hôm nay: " + vnd(s.balance - s.awaiting),
    "Phiếu thu chờ duyệt của các đơn này: " + vnd(s.awaiting),
    "Việc cần xử lý: " +
      items.length +
      " · Khẩn cấp: " +
      items.filter((x) => x.level === 0).length,
    ...Array.from(summary, ([t, n]) => "- " + t + ": " + n),
  ].join("\n");
}
