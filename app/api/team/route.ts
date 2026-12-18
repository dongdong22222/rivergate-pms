import { createClient } from "@supabase/supabase-js";
import { isDeepStrictEqual as equal } from "node:util";
import { labels, type Member, type Board } from "../../team/model";
import { validate, active, kinds, type Order } from "../../schedule";
import type { Receipt } from "../../Cash";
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
  for (const kind of ["rooms", "hosts", "orders", "receipts"] as const)
    for (const obj of b[kind] || []) rows.push({ kind, k: obj.id, body: obj });
  for (const a of b.accounts || [])
    rows.push({ kind: "accounts", k: a, body: a });
  for (const [k, body] of Object.entries(b.books || {}))
    rows.push({ kind: "books", k, body });
  return rows;
}
function unpack(rows: Row[]): Board {
  const b: Board = {
    rooms: [],
    hosts: [],
    receipts: [],
    orders: [],
    accounts: [],
    books: {},
  };
  for (const r of rows)
    if (r.kind === "books") b.books[r.k] = r.body as Board["books"][string];
    else (b[r.kind as Exclude<keyof Board, "books">] as unknown[]).push(r.body);
  b.receipts.sort((a, c) => c.stamp.localeCompare(a.stamp));
  return b;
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
      can = (k: string) => admin || me.permissions.includes(k);
    if (p.op === "ping") return Response.json({ rev, me });
    const stale = "Dữ liệu vừa thay đổi. Tải lại bản chung trước khi lưu.";
    guard(p.op === "read" || p.rev === rev, stale);
    const { data: state, error } = await db.rpc("rvg_team_read");
    guard(!error && state, "Chưa đọc được dữ liệu nhóm.");
    guard(state.rev === rev, stale);
    const b = unpack(state.rows);
    const base = structuredClone(flatten(b));
    let changes: unknown;
    if (p.op === "read") {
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
        b.rooms = b.rooms.map((r) => ({
          ...r,
          lease: undefined,
          monthlyRent: 0,
          note: "",
        }));
      }
      if (!can("host") && !can("settle")) b.hosts = [];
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
      if (!can("collect") && !can("approve")) b.accounts = [];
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
      return Response.json({ rev, me, board: b, members, logs, snapshot });
    }
    if (p.op === "member") {
      guard(
        admin &&
          rev &&
          ["staff", "ota", "accountant"].includes(p.role) &&
          p.name?.trim() &&
          Array.isArray(p.rights) &&
          p.rights.every((s: string) => Object.hasOwn(labels, s)) &&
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
      changes = flatten(s.payload);
      valid(unpack(changes as Row[]));
    } else {
      guard(rev);
      if (p.op === "orders") {
        guard(Array.isArray(p.orders) && p.orders.length > 0);
        for (const o of p.orders as Order[]) {
          const prev = b.orders.find((x) => x.id === o.id);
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
          if (!prev)
            guard(
              !o.locked &&
                can("booking") &&
                o.stays.every((s) => !s.room) &&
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
            if (s.room && s.room !== t?.room)
              guard(
                b.rooms.some(
                  (r) => r.id === s.room && r.active && !r.maintenance,
                ),
              );
            if (!can("settle")) {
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
          if (prev) b.orders[b.orders.indexOf(prev)] = o;
          else b.orders.push(o);
        }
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
                r.code.replace(/([AB.])0+(?=\d)/g, "$1") ===
                code.replace(/([AB.])0+(?=\d)/g, "$1"),
            ),
          "Mã căn trùng hoặc sai định dạng.",
        );
        const h = b.hosts.find((h) => h.id === p.hostId) ?? {
          id: crypto.randomUUID(),
          name: p.name.trim(),
          phone: String(p.phone || ""),
          note: "",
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
      } else if (p.op === "account") {
        guard(admin && p.label?.trim() && !b.accounts.includes(p.label.trim()));
        b.accounts.push(p.label.trim());
      } else if (p.op === "collect") {
        const r: Receipt = p.receipt;
        guard(
          can("collect") &&
            money(r.amount) &&
            r.amount > 0 &&
            !b.receipts.some((x) => x.id === r.id) &&
            b.orders.some((o) => o.id === r.order && active(o)),
        );
        guard(
          [
            "Tiền mặt VND",
            "Chuyển khoản",
            "POS",
            "Tiền mặt USD",
            "OTA thu hộ",
            "Khác",
          ].includes(r.method),
        );
        if (r.method === "Chuyển khoản") guard(b.accounts.includes(r.account));
        if (r.method === "Tiền mặt USD")
          guard(
            r.usd &&
              r.rate &&
              r.usd > 0 &&
              r.rate > 0 &&
              Math.round(r.usd * r.rate) === r.amount,
          );
        guard(
          !r.image ||
            (/^data:image\/(png|jpeg|webp);base64,/.test(r.image) &&
              r.image.length < 410000),
        );
        guard(
          typeof r.id === "string" &&
            r.id &&
            ["note", "account", "image", "quote"].every(
              (k) =>
                r[k as keyof Receipt] === undefined ||
                typeof r[k as keyof Receipt] === "string",
            ),
        );
        const receipt: Receipt & { collectorId: string } = {
          ...r,
          collectorId: user.id,
          fee: r.method === "POS" ? Math.round(r.amount * 0.03) : 0,
          collector: me.display_name,
          stamp: new Date().toISOString(),
          status: "Chờ duyệt",
          reviewer: undefined,
          reason: undefined,
          at: undefined,
        };
        b.receipts.push(receipt);
      } else if (p.op === "review") {
        const r = b.receipts.find((x) => x.id === p.id);
        guard(
          can("approve") &&
            r?.status === "Chờ duyệt" &&
            typeof p.ok === "boolean",
        );
        const o = b.orders.find((x) => x.id === r.order);
        guard(o && active(o));
        if (p.ok) o.paid += r.amount;
        else guard(p.reason?.trim());
        r.reviewer = me.display_name;
        r.at = new Date().toISOString();
        r.reason = p.ok ? "" : p.reason;
        r.status = p.ok ? "Đã duyệt" : "Từ chối";
      } else if (p.op === "expenses") {
        guard(can("expenses") && /^\d{4}-\d\d$/.test(p.month));
        guard(
          p.book &&
            typeof p.book === "object" &&
            !Array.isArray(p.book) &&
            Object.entries(p.book).every(([id, x]) => {
              const v = x as Board["books"][string][string];
              return (
                b.rooms.some((r) => r.id === id) &&
                [v.due, v.note].every((x) => typeof x === "string") &&
                [v.paid, v.amounts].every(
                  (a) =>
                    Array.isArray(a) &&
                    a.length === 7 &&
                    a.every((t) => typeof t === "string"),
                ) &&
                v.amounts.every((a) => money(Number(a)))
              );
            }),
        );
        b.books[p.month] = p.book;
      } else throw new Denied("Thao tác không hợp lệ.");
      valid(b);
      changes = flatten(b).filter(
        (x) =>
          !base.some(
            (y) => y.k === x.k && y.kind === x.kind && equal(y.body, x.body),
          ),
      );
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
