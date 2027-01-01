import { owners75a } from "../../team/noburi/owner75a";
import { rentalId, type RentalDraft } from "../../team/hostRental";
import { validChannels } from "../../team/salesChannels";
import { dispatch73, type Assignment } from "../../team/noburi/dispatch73";
import {
  decisions,
  applySelection,
  isSnapshot,
} from "../../team/noburi/fullSync";
import { plan } from "../ota-sync/worker";
import {
  isBranch,
  orderBranch,
  roomBranch,
  crossOrder,
  scopedBoard,
  refinedSetup,
  normCode,
} from "../../team/branches";
import { extract, makeOrders } from "../../team/noburi/normalize";
import { solve, relocated } from "../../team/smart/engine";
import {
  type Managed,
  protectPayment,
  ota,
  received,
  trail,
  mode,
  sourceKey,
} from "../../team/smart/payment";
import {
  validDay,
  validDate,
  amountOK,
  problem,
  keyOf,
  billing,
  applies,
  makeBill,
  type Bill,
} from "../../team/rent";
import type { Room, HostAllocation } from "../../team/model";
import {
  vnDay,
  closeFor,
  journal,
  categories,
  methods,
  type Income,
  type Payment,
  type Closing,
} from "../../team/ledger";
import {
  registration,
  updateRecord,
  writeRecord,
} from "../../team/stay/record";
import {
  blocked,
  summary,
  original,
  type TrashOrder,
} from "../../team/trashModel";
import { unpack } from "../../team/alerts/unpack";
import { createClient } from "@supabase/supabase-js";
import { isDeepStrictEqual as equal } from "node:util";
import { labels, type Member, type Board } from "../../team/model";
import { validate, active, kinds, type Order } from "../../schedule";
import type { Receipt } from "../../Cash";
import {
  bankError,
  sameBank,
  validateAmount,
  type Transfer,
} from "../../team/qr/transfer";
type Row = { kind: string; k: string; body: unknown };
class Denied extends Error {}
function guard(
  v: unknown,
  msg = "Không có quyền hoặc dữ liệu không hợp lệ.",
): asserts v {
  if (!v) throw new Denied(msg);
}
const money = (n: number) => Number.isSafeInteger(n) && n >= 0;
const pending = (rows: Receipt[], id: string) =>
  rows.reduce(
    (n, r) => n + (r.order === id && r.status === "Chờ duyệt" ? r.amount : 0),
    0,
  );
