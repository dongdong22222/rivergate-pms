"use client";
import { useState } from "react";
import { db, type Access } from "./Access";
import type { Data } from "./page";
import { codeKey } from "./ImportRooms";
import { validate } from "./schedule";
const project = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "";
const button =
  "rounded-lg border border-teal-200 px-3 py-2 font-semibold text-teal-800 disabled:opacity-40";
type Snapshot = { revision: number; created_at: string; payload: Data };
function summary(v: Data) {
  return (
    v.rooms.length +
    " căn · " +
    v.hosts.length +
    " Host · " +
    (v.orders?.length || 0) +
    " đơn · " +
    (v.receipts?.length || 0) +
    " phiếu · " +
    Object.keys(v.books || {}).length +
    " tháng chi phí"
  );
}
function payload(v: Data) {
  const x = { ...v };
  delete x.sync;
  return x;
}
export function check(v: Data) {
  if (
    !v ||
    !Array.isArray(v.rooms) ||
    !v.rooms.length ||
    !Array.isArray(v.hosts) ||
    !Array.isArray(v.orders ?? []) ||
    !Array.isArray(v.receipts ?? [])
  )
    throw Error("Bản dữ liệu không hợp lệ.");
  const ids = new Set(v.rooms.map((r) => r.id));
  if (
    ids.size !== v.rooms.length ||
    v.orders?.some((b) => b.stays.some((t) => t.room && !ids.has(t.room)))
  )
    throw Error("Cần kiểm tra mã căn bị trùng hoặc thiếu.");
  const warning = validate(v.orders || [], v.rooms);
  if (warning) throw Error(warning);
}
export default function Sync({
  data,
  cloud,
  replace,
}: {
  data: Data;
  cloud: Access["cloud"];
  replace: (v: Data) => boolean;
}) {
  const [remote, setRemote] = useState<Snapshot | null | undefined>(),
    [busy, B] = useState(false),
    [msg, M] = useState(""),
    [backup, S] = useState<Data | null>(null);
  const ready = backup === data;
  const rev = data.sync?.rev || 0;
  const internal = data.rooms.filter(
    (r) => r.kind === "internal" && r.property === "RiverGate",
  );
  const matches =
    internal.length === cloud.length &&
    cloud.every((c) =>
      internal.some(
        (r) =>
          codeKey(r.code) === codeKey(c.code) &&
          r.type === c.room_type &&
          (r.maintenance ? "maintenance" : r.active ? "active" : "inactive") ===
            c.status,
      ),
    );
  const conflict = remote !== undefined && (remote?.revision || 0) !== rev;
  const other = data.sync && data.sync.project !== project;
  async function run(action: "read" | "push" | "pull") {
    if (busy) return;
    B(true);
    M("");
    try {
      const client = db();
      const latest = await client
        .from("rvg_snapshots")
        .select("revision,created_at,payload")
        .order("revision", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (latest.error)
        throw Error(
          "Không đọc được bản chung. Kiểm tra SQL V1.4.2, quyền Admin và kết nối.",
        );
      const r = latest.data as Snapshot | null;
      setRemote(r);
      if (action === "read") return;
      if (!ready || other) throw Error("Kiểm tra dự án và tải bản sao trước.");
      if ((r?.revision || 0) !== (remote?.revision || 0))
        throw Error("Bản chung vừa thay đổi. Đã dừng, hãy đối chiếu lại.");
      if (action === "pull") {
        if (!r) return;
        check(r.payload);
        if (
          !confirm(
            "Thay toàn bộ dữ liệu vận hành trên trình duyệt này bằng bản " +
              r.revision +
              "? Các thay đổi chưa gửi chỉ còn trong file sao lưu. Không tự gộp hai bản.",
          )
        )
          return;
        if (
          !replace({
            ...r.payload,
            sync: { rev: r.revision, dirty: false, project },
          })
        )
          throw Error("Không lưu được. Kiểm tra bộ nhớ hoặc tải lại trang.");
        M("Đã nhận bản " + r.revision + ".");
      } else {
        if (rev !== (r?.revision || 0))
          throw Error("Khác phiên bản. Không thể ghi đè.");
        if (!rev && !matches)
          throw Error("Danh mục chưa khớp. Kiểm tra bảng đối chiếu.");
        check(data);
        if (
          !confirm(
            "Đã kiểm tra file sao lưu? Gửi toàn bộ dữ liệu vận hành, kể cả chứng từ, lên Supabase cho các Admin của dự án?",
          )
        )
          return;
        const result = await client
          .from("rvg_snapshots")
          .insert({ revision: rev + 1, payload: payload(data) })
          .select("revision,created_at")
          .single();
        if (result.error || !result.data) {
          setRemote(undefined);
          throw Error(
            "Chưa xác nhận gửi thành công. Bấm Kiểm tra bản chung trước khi thử lại.",
          );
        }
        setRemote({ ...result.data, payload: payload(data) });
        if (
          !replace({ ...data, sync: { rev: rev + 1, dirty: false, project } })
        )
          throw Error(
            "Đã gửi nhưng máy chưa cập nhật. Tải lại trang rồi kiểm tra bản chung.",
          );
        M("Đã gửi bản " + (rev + 1) + " lên Supabase.");
      }
    } catch (e) {
      M(e instanceof Error ? e.message : "Không kết nối được.");
    } finally {
      B(false);
    }
  }
  return (
    <section className="mb-4 space-y-3 rounded-xl border border-teal-200 bg-white p-5 text-sm">
      <h2 className="font-semibold text-teal-900">Đồng bộ thủ công · Admin</h2>
      <p>
        Máy này · {rev ? "Bản " + rev : "Chưa liên kết"} · {summary(data)}
      </p>
      <p>
        {remote === undefined
          ? "Chưa kiểm tra Supabase"
          : remote
            ? "Bản chung " +
              remote.revision +
              " · " +
              new Date(remote.created_at).toLocaleString("vi-VN") +
              " · " +
              summary(remote.payload)
            : "Supabase chưa có bản vận hành."}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          className={button}
          disabled={busy}
          onClick={() => {
            const a = document.createElement("a");
            a.download = "RVG-" + Date.now() + ".json";
            a.href = URL.createObjectURL(
              new Blob([JSON.stringify(data)], { type: "application/json" }),
            );
            a.click();
            setTimeout(() => URL.revokeObjectURL(a.href), 30000);
            S(data);
            M(
              "Kiểm tra file JSON trong Downloads và cất riêng vì có thể chứa thông tin khách.",
            );
          }}
        >
          Tải bản sao JSON
        </button>
        <button className={button} disabled={busy} onClick={() => run("read")}>
          Kiểm tra bản chung
        </button>
        <button
          className={button}
          disabled={
            !!other ||
            busy ||
            !ready ||
            remote === undefined ||
            conflict ||
            (!rev && !matches) ||
            !!(rev && !data.sync?.dirty)
          }
          onClick={() => run("push")}
        >
          Gửi lên Supabase
        </button>
        <button
          className={button}
          disabled={
            !!other || busy || !ready || !remote || remote.revision <= rev
          }
          onClick={() => run("pull")}
        >
          Nhận bản chung
        </button>
      </div>
      {other && <p>Máy đã liên kết dự án khác. Kiểm tra cấu hình.</p>}
      {conflict && (
        <p className="text-amber-800">
          Hai máy khác phiên bản. Đã khóa gửi để tránh ghi đè. Nhận bản chung sẽ
          thay dữ liệu máy này, không gộp các thay đổi.
        </p>
      )}
      <p className="text-slate-600">
        Tải bản sao trước mỗi lần gửi hoặc nhận thủ công. Bản chung lưu riêng
        theo phiên bản, không ghi vào từng bảng nghiệp vụ. Chỉ nên sửa trên một
        máy tại một thời điểm.
      </p>
      <p role="status" className="font-medium text-teal-900">
        {busy ? "Đang kiểm tra…" : msg}
      </p>
    </section>
  );
}
