import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual, createHash } from "node:crypto";
import { clock, notices, morning, type Notice } from "../../team/alerts/rules";
import { unpack } from "../../team/alerts/unpack";
import { vnDay, dateLabel } from "../../team/ledger";

function reply(value: unknown, status = 200) {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
// Never return the board, guest names, bank details, notes or contact information.
function critical(n: Notice) {
  const id = createHash("sha256").update(n.id).digest("hex").slice(0, 24);
  let summary = n.title;
  if (n.id.startsWith("short:")) summary += " · " + n.text;
  else if (n.id.startsWith("overlap:")) summary = "Trùng lịch";
  else if (n.id.startsWith("rent:"))
    summary =
      "Quá hạn tiền thuê" +
      (/^([AB]\d{1,3}\.\d{1,3}) · /.test(n.title)
        ? " · " + n.title.split(" · ")[0]
        : "");
  else if (n.order && /^RG\d{1,12}$/.test(n.order)) summary += " · " + n.order;
  return {
    id,
    text: summary + (n.id.startsWith("short:") ? "" : " · " + dateLabel(n.day)),
  };
}
export async function POST(req: Request) {
  const key = process.env.REM_MAIL_SECRET;
  if (!key || !/^[0-9a-f]{64}$/.test(key))
    return reply({ error: "disabled" }, 503);
  const input = Buffer.from(req.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + key);
  if (input.length !== expected.length || !timingSafeEqual(input, expected))
    return reply({ error: "unauthorized" }, 401);
  try {
    const config = await req.json();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
      secret = process.env.SUPABASE_SECRET_KEY;
    if (!url || !secret) throw Error();
    const db = createClient(url, secret, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    const now = new Date(),
      day = vnDay(now.toISOString()),
      time = clock(now);
    const report =
      config.preview === true || (time >= "08:00" && config.sent !== day);
    // Urgent rules change on writes or Vietnam midnight. Check the revision first.
    if (!report && config.day === day && Number.isSafeInteger(config.rev)) {
      const { data, error } = await db
        .from("rvg_team_log")
        .select("rev")
        .order("rev", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!error && data?.rev && data.rev === config.rev)
        return reply({ unchanged: true });
    }
    const { data, error } = await db.rpc("rvg_team_read");
    if (error || !data?.rev || !Array.isArray(data.rows)) throw Error();
    const b = unpack(data.rows);
    const items = notices(
      b,
      {
        user_id: "",
        display_name: "",
        role: "admin",
        enabled: true,
        permissions: [],
      },
      day,
      time,
    );
    return reply({
      rev: data.rev,
      day,
      urgent: items.filter((a) => a.level === 0).map(critical),
      report: report ? morning(b, day, items) : "",
    });
  } catch {
    return reply({ error: "unavailable" }, 503);
  }
}
