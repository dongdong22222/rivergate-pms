import { createClient } from "@supabase/supabase-js";
import { createHash, timingSafeEqual } from "node:crypto";
export const maxDuration = 60;
type Subscription = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};
type PushRow = {
  event_id: string;
  device_id: string;
  subscription: Subscription;
  source: string;
  kind: string;
  message: string;
};
type PushLib = {
  sendNotification: (
    sub: Subscription,
    payload: string,
    options: {
      vapidDetails: { subject: string; publicKey: string; privateKey: string };
      TTL: number;
      urgency: "normal" | "high";
      timeout: number;
    },
  ) => Promise<unknown>;
};
// Standard Web Push library; installed with the package installer.
const webPush = require("web-push") as PushLib;
const json = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
const connect = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
type DB = ReturnType<typeof connect>;
const devices = "rem_push_v48_device",
  deliveries = "rem_push_v48_delivery";
const key = (endpoint: string) =>
  createHash("sha256").update(endpoint).digest("hex");
function endpointOK(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const u = new URL(value);
    const host = u.hostname;
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.port &&
      !u.hash &&
      u.pathname.length > 1 &&
      (host === "fcm.googleapis.com" ||
        host === "updates.push.services.mozilla.com" ||
        host.endsWith(".push.services.mozilla.com") ||
        host === "web.push.apple.com" ||
        host.endsWith(".push.apple.com") ||
        host.endsWith(".notify.windows.com"))
    );
  } catch {
    return false;
  }
}
function subscription(value: unknown): Subscription | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>,
    k = v.keys as Record<string, unknown> | null;
  if (
    !endpointOK(v.endpoint) ||
    !k ||
    typeof k.p256dh !== "string" ||
    typeof k.auth !== "string"
  )
    return null;
  if (
    !/^[A-Za-z0-9_-]{87}$/.test(k.p256dh) ||
    !/^[A-Za-z0-9_-]{22}$/.test(k.auth)
  )
    return null;
  if (
    Buffer.from(k.p256dh, "base64url").length !== 65 ||
    Buffer.from(k.p256dh, "base64url")[0] !== 4 ||
    Buffer.from(k.auth, "base64url").length !== 16
  )
    return null;
  return { endpoint: v.endpoint, keys: { p256dh: k.p256dh, auth: k.auth } };
}
function config() {
  const publicKey = (process.env.REM_PUSH_PUBLIC_KEY || "").trim(),
    privateKey = (process.env.REM_PUSH_PRIVATE_KEY || "").trim(),
    subject = (process.env.REM_PUSH_SUBJECT || "").trim();
  if (
    !/^[A-Za-z0-9_-]{87}$/.test(publicKey) ||
    !/^[A-Za-z0-9_-]{43}$/.test(privateKey) ||
    !/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subject)
  )
    return null;
  return { publicKey, privateKey, subject };
}
const sources: Record<string, string> = {
  refined: "Refined Saigon",
  benthanh: "Bến Thành",
  hikari: "Hikari Bùi Viện",
  rem: "REM Rivergate",
  system: "REM PMS",
};
const kinds: Record<string, string> = {
  price: "Cập nhật giá",
  booking: "Thay đổi booking",
  occupancy: "Thay đổi công suất",
  ai: "AI đề xuất giá",
  error: "Cảnh báo lỗi",
  offline: "Mất tín hiệu",
  recovered: "Kết nối phục hồi",
  report: "Báo cáo hệ thống",
};
const summary: Record<string, string> = {
  price:
    "Đã kiểm tra giá gốc Noburi. Mở REM để xem chi tiết; chưa xác minh giá public OTA.",
  booking: "Có thay đổi lịch đặt phòng. Mở REM để xem.",
  occupancy: "Có thay đổi công suất PMS.",
  ai: "AI đã lưu đề xuất giá. Mở REM để xem.",
  error: "Có lỗi cần kiểm tra.",
  offline: "Không nhận được tín hiệu khỏe trong 15 phút. Kiểm tra REM/VPS.",
  recovered: "Hệ thống đã nhận lại tín hiệu khỏe.",
  report: "Báo cáo định kỳ đã sẵn sàng.",
};
type SendStatus = "sent" | "failed" | "uncertain" | "expired";
async function send(
  sub: Subscription,
  payload: object,
  vapid: NonNullable<ReturnType<typeof config>>,
  high = false,
): Promise<SendStatus> {
  if (!subscription(sub)) return "failed";
  try {
    await webPush.sendNotification(sub, JSON.stringify(payload), {
      vapidDetails: vapid,
      TTL: 3600,
      urgency: high ? "high" : "normal",
      timeout: 5000,
    });
    return "sent";
  } catch (e) {
    const code =
      typeof e === "object" && e && "statusCode" in e
        ? Number(e.statusCode)
        : 0;
    return code === 404 || code === 410
      ? "expired"
      : code
        ? "failed"
        : "uncertain";
  }
}
async function tick(db: DB, vapid: NonNullable<ReturnType<typeof config>>) {
  const r = await db.rpc("rem_push_v48_claim", { batch_size: 20 });
  if (r.error) throw Error("claim");
  const rows = (r.data || []) as PushRow[];
  const counts = { sent: 0, failed: 0, uncertain: 0, expired: 0 };
  // Claims are unique per event/device; never auto-retry an ambiguous delivery.
  for (let i = 0; i < rows.length; i += 5)
    await Promise.all(
      rows.slice(i, i + 5).map(async (row) => {
        const added =
          row.kind === "booking"
            ? Number(row.message?.match(/(\d+) mới\/khôi phục/)?.[1] || 0)
            : 0;
        const title = added
          ? "✦ " +
            added +
            " đơn mới hoặc khôi phục · " +
            (sources[row.source] || "REM")
          : (kinds[row.kind] || "Thông báo") +
            " · " +
            (sources[row.source] || "REM");
        const status = await send(
          row.subscription,
          {
            title,
            body: summary[row.kind] || "Mở REM để xem.",
            tag: row.event_id,
            url: "/team",
          },
          vapid,
          ["booking", "error", "offline"].includes(row.kind),
        );
        counts[status]++;
        const results = await Promise.all([
          db
            .from(deliveries)
            .update({ status, finished_at: new Date().toISOString() })
            .eq("event_id", row.event_id)
            .eq("device_id", row.device_id),
          ...(status === "expired"
            ? [
                db
                  .from(devices)
                  .update({ active: false })
                  .eq("id", row.device_id),
              ]
            : []),
        ]);
        if (results.some((x) => x.error)) throw Error("save");
      }),
    );
  return counts;
}
export async function POST(req: Request) {
  try {
    if (
      !process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.SUPABASE_SECRET_KEY
    )
      return json({ error: "Thiếu cấu hình Supabase." }, 503);
    const raw = await req.text();
    if (raw.length > 10000) return json({ error: "Dữ liệu quá lớn." }, 413);
    let p;
    try {
      p = JSON.parse(raw);
    } catch {
      return json({ error: "JSON không hợp lệ." }, 400);
    }
    if (!p || typeof p !== "object")
      return json({ error: "Dữ liệu không hợp lệ." }, 400);
    const db = connect(),
      vapid = config();
    if (p.op === "cron") {
      const b = Buffer.from(req.headers.get("x-rem-autopilot") || "");
      if (
        ![
          process.env.REM_AUTOPILOT_SECRET,
          process.env.REM_PUSH_CRON_SECRET,
        ].some(
          (a) =>
            a &&
            a.length >= 32 &&
            Buffer.byteLength(a) === b.length &&
            timingSafeEqual(Buffer.from(a), b),
        )
      )
        return json({ error: "Không có quyền." }, 401);
      if (!vapid) return json({ error: "Thiếu cấu hình Web Push." }, 503);
      const counts = await tick(db, vapid);
      await db
        .from("rem74_push_health")
        .upsert({ id: 1, at: new Date().toISOString(), counts });
      return json(counts);
    }
    const auth = req.headers.get("authorization");
    if (!auth?.startsWith("Bearer "))
      return json({ error: "Vui lòng đăng nhập." }, 401);
    const u = await db.auth.getUser(auth.slice(7)),
      user = u.data.user;
    if (u.error || !user) return json({ error: "Phiên đã hết hạn." }, 401);
    const m = await db
      .from("rvg_members")
      .select("role,enabled")
      .eq("user_id", user.id)
      .maybeSingle();
    if (m.error || m.data?.role !== "admin" || !m.data.enabled)
      return json({ error: "Chỉ Admin." }, 403);
    if (p.op === "config") {
      const [h, b] = await Promise.all([
        db.from("rem74_push_health").select("at").eq("id", 1).maybeSingle(),
        db
          .from("rem_notify_v46_state")
          .select("seen_at")
          .eq("source", "bookings")
          .maybeSingle(),
      ]);
      return json({
        configured: !!vapid,
        publicKey: vapid?.publicKey || null,
        pulse: h.data?.at || null,
        bookings: b.data?.seen_at || null,
      });
    }
    if (p.op === "disableAll") {
      const r = await db
        .from(devices)
        .update({ active: false })
        .eq("user_id", user.id);
      if (r.error) throw Error("disable");
      return json({ ok: true });
    }
    if (p.op === "register") {
      if (!vapid) return json({ error: "Chưa cấu hình Web Push." }, 503);
      const s = subscription(p.subscription);
      if (!s)
        return json({ error: "Thiết bị hoặc endpoint push chưa hỗ trợ." }, 400);
      const id = key(s.endpoint);
      const r = await db.rpc("rem_push_v48_register", {
        device_key: id,
        owner_id: user.id,
        sub: s,
      });
      if (r.error) throw Error("register");
      if (r.data !== true)
        return json(
          {
            error:
              "Tối đa 5 thiết bị đang bật cho mỗi Admin. Tắt bớt thiết bị trước.",
          },
          409,
        );
      return json({ ok: true });
    }
    if (!endpointOK(p.endpoint))
      return json({ error: "Endpoint không hợp lệ." }, 400);
    const id = key(p.endpoint);
    if (p.op === "status") {
      const r = await db
        .from(devices)
        .select("active")
        .eq("id", id)
        .eq("user_id", user.id)
        .maybeSingle();
      if (r.error) throw Error("status");
      const last = r.data
        ? (
            await db
              .from(deliveries)
              .select("created_at,status")
              .eq("device_id", id)
              .order("created_at", { ascending: false })
              .limit(1)
              .maybeSingle()
          ).data
        : null;
      return json({ active: r.data?.active === true, last });
    }
    if (p.op === "disable") {
      const r = await db
        .from(devices)
        .update({ active: false })
        .eq("id", id)
        .eq("user_id", user.id);
      if (r.error) throw Error("disable");
      return json({ ok: true });
    }
    if (p.op === "test") {
      if (!vapid) return json({ error: "Chưa cấu hình Web Push." }, 503);
      const now = new Date().toISOString(),
        before = new Date(Date.now() - 30000).toISOString();
      const r = await db
        .from(devices)
        .update({ last_test_at: now })
        .eq("id", id)
        .eq("user_id", user.id)
        .eq("active", true)
        .or("last_test_at.is.null,last_test_at.lt." + before)
        .select("subscription")
        .maybeSingle();
      if (r.error) throw Error("test");
      if (!r.data)
        return json({ error: "Thiết bị chưa bật hoặc hãy chờ 30 giây." }, 409);
      const status = await send(
        r.data.subscription,
        {
          title: "REM · Kiểm tra",
          body: "Thông báo trực tiếp từ REM đã tới thiết bị.",
          tag: "rem-test-" + Date.now(),
          url: "/team",
        },
        vapid,
        true,
      );
      if (status === "expired")
        await db
          .from(devices)
          .update({ active: false })
          .eq("id", id)
          .eq("user_id", user.id);
      return json({ status });
    }
    return json({ error: "Thao tác không hợp lệ." }, 400);
  } catch {
    return json(
      {
        error: "Chưa hoàn thành Web Push. Kiểm tra SQL, môi trường và kết nối.",
      },
      503,
    );
  }
}
