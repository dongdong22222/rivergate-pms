"use client";
import { createClient } from "@supabase/supabase-js";
import { useEffect, useState, type ReactNode } from "react";
import { codeKey } from "./ImportRooms";
type CloudRoom = { code: string; room_type: string; status: string };
export type Access = { name: string; cloud: CloudRoom[]; logout: () => void };
const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
const storageKey = "rvg-admin-auth-v141";
function connect() {
  if (
    !url ||
    !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) ||
    !key?.startsWith("sb_publishable_")
  )
    throw Error(
      "Kiểm tra URL và Publishable Key trong .env.local rồi khởi động lại npm run dev.",
    );
  return createClient(url, key, {
    auth: {
      storage: window.sessionStorage,
      storageKey,
      detectSessionInUrl: false,
      persistSession: true,
      autoRefreshToken: true,
    },
    global: {
      fetch: (input, opts) =>
        fetch(input, { ...opts, signal: AbortSignal.timeout(15000) }),
    },
  });
}
let instance: ReturnType<typeof connect> | undefined;
export function db() {
  return (instance ??= connect());
}
async function verify() {
  const client = db();
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user)
    throw Error("Không xác minh được phiên đăng nhập. Vui lòng đăng nhập lại.");
  const profile = await client
    .from("rvg_members")
    .select("display_name,role,enabled")
    .eq("user_id", user.id)
    .maybeSingle();
  if (profile.error)
    throw Error("Không đọc được rvg_members. Kiểm tra dự án và quyền đọc.");
  if (!profile.data?.enabled || profile.data.role !== "admin")
    throw Error("Tài khoản chưa có quyền Admin đang hoạt động.");
  const result = await client
    .from("rvg_rooms")
    .select("code,room_type,status")
    .is("host_id", null)
    .order("code");
  if (result.error || !result.data?.length)
    throw Error(
      "Chưa đọc được danh mục căn nội bộ. Kiểm tra rvg_rooms và quyền đọc.",
    );
  return {
    name: String(profile.data.display_name),
    cloud: result.data as CloudRoom[],
  };
}
export default function AccessGate({
  children,
}: {
  children: (a: Access) => ReactNode;
}) {
  const [access, set] = useState<Omit<Access, "logout"> | null>(null);
  const [busy, B] = useState(true),
    [error, X] = useState(""),
    [show, S] = useState(false);
  useEffect(() => {
    let alive = true;
    async function restore() {
      try {
        if (sessionStorage.getItem(storageKey)) {
          const a = await verify();
          if (alive) set(a);
        }
      } catch (e) {
        if (alive)
          X(e instanceof Error ? e.message : "Không thể kiểm tra phiên.");
      } finally {
        if (alive) B(false);
      }
    }
    void restore();
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (!access) return;
    const { data } = db().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") set(null);
    });
    return () => data.subscription.unsubscribe();
  }, [access]);
  async function logout() {
    set(null);
    B(true);
    X("");
    S(false);
    try {
      if (!instance) return;
      const { error } = await db().auth.signOut({ scope: "local" });
      if (error) throw error;
    } catch {
      X(
        "Đã đóng giao diện. Không xác nhận được việc thu hồi phiên trên máy chủ. Hãy đóng tab.",
      );
    } finally {
      sessionStorage.removeItem(storageKey);
      instance?.auth.stopAutoRefresh();
      instance = undefined;
      B(false);
    }
  }
  if (access) return children({ ...access, logout });
  return (
    <main className="grid min-h-screen place-items-center bg-[#ecf6f5] p-5 text-slate-800">
      <form
        className="w-full max-w-md overflow-hidden rounded-3xl border border-teal-100 bg-white shadow-xl"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const f = new FormData(e.currentTarget);
          B(true);
          X("");
          try {
            const result = await db().auth.signInWithPassword({
              email: String(f.get("email")).trim(),
              password: String(f.get("password")),
            });
            if (result.error)
              throw Error(
                result.error.code === "invalid_credentials"
                  ? "Email hoặc mật khẩu chưa đúng."
                  : "Không đăng nhập được. Kiểm tra kết nối, cấu hình và xác nhận email.",
              );
            const a = await verify();
            set(a);
          } catch (e) {
            await logout();
            X(e instanceof Error ? e.message : "Không thể kết nối Supabase.");
          } finally {
            B(false);
          }
        }}
      >
        <div className="bg-[#103f46] px-8 py-7 text-white">
          <div className="text-xs font-bold tracking-[.24em] text-teal-200">
            RIVERGATE PMS
          </div>
          <h1 className="mt-3 text-2xl font-semibold">Đăng nhập quản trị</h1>
        </div>
        <div className="space-y-5 p-8 text-sm">
          <label className="block font-medium">
            Email
            <input
              className="mt-2 block w-full rounded-lg border border-slate-300 p-3"
              name="email"
              autoComplete="username"
              type="email"
              required
            />
          </label>
          <label className="block font-medium">
            Mật khẩu
            <div className="mt-2 flex rounded-lg border border-slate-300">
              <input
                className="min-w-0 flex-1 p-3"
                name="password"
                autoComplete="current-password"
                type={show ? "text" : "password"}
                required
              />
              <button
                type="button"
                className="px-3 text-teal-800"
                onClick={() => S(!show)}
              >
                {show ? "Ẩn" : "Hiện"}
              </button>
            </div>
          </label>
          {error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )}
          <button
            className="w-full rounded-xl bg-teal-700 p-3 font-semibold text-white disabled:opacity-50"
            disabled={busy}
          >
            {busy ? "Đang kiểm tra…" : "Đăng nhập"}
          </button>
          <p className="text-xs text-slate-500">
            V1.4.1 · Supabase xác thực và đọc danh mục. Dữ liệu vận hành vẫn lưu
            trên trình duyệt này.
          </p>
        </div>
      </form>
    </main>
  );
}
export function Compare({
  cloud,
  local,
}: {
  cloud: CloudRoom[];
  local: {
    code: string;
    type: string;
    active: boolean;
    maintenance?: boolean;
  }[];
}) {
  const rows = cloud.map((r) => {
    const l = local.find((x) => codeKey(x.code) === codeKey(r.code));
    const status = l?.maintenance
      ? "maintenance"
      : l?.active
        ? "active"
        : "inactive";
    return {
      code: r.code,
      type: r.room_type,
      msg: !l
        ? "Chưa có trên máy"
        : [
            l.type !== r.room_type ? "Máy lưu " + l.type : "",
            status !== r.status ? "Khác trạng thái" : "",
          ]
            .filter(Boolean)
            .join(" · "),
    };
  });
  const extra = local
    .filter((l) => !cloud.some((r) => codeKey(r.code) === codeKey(l.code)))
    .map((l) => ({ code: l.code, type: l.type, msg: "Chỉ có trên máy" }));
  const differences = [...rows.filter((r) => r.msg), ...extra];
  return (
    <section className="mb-4 rounded-xl border border-teal-200 bg-white p-5 text-sm">
      <h2 className="font-semibold text-teal-900">
        Supabase · {cloud.length} căn nội bộ · Chỉ đọc
      </h2>
      <p className="mt-2">
        {["Studio", "Studio sofa", "2PN", "3PN"]
          .map(
            (type) => type + " · " + rows.filter((r) => r.type === type).length,
          )
          .join("　")}
      </p>
      <p className="mt-2 text-slate-600">
        Danh mục trên máy có {local.length} căn. Lịch, phiếu thu và chi phí chỉ
        theo bản đồng bộ riêng.
      </p>
      <details className="mt-2">
        <summary className="cursor-pointer font-medium text-teal-800">
          {differences.length
            ? differences.length + " mã cần đối chiếu"
            : "Mã, loại và trạng thái khớp · Xem danh sách"}
        </summary>
        <div className="mt-2 grid max-h-56 gap-2 overflow-auto sm:grid-cols-2">
          {(differences.length ? differences : rows).map((r) => (
            <div key={r.code}>
              {r.code} · {r.type} {r.msg && " — " + r.msg}
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
