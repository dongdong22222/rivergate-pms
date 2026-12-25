import { readNoburi } from "../team/noburi";
import { inspect, makeOrders, type Item } from "../../team/noburi/normalize";
import { protectPayment } from "../../team/smart/payment";
import { vnDay } from "../../team/ledger";
import type { Order } from "../../schedule";
import type { SupabaseClient } from "@supabase/supabase-js";

class SyncFault extends Error {}
function faultCode(e: unknown) {
  if (e instanceof SyncFault) return e.message;
  const message = e instanceof Error ? e.message : "";
  if (/^Noburi trả mã (401|403)/.test(message)) return "auth";
  if (/^Noburi trả mã 429/.test(message)) return "rate";
  if (/^(Chưa cấu hình|Chỉ dùng JWT)/.test(message)) return "config";
  if (/^(Phân trang|Máy chủ không|Cần tệp)/.test(message)) return "format";
  return "source";
}
const goodTime = (t?: string) =>
  !!t &&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(t) &&
  Number.isFinite(Date.parse(t));
export async function scan(
  read = readNoburi,
  pause = () => new Promise<void>((ok) => setTimeout(ok, 500)),
) {
  // The list is paginated by stay date. Reading page 1 alone can miss a new reservation.
  const started = Date.now();
  const first = await read(1, true);
  if (first.pages > 120 || first.pages < 1 || first.page !== 1)
    throw new SyncFault("limit");
  const items: Item[] = [];
  const seen = new Set<string>();
  let deluxe = 0,
    invalid = 0,
    size = 0;
  for (let p = 1; p <= first.pages; p++) {
    if (Date.now() - started > 110000) throw new SyncFault("timeout");
    if (p > 1) await pause();
    const b = p === 1 ? first : await read(p, true);
    if (b.page !== p || b.pages !== first.pages || b.total !== first.total)
      throw new SyncFault("moved");
    for (const id of b.sourceIds || []) {
      if (seen.has(id)) throw new SyncFault("moved");
      seen.add(id);
    }
    size += b.size;
    items.push(...b.items);
    deluxe += b.deluxe;
    invalid += b.invalid;
  }
  if (size !== first.total) throw new SyncFault("moved");
  if (items.length > 2000) throw new SyncFault("limit");
  if (
    !items.some((x) => goodTime(x.createdAt) && x.code && x.otaCollect !== null)
  )
    throw new SyncFault("branch");
  return { items, pages: first.pages, deluxe, invalid };
}
type Scan = Awaited<ReturnType<typeof scan>>;
export function plan(
  batch: Scan,
  orders: Order[],
  since: string | null,
  now: Date,
  reserved=0,
) {
  const today = vnDay(now.toISOString()),
    live = since !== null,
    start = Date.parse(since || "");
  if (live && !goodTime(since || undefined)) throw new SyncFault("config");
  const rows = inspect(batch.items, orders, today);
  const checks: { channel: string; code: string; reason: string }[] = [];
  let previous = 0,
    ready = 0,
    review = 0,
    changed = 0,
    unknown = 0,
    ignored = 0;
  const choices: {
    key: string;
    guests: number;
    gross: number;
    reviewed: false;
  }[] = [];
  const source = new Map<string, Item>();
  const issue = (r: Item, reason: string) => {
    if (checks.length < 40)
      checks.push({ channel: r.channel, code: r.code || "ID " + r.id, reason });
  };
  for (const x of rows) {
    const { r, flag } = x;
    if (flag === "known") {
      ignored++;
      continue;
    }
    if (flag === "changed") {
      changed++;
      issue(r, x.reason);
      continue;
    }
    if (r.status !== "ACTIVE" || (r.checkOut && r.checkOut < today)) {
      ignored++;
      continue;
    }
    if (!goodTime(r.createdAt) || Date.parse(r.createdAt!) > now.valueOf()) {
      unknown++;
      issue(r, "Kiểm tra thời điểm tạo đơn");
      continue;
    }
    if (live && Date.parse(r.createdAt!) <= start) {
      previous++;
      continue;
    }
    if (flag !== "new") {
      review++;
      issue(r, x.reason);
      continue;
    }
    ready++;
    if (!live || choices.length >= 100) continue;
    choices.push({
      key: r.bookingKey,
      guests: 0,
      gross: r.totalPrice,
      reviewed: false,
    });
    source.set(r.bookingKey, r);
  }
  const added = choices.length
    ? makeOrders(batch.items, choices, orders, today,reserved)
    : [];
  for (const o of added) {
    const link = o.noburi;
    if (!link || protectPayment(o, undefined, true, 0))
      throw new SyncFault("format");
    link.auto = true;
    link.createdAt = source.get(link.key)!.createdAt;
  }
  const stats = {
    pages: batch.pages,
    matched: rows.length,
    deluxe: batch.deluxe,
    invalid: batch.invalid,
    added: added.length,
    ready,
    review,
    changed,
    unknown,
    previous,
    ignored,
    checks,
    deferred: live ? ready - added.length : 0,
  };
  return { added, stats };
}

type Lease = { mode: "test" | "on"; lease: string; since: string | null };
export async function runScan(
  db: SupabaseClient,
  job: Lease,
  read = readNoburi,
) {
  const finish = async (
    fault: string | null,
    expected: number | null = null,
    additions: Order[] = [],
    report: unknown = {},
  ) => {
    const res = await db.rpc("rem_ota_finish", {
      l: job.lease,
      fault,
      expected,
      additions,
      report,
    });
    if (res.error) throw new SyncFault("database");
    return res.data === true;
  };
  try {
    if (
      (job.mode === "on" && !job.since) ||
      (job.mode === "test" && job.since !== null)
    )
      throw new SyncFault("config");
    const batch = await scan(read);
    let expected: number | null = null;
    let orders: Order[] = [];
    if (job.mode === "on") {
      const { data, error } = await db.rpc("rem_ota_board", { l: job.lease });
      if (error || !data?.rev || !Array.isArray(data.orders))
        throw new SyncFault("database");
      expected = data.rev;
      orders = data.orders;
    }
    const { added, stats } = plan(batch, orders, job.since, new Date());
    return await finish(null, expected, added, stats);
  } catch (error) {
    try {
      await finish(faultCode(error));
    } catch {
      /* lease expires; never leak upstream details */
    }
    return false;
  }
}