function flatten(b: Board) {
  const rows: Row[] = [];
  for (const kind of [
    "rooms",
    "qrAccounts",
    "hosts",
    "hostPays",
    "orders",
    "receipts",
    "payments",
    "closings",
  ] as const)
    for (const obj of b[kind] || []) rows.push({ kind, k: obj.id, body: obj });
  if (b.salesChannels)
    rows.push({ kind: "salesChannels", k: "main", body: b.salesChannels });
  for (const a of b.accounts || [])
    rows.push({ kind: "accounts", k: a, body: a });
  for (const [k, body] of Object.entries(b.books || {}))
    rows.push({ kind: "books", k, body });
  return rows;
}
function valid(b: Board) {
  guard(b.rooms.length);
  const ids = b.orders.flatMap((o) => o.stays.map((s) => s.id));
  guard(new Set(ids).size === ids.length, "Trùng mã chặng.");

  const msg = validate(b.orders, b.rooms);
  guard(!msg, msg);
  for (const o of b.orders) {
    guard(
      o.stays.length && o.paid + pending(b.receipts, o.id) <= o.gross,
      "Kiểm tra tiền đã thu và phiếu chờ.",
    );
    for (const s of o.stays)
      guard(
        kinds.includes(s.type) &&
          /^\d{4}-\d\d-\d\d$/.test(s.start) &&
          /^\d{4}-\d\d-\d\d$/.test(s.end),
      );
  }
}
export async function POST(req: Request) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
      secret = process.env.SUPABASE_SECRET_KEY;
    guard(url && secret, "Thiếu SUPABASE_SECRET_KEY hoặc URL trên máy chủ.");
    const auth = req.headers.get("authorization");
    guard(auth?.startsWith("Bearer "));
    const db = createClient(url, secret, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const {
      data: { user },
    } = await db.auth.getUser(auth!.slice(7));
    guard(user, "Phiên hết hạn. Đăng nhập lại.");
    const p = await req.json();
    const { data: latest, error: le } = await db
      .from("rvg_team_log")
      .select("rev")
      .order("rev", { ascending: false })
      .limit(1)
      .maybeSingle();
    guard(!le, "Kiểm tra SQL V1.5 và khóa máy chủ.");
    const rev = latest?.rev || 0;
    const { data: profile } = await db
      .from("rvg_members")
      .select("*")
      .eq("user_id", user.id)
      .single();
    const me = profile as Member;
    guard(me?.enabled, "Tài khoản PMS đã khóa hoặc chưa được cấp quyền.");
    const admin = me.role === "admin",
      can = (k: string) =>
        admin ||
        (me.permissions.includes(k) &&
          (k !== "expenses" || me.role === "accountant"));
    if (p.op === "ping") return Response.json({ rev, me, today: vnDay() });
    const stale = "Dữ liệu vừa thay đổi. Tải lại bản chung trước khi lưu.";
    if (p.op === "noburiAuto" || p.op === "noburiPage")
      throw new Denied(
        "Đã chuyển sang kết nối Chrome. Không sử dụng lịch máy chủ hoặc JWT Noburi.",
      );
    guard(p.op === "read" || p.rev === rev, stale);
    const { data: state, error } = await db.rpc("rvg_team_read");
    guard(!error && state, "Chưa đọc được dữ liệu nhóm.");
    guard(state.rev === rev, stale);
    const b = unpack(state.rows);
    const stamp = new Date().toISOString(),
      today = vnDay(stamp);
    if(p.op==="owner75a"){
      guard(admin && process.env.VERCEL_ENV==="production" && p.confirm===true && Array.isArray(p.matches)&&p.matches.length>0&&p.matches.length<=100);
      const validOwners=owners75a(b,p.rem,p.ref,today);
      const chosen=new Set<string>();
      for(const x of p.matches){
       guard(x&&isBranch(x.branch)&&!chosen.has(x.id)&&validOwners.some(r=>r.id===x.id&&r.branch===x.branch),"Chủ đơn chưa xác minh hoặc dữ liệu đã thay đổi.");
       chosen.add(x.id);
       const o=b.orders.find(o=>o.id===x.id);
       guard(o&&!o.branch&&o.noburi);o.branch=x.branch;
      }
      valid(b);
      const out=await db.rpc("rvg_team_commit",{expected:rev,who:user.id,operation:"owner75a",changes:b.orders.filter(o=>chosen.has(o.id)).map(body=>({kind:"orders",k:body.id,body}))});
      guard(!out.error,stale);
      return Response.json({rev:out.data,count:chosen.size});
    }
    if (p.op === "testTrash" || p.op === "testRestore") {
      guard(
        admin && rev && isBranch(p.branch) && p.confirm === true,
        "Chỉ Admin được dọn đơn test.",
      );
      guard(
        Array.isArray(p.ids) &&
          p.ids.length > 0 &&
          p.ids.length <= 100 &&
          p.ids.every(
            (id: unknown) => typeof id === "string" && /^RG\d+$/.test(id),
          ) &&
          new Set(p.ids).size === p.ids.length,
        "Chọn 1–100 đơn, không trùng.",
      );
      const all = unpack(state.rows, true);
      const archive = p.op === "testTrash";
      const picked: TrashOrder[] = p.ids.map((id: string) =>
        all.orders.find((o) => o.id === id),
      );
      guard(picked.every(Boolean), "Có đơn không tồn tại.");
      const reason = typeof p.reason === "string" ? p.reason.trim() : "";
      guard(
        !archive || (reason.length >= 5 && reason.length <= 300),
        "Nhập lý do xác nhận đơn test (5–300 ký tự).",
      );
      const mark = {
        by: me.display_name,
        userId: user.id,
        at: stamp,
        reason,
        branch: p.branch,
      };
      const changes = picked.map((o) => {
        guard(
          archive ? !o.testTrash : !!o.testTrash,
          "Trạng thái đơn đã thay đổi.",
        );
        guard(
          (o.testTrash?.branch || orderBranch(o, all.rooms)) === p.branch,
          "Sai chi nhánh.",
        );
        const problem = blocked(all, o);
        guard(!problem, problem);
        const detail = summary(all, o);
        guard(
          !archive || !detail.finance || p.confirmFinance === true,
          "Cần xác nhận phiếu thu/chi và tiền test.",
        );
        guard(
          !archive || !detail.stayTest || p.confirmStay === true,
          "Cần xác nhận lưu trú chỉ là test và chưa khai báo thật ra bên ngoài.",
        );
        return {
          kind: "orders",
          k: o.id,
          body: archive
            ? {
                ...o,
                testTrash: {
                  ...mark,
                  ...(detail.stayTest ? { confirmStay: true } : {}),
                  ...(detail.finance ? { confirmFinance: true } : {}),
                },
              }
            : original(o),
        };
      });
      const replacements = new Map(changes.map((x) => [x.k, x.body]));
      const next = unpack(
        (state.rows as Row[]).map((r) =>
          r.kind === "orders" && replacements.has(r.k)
            ? { ...r, body: replacements.get(r.k) }
            : r,
        ),
      );
      valid(next);
      const res = await db.rpc("rvg_team_commit", {
        expected: rev,
        who: user.id,
        operation: p.op,
        changes,
      });
      guard(
        !res.error,
        res.error?.message.includes("RVG_STALE")
          ? stale
          : "Chưa lưu được thùng rác.",
      );
      return Response.json({ rev: res.data, count: changes.length });
    }
    if (p.op === "refinedFullSync" || p.op === "remFullSync") {
      const branch = p.op === "remFullSync" ? "rem" : "refined";
      guard(
        admin && process.env.VERCEL_ENV === "production",
        "Cần Admin trên bản Production.",
      );
      if (branch === "refined")
        guard(refinedSetup(b.rooms).ready, "Cần đủ 7 căn Refined.");
      guard(
        isSnapshot(p.snapshot),
        "Dữ liệu lịch không hợp lệ hoặc đã quá 5 phút. Đọc lại Noburi.",
      );
      guard(
        branch === "rem"
          ? p.snapshot.branch === "rem"
          : p.snapshot.branch !== "rem",
        "Dữ liệu sai chi nhánh.",
      );
      const rows = decisions(b, p.snapshot, today, branch);
      guard(p.mode === "auto" || p.mode === "manual", "Chế độ không hợp lệ.");
      const keys =
        p.mode === "auto"
          ? rows
              .filter(
                (x) =>
                  x.kind === "move" ||
                  (branch === "rem" && x.kind === "import"),
              )
              .map((x) => x.key)
          : p.keys;
      guard(
        Array.isArray(keys) &&
          keys.length <= 2000 &&
          keys.every((x: unknown) => typeof x === "string"),
        "Lựa chọn không hợp lệ.",
      );
      const selected = rows.filter((x) => keys.includes(x.key));
      guard(
        p.mode === "auto" ||
          !selected.some((x) => x.kind === "cancel") ||
          p.confirmCancel === true,
        "Xác nhận đơn test trước khi hủy.",
      );
      const { changes, error } = applySelection(
        b,
        rows,
        keys,
        p.mode === "auto",
        branch === "rem",
      );
      guard(!error, error);

      for (const o of changes) {
        const i = b.orders.findIndex((x) => x.id === o.id);
        if (i < 0) {
          for (const s of o.stays) s.id = crypto.randomUUID();
          b.orders.push(o);
        } else b.orders[i] = o;
      }
      let actions: Assignment[] = [],
        version = 0;
      if (p.mode === "auto" && p.snapshot.branch === branch) {
        const { data: c } = await db
          .from("rem72_settings")
          .select("*")
          .eq("id", 1)
          .maybeSingle();
        if (
          c?.enabled &&
          !c.hold && (branch==="rem"?c.pause_rem:c.pause_refined)===false &&
          c.roles?.includes("operations") &&
          (branch === "rem" ? c.assign_rem : c.assign_refined)
        ) {
          const plan = dispatch73(
            b,
            p.snapshot,
            today,
            branch,
            c.upgrade_rem === true,
          );
          actions = plan.actions;
          version = c.version;
          for (const o of plan.changed) {
            b.orders[b.orders.findIndex((x) => x.id === o.id)] = o;
            const i = changes.findIndex((x) => x.id === o.id);
            if (i < 0) changes.push(o);
            else changes[i] = o;
          }
        }
      }
      if (!changes.length)
        return Response.json({
          rev,
          count: 0,
          review: rows.filter((x) => x.kind === "review").length,
        });
      valid(b);
      const args = {
        expected: rev,
        who: user.id,
        operation: p.op,
        changes: changes.map((o) => ({ kind: "orders", k: o.id, body: o })),
      };
      const out = actions.length
        ? await db.rpc("rem73_assign", {
            ...args,
            v: version,
            details: actions,
            source_at: p.snapshot.at,
          })
        : await db.rpc("rvg_team_commit", args);
      guard(
        !out.error,
        out.error?.message.includes("RVG_STALE")
          ? stale
          : "Chưa lưu được lịch chi nhánh.",
      );
      return Response.json({
        rev: out.data,
        count: changes.length,
        review: rows.filter((x) => x.kind === "review").length,
      });
    }
    if (p.op === "noburiChrome") {
      guard(
        admin && rev && process.env.VERCEL_ENV === "production",
        "Cần Admin trên bản Production.",
      );
      guard(
        refinedSetup(b.rooms).ready,
        "Cần xác nhận 7 căn Refined Saigon trước khi nhận đơn tự động.",
      );
      guard(
        typeof p.since === "string" &&
          Number.isFinite(Date.parse(p.since)) &&
          Date.parse(p.since) <= Date.parse(stamp),
        "Mốc đồng bộ không hợp lệ.",
      );
      const raw = p.batch;
      guard(
        raw &&
          Array.isArray(raw.items) &&
          raw.items.length <= 2000 &&
          [raw.pages, raw.deluxe, raw.invalid].every(
            (n) => Number.isSafeInteger(n) && n >= 0 && n <= 6000,
          ) &&
          raw.pages >= 1 &&
          raw.pages <= 120,
        "Dữ liệu Chrome không hợp lệ.",
      );
      const checked = extract({ bookings: raw.items });
      guard(checked.items.length === raw.items.length, "Có đơn ngoài phạm vi.");
      const { added, stats } = plan(
        {
          items: checked.items,
          pages: raw.pages,
          deluxe: raw.deluxe,
          invalid: raw.invalid,
        },
        b.orders,
        p.since,
        new Date(stamp),
        b.orderHighWater || 0,
      );
      if (!added.length)
        return Response.json(
          { rev, stats },
          { headers: { "Cache-Control": "no-store" } },
        );
      for (const o of added) o.branch = "refined";
      b.orders.push(...added);
      valid(b);
      const out = await db.rpc("rvg_team_commit", {
        expected: rev,
        who: user.id,
        operation: "noburiChrome",
        changes: added.map((o) => ({ kind: "orders", k: o.id, body: o })),
      });
      guard(
        !out.error,
        out.error?.message.includes("RVG_STALE")
          ? stale
          : "Chưa lưu được đơn OTA.",
      );
      return Response.json(
        { rev: out.data, stats },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    const ensureOpen = (day: string) =>
      guard(
        closeFor(b.closings, day)?.kind !== "close",
        "Ngày đã chốt. Liên hệ Admin nếu cần mở lại.",
      );
    if (p.op === "previewQR") {
      const result = (v: Transfer) => {
        guard(!bankError(v.bank), "Kiểm tra tài khoản nhận tiền.");
        guard(!validateAmount(v.amount), validateAmount(v.amount));
        return Response.json(v, { headers: { "Cache-Control": "no-store" } });
      };
      if (p.kind === "guest") {
        guard(can("collect"));
        ensureOpen(today);
        const o = b.orders.find((o) => o.id === p.id && active(o));
        guard(o, "Chọn booking đang hoạt động.");
        const bank = b.qrAccounts?.find((a) => a.id === p.label)?.bank;
        guard(
          b.accounts.includes(p.label) && bank,
          "Admin cần cài tài khoản nhận QR.",
        );
        guard(!ota(o), "OTA thu hộ. Không tạo QR thu khách.");
        guard(
          money(p.amount) &&
            p.amount > 0 &&
            p.amount <= o.gross - o.paid - pending(b.receipts, o.id),
          "Số tiền vượt mức có thể thu sau khi trừ phiếu chờ duyệt.",
        );
        return result({
          bank,
          amount: p.amount,
          memo: "RVG " + o.id,
          title: "Thu tiền booking",
          detail: o.id + " · " + o.name,
          rent: false,
        });
      }
      guard(p.kind === "rent" && can("expenses"));
      const m = p.month;
      guard(
        typeof m === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(m),
        "Kiểm tra tháng trả tiền thuê.",
      );
      const r = b.rooms.find((r) => r.id === p.id && r.kind === "internal");
      guard(
        r && r.ownerBank,
        "Admin cần lưu tài khoản chủ nhà trong hợp đồng.",
      );
      const saved = b.books[m]?.[r.id];
      guard(saved || applies(r, m), "Căn không thuộc kỳ thuê này.");
      const bill = billing(r, saved || makeBill(r));
      guard(!bill.paid[0], "Kỳ này đã ghi trả tiền thuê. Không tạo QR nữa.");
      guard(
        !!bill.owner?.trim() &&
          bill.owner.trim() === r.lease?.owner?.trim() &&
          (bill.phone || "").replace(/\D/g, "") ===
            (r.lease?.phone || "").replace(/\D/g, ""),
        "Chủ nhà hoặc điện thoại trong kỳ khác hợp đồng hiện tại. Hãy đối chiếu trước.",
      );
      guard(+bill.amounts[0] > 0, "Chưa có tiền thuê cho tháng này.");
      const period = m.slice(5) + "/" + m.slice(0, 4);
      return result({
        bank: r.ownerBank,
        amount: +bill.amounts[0],
        memo:
          "RVG THUE " +
          r.code.replace(/\./g, "") +
          " T" +
          m.slice(5) +
          m.slice(0, 4),
        title: "Trả tiền thuê · " + r.code,
        detail:
          period +
          " · " +
          bill.owner +
          " · " +
          (saved ? "Theo chi phí đã lưu" : "Theo hợp đồng, chưa ghi chi phí"),
        rent: true,
      });
    }
    if (p.op === "proof") {
      const x = (p.out ? b.payments : b.receipts).find(
        (r: Income) => r.id === p.id,
      );
      guard(
        x?.image &&
          (can("approve") || (can("collect") && x.collectorId === user.id)),
      );
      return Response.json(
        { image: x.image },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    const base = p.op === "read" ? [] : structuredClone(flatten(b));
    let changes: unknown;
    if (p.op === "read") {
      const closedToday = closeFor(b.closings, today)?.kind === "close";
      let snapshot = 0;
      if (!rev && admin) {
        const { data } = await db
          .from("rvg_snapshots")
          .select("revision")
          .order("revision", { ascending: false })
          .limit(1)
          .maybeSingle();
        snapshot = data?.revision || 0;
      }
      if (!can("expenses")) {
        b.books = {};
        b.rooms = b.rooms.map(
          ({
            id,
            code,
            type,
            kind,
            hostId,
            active,
            maintenance,
            property,
          }) => ({
            id,
            code,
            type,
            kind,
            hostId,
            active,
            maintenance,
            property,
            monthlyRent: 0,
            note: "",
          }),
        );
      }
      if (!can("host") && !can("settle")) b.hosts = [];
      if (!can("settle")) b.hostPays = [];
      if (!admin)
        for (const o of b.orders)
          if (o.noburi)
            o.noburi = {
              id: 0,
              key: "",
              signature: "",
              auto: o.noburi.auto,
              channel: o.noburi.channel,
              code: o.noburi.code,
            };
      if (!can("approve"))
        for (const o of b.orders) Reflect.deleteProperty(o, "otaTrail");
      if (!can("status"))
        for (const o of b.orders) Reflect.deleteProperty(o, "registration");
      for (const o of b.orders)
        for (const s of o.stays) {
          if (!can("settle")) s.sent = 0;
          if (!can("host") && !can("settle") && s.cost) s.cost = 1;
        }
      if (!can("approve"))
        b.receipts = b.receipts.flatMap(
          (r: Receipt & { collectorId?: string }): Receipt[] =>
            can("collect") && r.collectorId === user.id
              ? [r]
              : r.status === "Chờ duyệt"
                ? [
                    {
                      id: r.id,
                      order: r.order,
                      amount: r.amount,
                      fee: 0,
                      method: "",
                      account: "",
                      collector: "Nhân viên khác",
                      note: "",
                      stamp: r.stamp,
                      status: r.status,
                    },
                  ]
                : [],
        );
      if (!can("approve")) {
        b.payments = b.payments.filter(
          (x) => can("collect") && x.collectorId === user.id,
        );
        b.closings = [];
      }
      for (const r of [...b.receipts, ...b.payments]) {
        r.hasImage = !!r.image;
        delete r.image;
      }
      if (!can("collect") && !can("approve")) b.accounts = [];
      if (!can("collect")) b.qrAccounts = [];
      const members = admin
        ? (await db.from("rvg_members").select("*")).data || []
        : [];
      const logs = can("audit")
        ? (
            await db
              .from("rvg_team_log")
              .select("rev,actor,action,at")
              .order("rev", { ascending: false })
              .limit(80)
          ).data || []
        : [];
      const allTrash = admin ? unpack(state.rows, true) : null;
      return Response.json({
        rev,
        me,
        board: b,
        testTrash: allTrash
          ? allTrash.orders
              .filter((o) => (o as TrashOrder).testTrash)
              .map((o) => summary(allTrash, o))
          : undefined,
        members,
        logs,
        snapshot,
        today,
        closed: closedToday,
      });
    }
    if (p.op === "member") {
      guard(
        admin &&
          rev &&
          ["staff", "ota", "accountant"].includes(p.role) &&
          p.name?.trim() &&
          Array.isArray(p.rights) &&
          p.rights.every((s: string) => Object.hasOwn(labels, s)) &&
          (p.role === "accountant" || !p.rights.includes("expenses")) &&
          typeof p.enabled === "boolean",
      );
      let id = p.id;
      if (!id) {
        guard(
          p.email && typeof p.password === "string" && p.password.length >= 12,
          "Nhập email và mật khẩu tối thiểu 12 ký tự.",
        );
        const created = await db.auth.admin.createUser({
          email: p.email.trim(),
          password: p.password,
          email_confirm: true,
        });
        guard(
          created.data.user,
          "Không tạo được tài khoản. Nếu email đã có, dùng UID từ Authentication.",
        );
        id = created.data.user.id;
      }
      guard(id !== user.id);
      changes = {
        id,
        name: p.name.trim(),
        role: p.role,
        enabled: p.enabled,
        rights: p.rights,
      };
    } else if (p.op === "init") {
      guard(!rev && admin);
      const { data: s } = await db
        .from("rvg_snapshots")
        .select("revision,payload")
        .order("revision", { ascending: false })
        .limit(1)
        .single();
      guard(s && s.revision === p.snapshot, stale);
      changes = flatten({
        ...s.payload,
        hostPays: [],
        payments: [],
        closings: [],
      });
      valid(unpack(changes as Row[]));
    } else {
      guard(rev);
      const actor = {
        by: me.display_name,
        user: user.id,
        stamp,
        day: today,
        rev: rev + 1,
      };
      if (p.op === "branchSetup") {
        guard(
          admin && p.confirm === true,
          "Admin cần xác nhận danh mục Refined.",
        );
        const setup = refinedSetup(b.rooms);
        guard(!setup.issues.length, setup.issues.join("; "));
        guard(setup.missing.length, "Danh mục Refined đã đủ.");
        for (const r of setup.missing) {
          b.rooms.push({
            id: crypto.randomUUID(),
            code: r.code,
            type: r.type,
            kind: "internal",
            hostId: "",
            active: true,
            maintenance: false,
            monthlyRent: 0,
            lease: {},
            property: "Refined Saigon Rivergate",
            note: "",
          });
        }
      } else if (p.op === "noburiImport") {
        guard(
          admin && p.confirm === true && p.postDay === today,
          "Chỉ Admin được nhập. Hãy tải lại lịch nếu đã sang ngày mới.",
        );
        guard(
          refinedSetup(b.rooms).ready,
          "Cần xác nhận 7 căn Refined Saigon trước khi nhập OTA.",
        );
        let additions: Order[];
        try {
          additions = makeOrders(
            p.rows,
            p.choices,
            b.orders,
            today,
            b.orderHighWater || 0,
          );
        } catch {
          throw new Denied(
            "Đã dừng nhập. Kiểm tra đơn trùng, giá, thông tin khách hoặc tải lại bản chung.",
          );
        }
        for (const item of additions) {
          const problem = protectPayment(item, undefined, true, 0);
          guard(!problem, problem);
          item.branch = "refined";
          b.orders.push(item);
        }
      } else if (p.op === "smartPlan") {
        guard(can("assign"), "Cần quyền Xếp căn.");
        guard(p.postDay === today, "Đã sang ngày mới. Hãy tải lại lịch.");
        guard(
          p.confirm === true &&
            Array.isArray(p.moves) &&
            p.moves.length > 0 &&
            p.moves.length <= 6,
          "Hãy xem trước và xác nhận.",
        );
        guard(
          isBranch(p.branch),
          "Chọn chi nhánh cụ thể trước khi xếp thông minh.",
        );
        const scoped = scopedBoard(b, p.branch);
        const result = solve(scoped.orders, scoped.rooms, today, p.query);
        const plan = result.plans.find(
          (candidate) =>
            candidate.target === p.target && equal(candidate.changes, p.moves),
        );
        guard(
          plan,
          "Phương án không còn phù hợp. Hãy tải lại lịch và tìm lại.",
        );
        // Move only room IDs from a plan reproduced using the server's current board.
        b.orders = relocated(b.orders, plan.changes).map((o, i) =>
          o !== b.orders[i] && o.noburi ? { ...o, localAssignment: true } : o,
        );
      } else if (p.op === "otaReceipt") {
        guard(
          admin || (me.role === "accountant" && can("approve")),
          "Cần quyền kế toán duyệt.",
        );
        const o = b.orders.find((x) => x.id === p.id) as Managed | undefined;
        guard(
          o &&
            active(o) &&
            ota(o) &&
            typeof p.done === "boolean" &&
            received(o) !== p.done,
          "Kiểm tra trạng thái nhận tiền OTA.",
        );
        o.otaTrail = [
          ...trail(o),
          { received: p.done, by: me.display_name, at: stamp, rev: rev + 1 },
        ];
      } else if (p.op === "registration") {
        guard(can("status"), "Cần quyền Check-in/out để cập nhật lưu trú.");
        guard(
          p.postDay === today,
          "Đã sang ngày mới. Tải lại trước khi xác nhận lưu trú.",
        );
        const o = b.orders.find((x) => x.id === p.id);
        guard(
          o && active(o) && typeof p.done === "boolean",
          "Kiểm tra booking.",
        );
        const state = registration(o, today);
        guard(state.inside, "Chỉ đánh dấu khi khách đã check-in và đang ở.");
        guard(state.done !== p.done, "Trạng thái lưu trú không thay đổi.");
        guard(
          !p.done || state.places.every((s) => s.room),
          "Hãy xếp căn trước khi xác nhận lưu trú.",
        );
        writeRecord(o, p.done, actor);
      } else if (p.op === "salesChannels") {
        guard(
          admin && validChannels(p.channels),
          "Chỉ Admin được sửa danh mục và màu kênh bán.",
        );
        b.salesChannels = p.channels;
      } else if (p.op === "orders") {
        guard(Array.isArray(p.orders) && p.orders.length > 0);
        if (p.rentals !== undefined) {
          guard(
            Array.isArray(p.rentals) && p.rentals.length <= 24,
            "Danh sách căn Host không hợp lệ.",
          );
          if (p.rentals.length)
            guard(
              can("host") && can("assign"),
              "Cần quyền thuê và xếp căn Host.",
            );
          for (const r of p.rentals as RentalDraft[]) {
            guard(
              r &&
                rentalId(r.id) &&
                rentalId(r.hostId) &&
                typeof r.newHost === "boolean" &&
                typeof r.code === "string" &&
                /^[AB]\d{1,3}\.\d{1,3}$/.test(r.code) &&
                kinds.includes(r.type) &&
                typeof r.hostName === "string" &&
                r.hostName.trim() &&
                r.hostName.length <= 100,
              "Kiểm tra thông tin căn Host.",
            );
            guard(
              !b.rooms.some(
                (x) => x.id === r.id || normCode(x.code) === normCode(r.code),
              ),
              "Mã căn Host đã tồn tại. Chọn căn có sẵn.",
            );
            guard(
              p.orders.some(
                (o: Order) =>
                  Array.isArray(o.stays) &&
                  o.stays.some(
                    (s) =>
                      s.room === r.id &&
                      s.type === r.type &&
                      s.cost > 0 &&
                      !s.sent,
                  ),
              ),
              "Căn Host phải gắn với đơn và tiền thuê.",
            );
            let h = b.hosts.find((h) => h.id === r.hostId);
            if (!h && r.newHost) {
              guard(
                !b.hosts.some(
                  (h) =>
                    h.name.trim().toLowerCase() ===
                    r.hostName.trim().toLowerCase(),
                ),
                "Host đã tồn tại. Chọn tên có sẵn.",
              );
              h = {
                id: r.hostId,
                name: r.hostName.trim(),
                phone: "",
                note: "",
              };
              b.hosts.push(h);
            }
            guard(
              h && h.name === r.hostName.trim(),
              "Host không tồn tại hoặc tên vừa đổi.",
            );
            b.rooms.push({
              id: r.id,
              code: r.code,
              type: r.type,
              hostId: h.id,
              kind: "external",
              active: true,
              property: "RiverGate",
              note: "",
              monthlyRent: 0,
            });
          }
        }
        for (const o of p.orders as Order[]) {
          const prev = b.orders.find((x) => x.id === o.id);
          guard(
            prev ||
              !(state.rows as Row[]).some(
                (r) => r.kind === "orders" && r.k === o.id,
              ),
            "Mã đơn đã được giữ trong thùng rác.",
          );
          delete (o as TrashOrder).testTrash;
          const owner = prev
            ? orderBranch(prev, b.rooms)
            : isBranch(p.branch)
              ? p.branch
              : "rem";
          if (isBranch(p.branch) && prev)
            guard(
              !crossOrder(prev, b.rooms) && owner === p.branch,
              "Đơn giao chi nhánh cần mở Tất cả.",
            );
          o.branch = owner;
          delete o.sharedHostBlock;
          delete o.branchProjection;
          // External identities are server-managed, also during drag, split and undo.
          delete o.noburi;
          delete o.localAssignment;
          if (prev?.noburi) {
            if (
              prev.localAssignment ||
              !equal(
                prev.stays.map((s) => [s.id, s.room, s.type]),
                o.stays.map((s) => [s.id, s.room, s.type]),
              )
            )
              o.localAssignment = true;
            o.noburi = prev.noburi;
            guard(
              prev.guests === 0 || o.guests > 0,
              "Cần giữ số khách đã xác nhận.",
            );
          }
          guard(
            /^RG[0-9]+$/.test(o.id) &&
              money(o.gross) &&
              o.paid === (prev?.paid ?? 0) &&
              typeof o.name === "string" &&
              Array.isArray(o.stays),
          );
          guard(
            typeof o.id === "string" &&
              typeof o.locked === "boolean" &&
              typeof o.printed === "boolean" &&
              [o.source, o.phone, o.arrival, o.note].every(
                (x) => typeof x === "string",
              ) &&
              [
                "Đã check-in",
                "Đã check-out",
                "Cần xử lý",
                "Đã hủy",
                "Đã xác nhận",
                "Chưa xác nhận",
              ].includes(o.status),
          );
          guard(
            o.stays.every(
              (s) =>
                typeof s.id === "string" &&
                s.id &&
                typeof s.room === "string" &&
                Number.isSafeInteger(s.line) &&
                s.line > 0 &&
                [s.start, s.end].every(
                  (d) =>
                    typeof d === "string" &&
                    new Date(d).toISOString().slice(0, 10) === d,
                ),
            ),
          );
          guard(
            o.stays.every(
              (s) =>
                money(s.cost) &&
                money(s.sent) &&
                s.sent <= s.cost &&
                s.start < s.end,
            ),
          );
          if (!prev && owner === "refined") {
            guard(
              refinedSetup(b.rooms).ready,
              "Cần xác nhận danh mục Refined.",
            );
          }
          if (!prev)
            guard(
              !o.locked &&
                can("booking") &&
                o.stays.every((s) => !s.room || can("assign")) &&
                ["Chưa xác nhận", "Đã xác nhận"].includes(o.status),
            );
          else {
            guard(
              !(prev.locked || prev.status === "Đã hủy") || admin,
              "Chỉ Admin được đổi đơn đã khóa.",
            );
            if (prev.gross !== o.gross) guard(can("price"));
            if (prev.status !== o.status)
              guard(
                can("status") ||
                  (can("booking") &&
                    ["Chưa xác nhận", "Đã xác nhận"].includes(o.status) &&
                    ["Chưa xác nhận", "Đã xác nhận"].includes(prev.status)),
              );
            if (o.status === "Đã hủy")
              guard(
                admin &&
                  !o.paid &&
                  !pending(b.receipts, o.id) &&
                  !prev.stays.some((s) => s.sent),
              );
            if (prev.locked !== o.locked) guard(admin);
            for (const key of [
              "name",
              "phone",
              "arrival",
              "guests",
              "note",
              "source",
              "printed",
            ] as const)
              if (prev[key] !== o[key])
                guard(can("booking") || (can("status") && key === "printed"));
            for (const s of prev.stays)
              if (s.sent || (s.cost && !can("host"))) {
                const t = o.stays.find((t) => t.id === s.id);
                guard(
                  t &&
                    s.room === t.room &&
                    s.start === t.start &&
                    s.end === t.end,
                  "Chặng Host đang được bảo vệ.",
                );
              }
          }
          guard(new Set(o.stays.map((s) => s.id)).size === o.stays.length);
          for (const s of o.stays) {
            const t = prev?.stays.find((x) => x.id === s.id);
            if(s.room && (s.room!==t?.room || s.type!==t?.type)){
              const assigned=b.rooms.find(u=>u.id===s.room);
              if(assigned?.kind==="internal" && assigned.type!==s.type){
                guard(can("assign")&&assigned.active&&!assigned.maintenance&&roomBranch(assigned)===owner,"Căn khác chi nhánh hoặc không khả dụng.");
                guard(!prev?.noburi||isBranch(prev.branch),"Xác định chi nhánh Noburi trước khi đổi hạng.");
              }
            }
            if (
              prev &&
              (!t ||
                s.room !== t.room ||
                s.type !== t.type ||
                s.start !== t.start ||
                s.end !== t.end ||
                s.line !== t.line)
            )
              guard(can("assign"));
            if (
              s.room &&
              (s.room !== t?.room ||
                t?.end !== s.end ||
                t?.start !== s.start ||
                (prev?.status === "Đã hủy" && active(o)))
            )
              guard(
                b.rooms.some(
                  (r) =>
                    r.id === s.room &&
                    r.active &&
                    !r.maintenance &&
                    (s.room === t?.room ||
                      r.kind === "external" ||
                      roomBranch(r) === owner),
                ),
              );
            if (can("settle"))
              guard(
                s.sent === (t?.sent ?? 0),
                "Ghi thanh toán tại mục Host để lưu lịch sử.",
              );
            else {
              guard(!s.sent);
              s.sent = t?.sent || 0;
            }
            if (!can("host")) {
              guard(
                s.cost === (can("settle") ? t?.cost || 0 : t?.cost ? 1 : 0),
              );
              s.cost = t?.cost || 0;
            }
            if (t?.sent) guard(t.cost === s.cost);
            if (s.sent) guard(t && s.room === t.room && s.cost === t.cost);
          }
          if (prev && prev.stays.length !== o.stays.length)
            guard(can("assign"));
          const problemPay = protectPayment(
            o,
            prev,
            can("booking"),
            pending(b.receipts, o.id),
          );
          guard(!problemPay, problemPay);
          updateRecord(o, prev, actor);
          if (prev) b.orders[b.orders.indexOf(prev)] = o;
          else b.orders.push(o);
        }
      } else if (p.op === "payHost" || p.op === "voidHost") {
        guard(can("settle"));
        guard(
          p.postDay === today,
          "Đã sang ngày mới. Tải lại trước khi ghi trả Host.",
        );
        ensureOpen(today);
        const stays = new Map(
          b.orders
            .filter(active)
            .flatMap((o) => o.stays.map((s) => [s.id, { o, s }] as const)),
        );
        const units = new Map(
          b.rooms.filter((r) => r.kind === "external").map((r) => [r.id, r]),
        );
        if (p.op === "voidHost") {
          guard(
            admin &&
              typeof p.reason === "string" &&
              p.reason.trim() &&
              p.reason.length <= 300,
            "Admin cần nhập lý do hủy phiếu.",
          );
          const payment = b.hostPays.find((x) => x.id === p.id);
          guard(payment && !payment.voided, "Phiếu không tồn tại hoặc đã hủy.");
          ensureOpen(payment.day);
          for (const part of payment.parts) {
            const row = stays.get(part.stayId);
            guard(
              row &&
                row.o.id === part.orderId &&
                units.get(row.s.room)?.hostId === payment.hostId &&
                row.s.sent >= part.amount,
              "Dữ liệu đã thay đổi, kiểm tra lại phiếu.",
            );
            row.s.sent -= part.amount;
          }
          payment.voided = {
            by: me.display_name,
            userId: user.id,
            stamp,
            reason: p.reason.trim(),
          };
        } else {
          guard(
            typeof p.id === "string" &&
              /^[a-zA-Z0-9_-]{1,80}$/.test(p.id) &&
              !b.hostPays.some((x) => x.id === p.id),
            "Mã phiếu không hợp lệ hoặc đã ghi.",
          );
          const host = b.hosts.find((h) => h.id === p.hostId);
          guard(
            host &&
              ["Chuyển khoản", "Tiền mặt"].includes(p.method) &&
              typeof p.note === "string" &&
              p.note.length <= 300,
          );
          guard(
            Array.isArray(p.parts) &&
              p.parts.length > 0 &&
              p.parts.length <= stays.size,
          );
          let amount = 0;
          const parts: HostAllocation[] = [];
          const seen = new Set<string>();
          for (const item of p.parts) {
            guard(
              item && typeof item.stayId === "string" && !seen.has(item.stayId),
              "Một chặng chỉ được chọn một lần.",
            );
            seen.add(item.stayId);
            const row = stays.get(item.stayId);
            guard(
              row && row.o.id === item.orderId,
              "Không tìm thấy booking đang hoạt động.",
            );
            const { s, o } = row,
              unit = units.get(s.room);
            guard(
              unit && unit.hostId === host.id,
              "Chỉ gộp các chặng của cùng một Host.",
            );
            guard(
              money(item.amount) &&
                item.amount > 0 &&
                item.amount <= s.cost - s.sent,
              "Kiểm tra số còn nợ từng chặng.",
            );
            amount += item.amount;
            s.sent += item.amount;
            parts.push({
              stayId: s.id,
              orderId: o.id,
              code: unit.code,
              start: s.start,
              end: s.end,
              amount: item.amount,
            });
          }
          guard(
            money(amount) && amount === p.amount && amount <= 999999999999,
            "Tổng tiền chưa khớp.",
          );
          b.hostPays.push({
            id: p.id,
            hostId: host.id,
            hostName: host.name,
            day: today,
            stamp,
            rev: rev + 1,
            by: me.display_name,
            userId: user.id,
            amount,
            parts,
            method: p.method,
            note: p.note.trim(),
          });
        }
      } else if (p.op === "editHost") {
        guard(can("host"));
        const host = b.hosts.find((h) => h.id === p.hostId);
        guard(
          host &&
            typeof p.name === "string" &&
            p.name.trim() &&
            p.name.length <= 100 &&
            typeof p.phone === "string" &&
            p.phone.length <= 32 &&
            typeof p.note === "string" &&
            p.note.length <= 300,
        );
        Object.assign(host, {
          name: p.name.trim(),
          phone: p.phone.trim(),
          note: p.note.trim(),
        });
      } else if (p.op === "host") {
        guard(
          can("host") &&
            p.name?.trim() &&
            p.code?.trim() &&
            kinds.includes(p.type),
        );
        const code = p.code.trim().toUpperCase();
        guard(
          /^[AB]\d{1,3}\.\d{1,3}$/.test(code) &&
            !b.rooms.some(
              (r) =>
                normCode(r.code) === normCode(code) ||
                r.code.replace(/([AB.])0+(?=\d)/g, "$1") ===
                  code.replace(/([AB.])0+(?=\d)/g, "$1"),
            ),
          "Mã căn trùng hoặc sai định dạng.",
        );
        guard(
          typeof p.name === "string" &&
            p.name.length <= 100 &&
            String(p.phone || "").length <= 32 &&
            String(p.note || "").length <= 300,
        );
        const existing = b.hosts.find((h) => h.id === p.hostId);
        guard(!p.hostId || existing, "Host không tồn tại.");
        const h = existing ?? {
          id: crypto.randomUUID(),
          name: p.name.trim(),
          phone: String(p.phone || "").trim(),
          note: String(p.note || "").trim(),
        };
        if (!b.hosts.includes(h)) b.hosts.push(h);
        b.rooms.push({
          id: crypto.randomUUID(),
          kind: "external",
          property: "RiverGate",
          hostId: h.id,
          code,
          type: p.type,
          active: true,
          note: "",
          monthlyRent: 0,
        });
      } else if (p.op === "receiveQR") {
        guard(
          admin && typeof p.label === "string" && b.accounts.includes(p.label),
        );
        guard(
          p.bank === null || !bankError(p.bank),
          "Kiểm tra thông tin nhận chuyển khoản.",
        );
        const list = (b.qrAccounts ??= []);
        const old = list.find((a) => a.id === p.label);
        if (old) old.bank = p.bank;
        else {
          guard(p.bank);
          list.push({ id: p.label, bank: p.bank });
        }
      } else if (p.op === "account") {
        guard(
          admin &&
            typeof p.label === "string" &&
            p.label.trim() &&
            p.label.length <= 120 &&
            !b.accounts.some(
              (a) => a.toLowerCase() === p.label.trim().toLowerCase(),
            ),
        );
        b.accounts.push(p.label.trim());
      } else if (p.op === "collect" || p.op === "spend") {
        guard(can("collect"));
        guard(
          !p.postDay || p.postDay === today,
          "Đã sang ngày mới. Tải lại trước khi lập phiếu.",
        );
        ensureOpen(today);
        const out = p.op === "spend";
        const r = p.receipt as Payment;
        const all = [...b.receipts, ...b.payments];
        guard(
          r &&
            typeof r.id === "string" &&
            /^[a-zA-Z0-9_-]{1,80}$/.test(r.id) &&
            !all.some((x) => x.id === r.id),
          "Mã phiếu trùng hoặc sai.",
        );
        guard(
          money(r.amount) &&
            r.amount > 0 &&
            r.amount <= 999999999999 &&
            methods.includes(r.method),
        );
        guard(
          !r.image ||
            (typeof r.image === "string" &&
              r.image.length < 410000 &&
              /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(
                r.image,
              )),
          "Ảnh không hợp lệ.",
        );
        guard(typeof r.note === "string" && r.note.length <= 1000);
        if (r.method === "Chuyển khoản")
          guard(b.accounts.includes(r.account), "Chọn tài khoản chuyển khoản.");
        const ref = typeof r.ref === "string" ? r.ref.trim() : "";
        guard(ref.length <= 100);
        if (ref)
          guard(
            !all.some(
              (x) =>
                x.status !== "Từ chối" &&
                x.ref?.trim().toUpperCase() === ref.toUpperCase() &&
                x.method === r.method &&
                x.account === (r.method === "Chuyển khoản" ? r.account : ""),
            ),
            "Mã giao dịch đã dùng cho cùng phương thức và tài khoản.",
          );
        const v: Income = {
          id: r.id,
          amount: r.amount,
          method: r.method,
          account: r.method === "Chuyển khoản" ? r.account : "",
          note: r.note.trim(),
          image: r.image || "",
          ref,
          order: out ? "" : r.order,
          fee: r.method === "POS" ? Math.round(r.amount * 0.03) : 0,
          collectorId: user.id,
          collector: me.display_name,
          status: "Chờ duyệt",
          stamp,
        };
        if (out) {
          guard(
            methods.slice(0, 2).includes(r.method) &&
              categories.includes(r.category) &&
              typeof r.payee === "string" &&
              r.payee.trim() &&
              r.payee.length <= 150 &&
              v.note,
            "Kiểm tra người nhận, nhóm chi và nội dung.",
          );
          guard(!r.roomId || b.rooms.some((x) => x.id === r.roomId));
          b.payments.push({
            ...v,
            category: r.category,
            payee: r.payee.trim(),
            roomId: r.roomId || "",
          });
        } else {
          const o = b.orders.find((o) => o.id === v.order && active(o));
          guard(
            o && v.amount <= o.gross - o.paid - pending(b.receipts, o.id),
            "Vượt số còn thu hoặc đơn không hợp lệ.",
          );
          guard(!ota(o), "Đơn OTA thu hộ. Không thu tiền phòng lần nữa.");
          guard(
            !(
              mode(o) === "hotel" &&
              v.method === "OTA thu hộ" &&
              sourceKey(o.source) === "Expedia"
            ),
            "Expedia Hotel Collect cần thu tại chỗ.",
          );
          if (v.method === "Tiền mặt USD") {
            guard(
              typeof r.usd === "number" &&
                r.usd > 0 &&
                typeof r.rate === "number" &&
                r.rate > 0 &&
                Math.abs(Math.round(r.usd * 100) - r.usd * 100) < 0.00001 &&
                Math.round(r.usd * r.rate) === v.amount &&
                typeof r.quote === "string" &&
                r.quote.length <= 160,
              "Kiểm tra số USD và tỷ giá.",
            );
            v.usd = r.usd;
            v.rate = r.rate;
            v.quote = r.quote;
          }
          b.receipts.push(v);
        }
      } else if (p.op === "review" || p.op === "reviewSpend") {
        const out = p.op === "reviewSpend";
        const r = (out ? b.payments : b.receipts).find((x) => x.id === p.id);
        guard(
          can("approve") &&
            r?.status === "Chờ duyệt" &&
            typeof p.ok === "boolean",
        );
        guard(
          admin || r.collectorId !== user.id,
          "Cần một người duyệt khác hoặc Admin.",
        );
        ensureOpen(vnDay(r.stamp));
        if (!out && p.ok) {
          const o = b.orders.find((x) => x.id === r.order);
          guard(o && active(o));
          guard(!ota(o), "Đơn do OTA thu hộ.");
          o.paid += r.amount;
        }
        if (!p.ok)
          guard(
            typeof p.reason === "string" &&
              p.reason.trim() &&
              p.reason.length <= 500,
            "Nhập lý do từ chối.",
          );
        r.reviewer = me.display_name;
        r.reviewerId = user.id;
        r.at = stamp;
        r.reason = p.ok ? "" : p.reason.trim();
        r.status = p.ok ? "Đã duyệt" : "Từ chối";
      } else if (p.op === "close" || p.op === "reopen") {
        const d = p.day;
        guard(
          can("approve") &&
            typeof d === "string" &&
            /^\d{4}-\d\d-\d\d$/.test(d) &&
            d <= today &&
            new Date(d).toISOString().slice(0, 10) === d,
        );
        guard(typeof p.note === "string" && p.note.length <= 500);
        const log: Closing = {
          id: crypto.randomUUID(),
          day: d,
          kind: p.op,
          stamp,
          by: me.display_name,
          userId: user.id,
          note: p.note.trim(),
          rev: rev + 1,
          lines: [],
        };
        if (p.op === "reopen") {
          guard(
            admin && log.note && closeFor(b.closings, d)?.kind === "close",
            "Chỉ Admin được mở lại với lý do.",
          );
        } else {
          ensureOpen(d);
          const report = journal(b.receipts, b.payments, d);
          guard(!report.pending, "Vẫn còn phiếu chờ trong ngày.");
          guard(
            Array.isArray(p.actual) && p.actual.length === report.lines.length,
          );
          log.lines = report.lines.map((l, i) => {
            const value = p.actual[i];
            guard(
              value?.key === l.key &&
                Number.isSafeInteger(value.actual) &&
                Number.isSafeInteger(l.expected) &&
                Number.isSafeInteger(value.actual - l.expected),
              "Kiểm tra số đối chiếu.",
            );
            guard(
              value.actual === l.expected || log.note,
              "Nhập lý do chênh lệch trước khi chốt.",
            );
            return { ...l, actual: value.actual };
          });
        }
        b.closings.push(log);
      } else if (p.op === "lease") {
        guard(
          can("expenses") &&
            Array.isArray(p.rooms) &&
            p.rooms.length &&
            p.rooms.length <= 200,
        );
        const seen = new Set<string>();
        for (const input of p.rooms as Room[]) {
          const old = b.rooms.find(
            (x) => x.id === input.id && x.kind === "internal",
          );
          guard(old || (input.id === "" && admin), "Chỉ Admin được thêm căn.");
          const code = input.code;
          guard(
            typeof code === "string" &&
              (!old || old.code === code) &&
              !seen.has(keyOf(code)) &&
              !b.rooms.some(
                (x) =>
                  x !== old &&
                  (keyOf(x.code) === keyOf(code) ||
                    normCode(x.code) === normCode(code)),
              ),
            "Mã căn bị trùng hoặc thay đổi.",
          );
          seen.add(keyOf(code));
          guard(
            input.lease &&
              typeof input.lease === "object" &&
              !Array.isArray(input.lease),
          );
          const room: Room = {
            ...old,
            id: old?.id || crypto.randomUUID(),
            kind: "internal",
            hostId: "",
            property: old?.property || "RiverGate",
            code,
            type: input.type,
            active: input.active,
            maintenance: input.maintenance,
            lease: input.lease,
            monthlyRent: input.monthlyRent,
            note: input.note,
          };
          if (
            Object.hasOwn(input, "ownerBank") &&
            !sameBank(input.ownerBank, old?.ownerBank)
          ) {
            guard(admin, "Chỉ Admin được đổi tài khoản chủ nhà.");
            guard(
              input.ownerBank === null ||
                (!!input.ownerBank && !bankError(input.ownerBank)),
              "Kiểm tra tài khoản chủ nhà.",
            );
            room.ownerBank = input.ownerBank;
          }
          if (room.ownerBank) {
            guard(
              typeof room.lease?.owner === "string" && room.lease.owner.trim(),
              "Cần có tên chủ nhà để liên kết tài khoản.",
            );
            if (old?.ownerBank && sameBank(room.ownerBank, old.ownerBank)) {
              guard(
                old.lease?.owner?.trim() === room.lease.owner.trim() &&
                  (old.lease?.phone || "") === (room.lease.phone || ""),
                "Chủ nhà hoặc điện thoại thay đổi. Admin cần gỡ tài khoản cũ và kiểm tra lại trước khi liên kết.",
              );
            }
          }
          const msg = problem(room);
          guard(!msg, code + " · " + msg);
          if (old) {
            const change =
              old.type !== room.type ||
              old.active !== room.active ||
              !!old.maintenance !== room.maintenance;
            if (change) {
              guard(admin, "Chỉ Admin được đổi trạng thái và loại căn.");
              const assigned = b.orders
                .filter(active)
                .flatMap((o) => o.stays)
                .filter((t) => t.room === old.id);
              guard(
                old.type === room.type || assigned.length === 0,
                "Căn có lịch sử booking. Giữ nguyên loại căn.",
              );
              guard(
                room.active || !assigned.some((t) => t.end > today),
                "Còn khách ở hoặc sắp đến tại " +
                  code +
                  ". Chuyển đơn trước khi ngừng kinh doanh.",
              );
            }
            for (const month of Object.values(b.books)) {
              const entry = month[old.id] as Bill | undefined;
              if (entry) {
                const saved = billing(old, entry);
                if (!saved.owner && !entry.paid[0] && room.lease?.owner) {
                  saved.owner = room.lease.owner;
                  saved.phone = room.lease.phone || "";
                }
                month[old.id] = saved;
              }
            }
            b.rooms[b.rooms.indexOf(old)] = room;
          } else b.rooms.push(room);
        }
      } else if (p.op === "monthly" || p.op === "bill") {
        guard(
          can("expenses") &&
            typeof p.month === "string" &&
            /^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(p.month),
        );
        const m = p.month as string;
        const month = (b.books[m] ??= {});
        if (p.op === "monthly") {
          for (const r of b.rooms)
            if (applies(r, m) && !month[r.id]) month[r.id] = makeBill(r);
        } else {
          const r = b.rooms.find((x) => x.kind === "internal" && x.id === p.id);
          guard(r && (month[r.id] || applies(r, m)), "Căn không thuộc kỳ này.");
          const old = billing(r, month[r.id] || makeBill(r));
          const v = p.bill as Bill;
          guard(
            v &&
              typeof v.note === "string" &&
              v.note.length <= 1000 &&
              typeof v.due === "string" &&
              validDay(v.due),
            "Ngày thanh toán phải từ 1 đến 31.",
          );
          guard(
            Array.isArray(v.amounts) &&
              v.amounts.length === 7 &&
              v.amounts.every(amountOK) &&
              Array.isArray(v.paid) &&
              v.paid.length === 7,
            "Kiểm tra các khoản chi phí.",
          );
          const next: Bill = {
            ...old,
            due: v.due,
            amounts: v.amounts,
            paid: v.paid,
            note: v.note,
            history: [...(old.history || [])],
          };
          for (let i = 0; i < 7; i++) {
            const before = old.paid[i],
              after = v.paid[i];
            guard(
              typeof after === "string" &&
                (!after ||
                  (validDate(after) &&
                    after <= today &&
                    Number(v.amounts[i]) > 0)),
              "Ngày thực trả không hợp lệ hoặc số tiền bằng 0.",
            );
            if (
              before &&
              (before !== after || old.amounts[i] !== v.amounts[i])
            ) {
              guard(
                admin &&
                  !after &&
                  old.amounts[i] === v.amounts[i] &&
                  typeof p.reason === "string" &&
                  p.reason.trim() &&
                  p.reason.length <= 300,
                "Admin cần bỏ ngày trả và ghi lý do trước khi sửa số đã trả.",
              );
            }
            if (before !== after)
              next.history!.push({
                index: i,
                amount: v.amounts[i],
                was: before,
                date: after,
                by: me.display_name,
                stamp,
                reason: before ? p.reason.trim() : "",
              });
          }
          if (!old.history && !next.history?.length) delete next.history;
          month[r.id] = next;
        }
      } else if (p.op === "expenses") {
        throw new Denied("Tải lại trang để dùng Chi phí V1.6C.");
      } else throw new Denied("Thao tác không hợp lệ.");
      valid(b);
      const original = new Map(
        base.map((row) => [row.kind + ":" + row.k, row.body]),
      );
      changes = flatten(b).filter(
        (x) => !equal(original.get(x.kind + ":" + x.k), x.body),
      );
      for (const row of changes as Row[])
        if (row.kind === "orders") {
          const o = row.body as Order;
          const prior = original.get("orders:" + row.k) as Order | undefined;
          if (
            !prior ||
            !equal(prior.stays, o.stays) ||
            prior.branch !== o.branch
          )
            guard(
              !crossOrder(o, b.rooms),
              "Không xếp căn chéo chủ REM và Refined.",
            );
        }
      guard((changes as Row[]).length, "Không có thay đổi.");
    }
    const res = await db.rpc("rvg_team_commit", {
      expected: rev,
      who: user.id,
      operation: p.op,
      changes,
    });
    guard(
      !res.error,
      res.error?.message.includes("RVG_STALE")
        ? stale
        : "Chưa lưu được. Kiểm tra quyền và dữ liệu. Nếu Auth đã tạo, dùng UID để liên kết.",
    );
    return Response.json({ rev: res.data });
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof Denied
            ? e.message
            : "Không thể thực hiện. Kiểm tra kết nối và dữ liệu.",
      },
      { status: 400 },
    );
  }
}
