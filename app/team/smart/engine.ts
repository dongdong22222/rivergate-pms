import {
  active,
  add,
  kinds,
  nights,
  type Unit,
  type Stay,
  type Order,
} from "../../schedule";
export type Query = {
  method: "find" | "merge";
  type: string;
  start: string;
  end: string;
  waiting: string;
};
type Interval = { start: string; end: string };
type Piece = { o: Order; s: Stay };
export type Switch = { id: string; from: string; to: string };
export type Proposal = {
  target: string;
  changes: Switch[];
  before: number;
  after: number;
};
export type Result = {
  plans: Proposal[];
  message: string;
  waiting: number;
  skipped: string[];
  limited: boolean;
};
export const maxDays = 62;
const byId = (a: string, b: string) => (a === b ? 0 : a < b ? -1 : 1);
const overlap = (a: Interval, b: Interval) =>
  a.start < b.end && b.start < a.end;
const usable = (r: Unit) => r.kind === "internal" && r.active && !r.maintenance;
// Keep linked stays and any special instructions out of automatic moves.
export function flexible(o: Order, today: string) {
  return (
    ["Đã xác nhận", "Chưa xác nhận"].includes(o.status) &&
    !o.locked &&
    !o.printed &&
    !(o.note || "").trim() &&
    o.stays.length === 1 &&
    o.stays[0].start >= today &&
    !o.stays[0].cost &&
    !o.stays[0].sent
  );
}
const makeMove = ({ s }: Piece, to: string): Switch => ({
  id: s.id,
  from: s.room,
  to,
});
const night = (d: string) => Date.parse(d) / 86400000;
type Lane = { room: Unit; parts: Piece[] };
function lanes(orders: Order[], rooms: Unit[], type: string) {
  const table = new Map<string, Lane>(),
    queue: Piece[] = [];
  for (const room of rooms
    .filter((r) => usable(r) && r.type === type)
    .sort((a, b) => byId(a.code, b.code)))
    table.set(room.id, { room, parts: [] });
  for (const o of orders)
    if (active(o))
      for (const s of o.stays) {
        if (!s.room && s.type === type) queue.push({ o, s });
        else table.get(s.room)?.parts.push({ o, s });
      }
  const sort = (a: Piece, b: Piece) =>
    byId(a.s.start, b.s.start) || byId(a.s.id, b.s.id);
  for (const l of table.values()) l.parts.sort(sort);
  return { pool: [...table.values()], queue: queue.sort(sort) };
}
function gaps(parts: Piece[], q: Query) {
  const segments = parts
    .filter((p) => overlap(p.s, q))
    .map(({ s }) => [night(s.start), night(s.end)])
    .sort((a, b) => a[0] - b[0]);
  let cursor = night(q.start),
    best = 0,
    score = 0,
    count = 0;
  const end = night(q.end);
  for (const [a, b] of [...segments, [end, end]]) {
    const n = a - cursor;
    if (n > 0) {
      best = Math.max(best, n);
      score += n * n;
      count++;
    }
    cursor = Math.max(cursor, b);
  }
  return { best, score, count };
}
const blank = (message = ""): Result => ({
  plans: [],
  message,
  waiting: 0,
  skipped: [],
  limited: false,
});
function merge(orders: Order[], rooms: Unit[], today: string, q: Query) {
  const answer = blank(),
    proposal: Proposal = { target: "", changes: [], before: 0, after: 0 };
  const groups = (q.type ? [q.type] : kinds).map((t) => {
    const { pool, queue } = lanes(orders, rooms, t);
    const waiting = queue.filter((p) => overlap(p.s, q)).length;
    if (waiting) {
      answer.skipped.push(t);
      answer.waiting += waiting;
      return [];
    }
    return pool.map((l) => ({
      ...l,
      parts: l.parts.filter((p) => overlap(p.s, q)),
    }));
  });
  // Greedy packing in the selected window. A move must improve consecutive free
  // nights without adding gaps, reducing the longest run or touching a past night.
  const used = new Set<string>();
  for (let step = 0; step < 6; step++) {
    let winner: { p: Piece; a: Lane; b: Lane; improve: number } | undefined;
    for (const group of groups) {
      const metrics = group.map((l) => gaps(l.parts, q));
      for (const [i, a] of group.entries())
        for (const p of a.parts) {
          if (
            used.has(p.s.id) ||
            !flexible(p.o, today) ||
            p.s.start < q.start ||
            p.s.end > q.end
          )
            continue;
          const x = gaps(
            a.parts.filter((l) => l !== p),
            q,
          );
          for (const [j, b] of group.entries()) {
            if (a === b || b.parts.some((z) => overlap(p.s, z.s))) continue;
            const y = gaps([...b.parts, p], q);
            if (
              x.count + y.count > metrics[i].count + metrics[j].count ||
              x.best <= Math.max(metrics[i].best, metrics[j].best)
            )
              continue;
            const improve =
              x.score + y.score - metrics[i].score - metrics[j].score;
            if (improve > 0 && (!winner || improve > winner.improve))
              winner = { p, a, b, improve };
          }
        }
    }
    if (!winner) break;
    const { p, a, b } = winner;
    used.add(p.s.id);
    a.parts = a.parts.filter((x) => x !== p);
    b.parts.push(p);
    proposal.changes.push(makeMove(p, b.room.id));
  }
  if (proposal.changes.length) {
    // Report the strongest improvement in the final layout, not an intermediate step.
    const before = (q.type ? [q.type] : kinds).flatMap(
      (t) => lanes(orders, rooms, t).pool,
    );
    for (const l of groups.flat()) {
      const prior = gaps(
        before.find((x) => x.room.id === l.room.id)!.parts,
        q,
      ).best;
      const after = gaps(l.parts, q).best;
      if (after - prior > proposal.after - proposal.before) {
        proposal.before = prior;
        proposal.after = after;
        proposal.target = l.room.id;
      }
    }
    if (proposal.target) answer.plans.push(proposal);
  }
  if (!answer.plans.length)
    answer.message =
      "Chưa tìm thấy cách gom thêm đêm trống an toàn trong kỳ này.";
  return answer;
}
function find(orders: Order[], rooms: Unit[], today: string, q: Query) {
  const answer = blank();
  const { pool, queue } = lanes(orders, rooms, q.type);
  if (!pool.length)
    return blank("Không có căn nội bộ đang kinh doanh thuộc loại này.");
  const selected = queue.find((p) => p.s.id === q.waiting);
  if (
    q.waiting &&
    (!selected ||
      !flexible(selected.o, today) ||
      selected.s.start !== q.start ||
      selected.s.end !== q.end)
  )
    return blank("Đơn chờ không phù hợp. Hãy chọn lại.");
  const other = queue.filter((p) => p !== selected);
  answer.waiting = other.filter((p) => overlap(p.s, q)).length;
  // Respect all open demand, including bookings that have not yet been placed.
  let left = 0,
    blocking = "";
  for (let d = q.start; d < q.end; d = add(d, 1)) {
    const on = ({ s }: Piece) => s.start <= d && s.end > d;
    const empty = pool.filter((l) => !l.parts.some(on)).length;
    left = empty - other.filter(on).length;
    if (left < 1) {
      blocking = d;
      break;
    }
  }
  if (blocking) {
    answer.message =
      "Hết tồn đêm " +
      blocking.split("-").reverse().join("/") +
      " sau khi tính đơn chờ. Đảo căn không tạo thêm phòng cho đêm này.";
    return answer;
  }
  const candidates = pool
    .map((l) => ({ lane: l, blocks: l.parts.filter((p) => overlap(p.s, q)) }))
    .filter(
      (c) =>
        c.blocks.length <= 4 && c.blocks.every((p) => flexible(p.o, today)),
    )
    .sort(
      (a, b) =>
        a.blocks.length - b.blocks.length ||
        byId(b.lane.room.code, a.lane.room.code),
    );
  let nodes = 0;
  const fits = (changes: Switch[], target: string) => {
    if (!other.length) return true;
    const affected = [
      q as Interval,
      ...changes.map(
        (c) =>
          pool
            .find((l) => l.room.id === c.from)!
            .parts.find((p) => p.s.id === c.id)!.s,
      ),
    ];
    // Verify a concrete continuous assignment for connected waiting stays without saving it.
    let pending = other.slice(),
      batch: Piece[] = [];
    while (pending.length) {
      const list = pending.filter((p) => affected.some((s) => overlap(s, p.s)));
      if (!list.length) break;
      batch = batch.concat(list);
      if (batch.length > 80) {
        answer.limited = true;
        return false;
      }
      pending = pending.filter((p) => !list.includes(p));
      affected.push(...list.map((p) => p.s));
    }
    const board = new Map(pool.map((l) => [l.room.id, [] as Interval[]]));
    board.get(target)!.push(q);
    for (const l of pool)
      for (const p of l.parts)
        board
          .get(changes.find((c) => c.id === p.s.id)?.to || l.room.id)!
          .push(p.s);
    const slots = [...board.values()];
    batch.sort(
      (a, b) => nights(b.s.start, b.s.end) - nights(a.s.start, a.s.end),
    );
    function verify(i: number): boolean {
      if (i === batch.length) return true;
      if (++nodes > 16000) {
        answer.limited = true;
        return false;
      }
      const s = batch[i].s;
      for (const row of slots)
        if (!row.some((t) => overlap(t, s))) {
          row.push(s);
          if (verify(i + 1)) return true;
          row.pop();
          if (nodes > 16000) return false;
        }
      return false;
    }
    return verify(0);
  };
  // Iterative deepening prefers the fewest relocations. A move can displace
  // another flexible booking, whose entire stay must then fit elsewhere.
  for (let budget = 0; budget <= 4 && nodes < 16000; budget++) {
    for (const { lane, blocks } of candidates) {
      const target = lane.room.id;
      if (
        blocks.length > budget ||
        answer.plans.some((p) => p.target === target)
      )
        continue;
      const visit = (
        todo: Piece[],
        placed: { p: Piece; to: string }[],
      ): Switch[] | null => {
        if (++nodes > 16000) {
          answer.limited = true;
          return null;
        }
        if (!todo.length) {
          const changes = placed.map((m) => makeMove(m.p, m.to));
          return fits(changes, target) ? changes : null;
        }
        const [p, ...rest] = todo;
        const out = pool
          .filter(
            (l) =>
              l.room.id !== p.s.room &&
              !(l === lane && overlap(q, p.s)) &&
              !placed.some((m) => m.to === l.room.id && overlap(m.p.s, p.s)),
          )
          .map((l) => ({
            l,
            extra: l.parts.filter(
              (t) =>
                overlap(t.s, p.s) &&
                !rest.includes(t) &&
                !placed.some((m) => m.p === t),
            ),
          }))
          .filter(
            ({ extra }) =>
              placed.length + todo.length + extra.length <= budget &&
              extra.every((t) => flexible(t.o, today)),
          )
          .sort((a, b) => a.extra.length - b.extra.length);
        for (const { l, extra } of out) {
          const solution = visit(
            [...rest, ...extra],
            [...placed, { p, to: l.room.id }],
          );
          if (solution) return solution;
          if (nodes > 16000) break;
        }
        return null;
      };
      const changes = visit(blocks, []);
      if (changes) {
        if (selected) changes.push(makeMove(selected, target));
        answer.plans.push({
          target,
          changes,
          before: gaps(lane.parts, q).best,
          after: nights(q.start, q.end),
        });
        if (answer.plans.length >= 5) return answer;
      }
    }
    if (answer.plans.length) break;
  }
  if (!answer.plans.length)
    answer.message =
      "Chưa có phương án an toàn với tối đa 4 lượt chuyển. Thử ngày khác hoặc xem lại những đơn cần giữ nguyên.";
  return answer;
}
export function solve(
  orders: Order[],
  rooms: Unit[],
  today: string,
  q: Query,
): Result {
  const valid = (s: string) =>
    typeof s === "string" &&
    /^20\d\d-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    add(s, 0) === s;
  if (
    !q ||
    !valid(q.start) ||
    !valid(q.end) ||
    q.start < today ||
    q.end <= q.start ||
    nights(q.start, q.end) > maxDays
  )
    return blank(
      "Chọn ngày nhận từ hôm nay, ngày trả sau ngày nhận, tối đa " +
        maxDays +
        " đêm.",
    );
  if (
    typeof q.waiting !== "string" ||
    (!kinds.includes(q.type) && !(q.method === "merge" && q.type === ""))
  )
    return blank("Chọn loại căn phù hợp.");
  if (q.method === "find") return find(orders, rooms, today, q);
  if (q.method === "merge" && !q.waiting) return merge(orders, rooms, today, q);
  return blank("Chọn lại cách xếp.");
}
export function relocated(orders: Order[], changes: Switch[]) {
  const next = new Map(changes.map((c) => [c.id, c.to]));
  return orders.map((o) =>
    o.stays.some((s) => next.has(s.id))
      ? {
          ...o,
          stays: o.stays.map((s) =>
            next.has(s.id) ? { ...s, room: next.get(s.id)! } : s,
          ),
        }
      : o,
  );
}
