"use client";

import { useEffect, useState } from "react";

import Monthly, { type Books } from "./Monthly";
import { LeaseFields, balance, type Lease } from "./Lease";

import Planner from "./Planner";
import { active, type Order } from "./schedule";
import ImportRooms, { codeKey } from "./ImportRooms";
import Cash, { pending, type Receipt } from "./Cash";
import AccessGate, { Compare, type Access } from "./Access";
type Host = { id: string; name: string; phone: string; note: string };
type Room = {
  lease?: Lease;
  maintenance?: boolean;
  id: string;
  code: string;
  type: string;
  property: string;
  kind: "internal" | "external";
  hostId: string;
  monthlyRent: number;
  active: boolean;
  note: string;
};
import AutoSync from "./AutoSync";
import Sync from "./Sync";
export type Data = {
  sync?: { rev: number; dirty: boolean; project: string };
  receipts?: Receipt[];
  accounts?: string[];
  orders?: Order[];
  books?: Books;
  hosts: Host[];
  rooms: Room[];
};
type View =
  | "cash"
  | "review"
  | "plan"
  | "monthly"
  | "overview"
  | "rooms"
  | "hosts"
  | "external";
const storageKey = "rivergate-pms-v11-catalog";
const initial: Data = { hosts: [], rooms: [] };

const types = ["Studio", "Studio sofa", "2PN", "3PN"];
const money = (n: number) => n.toLocaleString("vi-VN") + " đ";
const uid = () => crypto.randomUUID();
const field =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-teal-500";
const btn =
  "rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50";
const secondary =
  "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50";
const blankHost = (): Host => ({ id: "", name: "", phone: "", note: "" });
const blankRoom = (kind: Room["kind"]): Room => ({
  id: "",
  code: "",
  type: "Studio",
  property: "RiverGate",
  kind,
  hostId: "",
  monthlyRent: 0,
  active: true,
  note: "",
});

export default function Home() {
  return <AccessGate>{(a) => <Dashboard {...a} />}</AccessGate>;
}
function Dashboard({ name, cloud, logout }: Access) {
  const [auto, setAuto] = useState(false);
  const [state, report] = useState("");
  const [halt, stop] = useState("");
  const [data, setData] = useState<Data>(initial);
  const [ready, setReady] = useState(false);
  const [view, setView] = useState<View>("overview");
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [room, setRoom] = useState<Room | null>(null);
  const [host, setHost] = useState<Host | null>(null);
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed.rooms) || !Array.isArray(parsed.hosts))
          throw new Error("invalid data");
        setData(parsed);
      }
    } catch {
      setStorageError(
        "Không đọc được dữ liệu cũ. Tạm khóa ghi để tránh mất dữ liệu.",
      );
    }
    setReady(true);
  }, []);

  function save(next: Data, message: string, fromSync = false) {
    if (!ready || storageError) return false;
    try {
      const raw = localStorage.getItem(storageKey);
      if (
        JSON.stringify(raw ? JSON.parse(raw) : initial) !== JSON.stringify(data)
      ) {
        setStorageError(
          "Dữ liệu đã đổi ở tab khác. Tải lại trang trước khi sửa.",
        );
        return false;
      }
      if (!fromSync && next.sync)
        next = { ...next, sync: { ...next.sync, dirty: true } };
      localStorage.setItem(storageKey, JSON.stringify(next));
      setData(next);
      setNotice(message);
      return true;
    } catch {
      setStorageError(
        "Không thể lưu dữ liệu trên trình duyệt. Thay đổi chưa được ghi.",
      );
      return false;
    }
  }

  function navigate(next: View) {
    setView(next);
    setQuery("");
    setTypeFilter("all");
    setRoom(null);
    setHost(null);
    setError("");
    setNotice("");
  }

  function saveHost() {
    if (!host) return;
    const name = host.name.trim();
    if (!name) {
      setError("Vui lòng nhập tên Host.");
      return;
    }
    const item = {
      ...host,
      name,
      phone: host.phone.trim(),
      id: host.id || uid(),
    };
    const hosts = host.id
      ? data.hosts.map((h) => (h.id === item.id ? item : h))
      : [...data.hosts, item];
    if (save({ ...data, hosts }, "Đã lưu Host.")) {
      setHost(null);
      setError("");
    }
  }

  function saveRoom() {
    if (!room) return;
    if (room.property !== "RiverGate" || !types.includes(room.type)) {
      setError("Hãy chọn một trong bốn loại căn RiverGate.");
      return;
    }
    const l = room.lease;
    if (l?.start && l.end && l.start > l.end) {
      setError("Ngày kết thúc phải từ ngày bắt đầu trở đi.");
      return;
    }
    if (balance(l) < 0) {
      setError("Tiền hoàn vượt quá tiền cọc.");
      return;
    }
    const code = room.code.trim().toUpperCase();
    if (!code) {
      setError("Vui lòng nhập mã căn.");
      return;
    }
    if (
      data.rooms.some(
        (r) =>
          r.id !== room.id &&
          r.property === room.property &&
          codeKey(r.code) === codeKey(code),
      )
    ) {
      setError("Mã căn đã tồn tại trong cơ sở này.");
      return;
    }
    if (
      room.kind === "external" &&
      !data.hosts.some((h) => h.id === room.hostId)
    ) {
      setError("Vui lòng chọn Host đối tác.");
      return;
    }
    if (!Number.isSafeInteger(room.monthlyRent) || room.monthlyRent < 0) {
      setError("Tiền thuê tháng phải là số nguyên không âm.");
      return;
    }
    const item = {
      ...room,
      code,
      id: room.id || uid(),
      monthlyRent: room.kind === "external" ? 0 : room.monthlyRent,
      hostId: room.kind === "internal" ? "" : room.hostId,
    };
    const old = data.rooms.find((r) => r.id === room.id);
    if (
      old &&
      data.orders?.some(
        (b) => active(b) && b.stays.some((s) => s.room === old.id),
      ) &&
      (old.type !== room.type || old.hostId !== room.hostId || !room.active)
    ) {
      setError(
        "Căn đã có booking. Giữ nguyên loại căn, Host và trạng thái hoạt động.",
      );
      return;
    }
    const rooms = room.id
      ? data.rooms.map((r) => (r.id === item.id ? item : r))
      : [...data.rooms, item];
    if (save({ ...data, rooms }, "Đã lưu căn hộ.")) {
      setRoom(null);
      setTypeFilter("all");
      setQuery("");
      setError("");
    }
  }

  const rivergate = data.rooms.filter((r) => r.property === "RiverGate");
  const internal = rivergate.filter((r) => r.kind === "internal");
  const external = rivergate.filter((r) => r.kind === "external");
  const hostName = (id: string) =>
    data.hosts.find((h) => h.id === id)?.name || "—";
  const q = query.trim().toLocaleLowerCase("vi");
  const visibleRooms = (view === "external" ? external : internal).filter(
    (r) =>
      (typeFilter === "all" || r.type === typeFilter) &&
      [r.code, r.type, r.property, hostName(r.hostId), r.note]
        .join(" ")
        .toLocaleLowerCase("vi")
        .includes(q),
  );
  const visibleHosts = data.hosts.filter((h) =>
    [h.name, h.phone, h.note].join(" ").toLocaleLowerCase("vi").includes(q),
  );
  const [selected, selectOrder] = useState("");
  const receipts = data.receipts || [];
  const menus: { key: View; label: string; icon: string }[] = [
    { key: "plan", label: "Xếp lịch", icon: "▤" },
    { key: "cash", label: "Thu tiền khách", icon: "₫" },
    {
      key: "review",
      label:
        "Kế toán duyệt · " +
        receipts.filter((r) => r.status === "Chờ duyệt").length,
      icon: "✓",
    },
    { key: "monthly", label: "Chi phí tháng", icon: "▦" },
    { key: "overview", label: "Tổng quan", icon: "◫" },
    { key: "rooms", label: "Căn hộ nội bộ", icon: "⌂" },
    { key: "hosts", label: "Host & Đối tác", icon: "♧" },
    { key: "external", label: "Căn hộ thuê ngoài", icon: "▤" },
  ];
  const [collapsed, collapse] = useState(false);
  const heading = menus.find((m) => m.key === view)?.label;
  const disabled = !ready || !!storageError;

  return (
    <main className="min-h-screen bg-[#f3f8f8] text-slate-800 md:flex">
      <aside
        hidden={collapsed}
        className="bg-[#103f46] p-5 text-white md:overflow-auto md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0"
      >
        <div className="text-2xl font-bold tracking-tight">RIVERGATE</div>
        <p className="text-xs text-teal-200">Property Management System</p>
        <nav className="mt-7 space-y-1">
          <p className="mb-2 text-xs font-semibold text-teal-200">QUẢN LÝ</p>
          {menus.map((m) => (
            <button
              key={m.key}
              onClick={() => {
                selectOrder("");
                navigate(m.key);
              }}
              className={
                "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm " +
                (view === m.key
                  ? "bg-teal-600 font-semibold"
                  : "hover:bg-white/10")
              }
            >
              <span aria-hidden="true">{m.icon}</span>
              {m.label}
            </button>
          ))}
          <p className="mb-2 mt-7 text-xs font-semibold text-teal-200">
            SẮP PHÁT TRIỂN
          </p>
          {["Thu chi", "Đối chiếu & Chốt ca", "Báo cáo"].map((s) => (
            <div key={s} className="px-3 py-2 text-sm text-teal-100/60">
              {s}
            </div>
          ))}
        </nav>
        <p className="mt-8 text-xs text-teal-200">V1.4.3 · {name} · Admin</p>
      </aside>

      <section
        className={
          "min-w-0 flex-1 " +
          (view === "plan" ? "schedule-shell" : "p-4 md:p-8")
        }
      >
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              className="navtoggle"
              aria-expanded={!collapsed}
              onClick={() => collapse(!collapsed)}
            >
              {collapsed ? "☰ Menu" : "‹ Thu menu"}
            </button>
            <div>
              <h1 className="text-2xl font-bold md:text-3xl">{heading}</h1>
              <p className="mt-1 text-sm text-slate-500">
                RiverGate Residence · Quận 4
              </p>
            </div>
          </div>
          <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs text-amber-800">
            {auto ? "Tự gửi · " : halt ? "Tạm dừng · " : ""}
            {data.sync
              ? "Bản " +
                data.sync.rev +
                (data.sync.dirty ? " · Chưa gửi" : " · Trên máy")
              : "Lưu trên máy"}
          </span>
          <button className="navtoggle" onClick={logout}>
            Đăng xuất
          </button>
        </header>
        {storageError && (
          <p
            role="alert"
            className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800"
          >
            {storageError}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"
          >
            {notice}
          </p>
        )}
        {auto && !storageError && (
          <AutoSync
            data={data}
            ack={(v) => save(v, "", true)}
            report={report}
            stop={(s) => {
              setAuto(false);
              stop(s);
            }}
          />
        )}
        {halt && (
          <p
            role="alert"
            className="rounded-lg bg-amber-100 p-2 text-sm text-amber-900"
          >
            Tự gửi đã dừng. {halt}{" "}
            {view !== "overview" && "Vào Tổng quan để đối chiếu."}
          </p>
        )}
        {!ready ? (
          <p>Đang tải danh mục...</p>
        ) : view === "cash" || view === "review" ? (
          <Cash
            key={view}
            initial={selected}
            review={view === "review"}
            orders={data.orders || []}
            rows={receipts}
            accounts={data.accounts || []}
            write={(receipts, orders, accounts, msg) =>
              save({ ...data, receipts, orders, accounts }, msg)
            }
          />
        ) : view === "plan" ? (
          <Planner
            pendingFor={(id) => pending(receipts, id)}
            collect={(id) => {
              selectOrder(id);
              collapse(false);
              navigate("cash");
            }}
            rooms={rivergate}
            hosts={data.hosts}
            orders={data.orders || []}
            commit={(orders) => save({ ...data, orders }, "")}
          />
        ) : view === "monthly" ? (
          <Monthly
            rooms={internal}
            books={data.books || {}}
            commit={(books) => save({ ...data, books }, "")}
          />
        ) : view === "overview" ? (
          <>
            {data.sync && !storageError && (
              <section className="mb-4 rounded-xl border border-teal-200 bg-white p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong>
                    Đồng bộ Admin · {auto ? "Đang bật" : "Đang tắt"}
                  </strong>
                  <button
                    className={btn}
                    disabled={auto && state.startsWith("Đang gửi")}
                    onClick={() => {
                      if (auto) {
                        setAuto(false);
                        report("");
                        return;
                      }
                      if (
                        !confirm(
                          "Bật cho phiên này? Sau 8 giây ngừng sửa, toàn bộ bản vận hành gồm chứng từ sẽ được lưu thành phiên bản mới cho các Admin. Chỉ dùng một máy để sửa. Không tự nhận bản khác.",
                        )
                      )
                        return;
                      stop("");
                      report("Đang kiểm tra…");
                      setAuto(true);
                    }}
                  >
                    {auto ? "Tắt tự gửi" : "Bật tự gửi"}
                  </button>
                </div>
                <p className="mt-2 text-slate-600">
                  Kiểm tra phiên bản mỗi 30 giây. Tự gửi sau 8 giây ngừng sửa.
                  Tắt để tải bản sao hoặc nhận thủ công.
                </p>
                {auto && (
                  <p role="status" className="mt-2 text-teal-800">
                    {state}
                  </p>
                )}
              </section>
            )}
            {!storageError && !auto && (
              <Sync
                data={data}
                cloud={cloud}
                replace={(v) => save(v, "", true)}
              />
            )}
            <Compare cloud={cloud} local={internal} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  label: "Căn nội bộ",
                  value: internal.length,
                  sub:
                    internal.filter((r) => r.active).length + " đang hoạt động",
                  target: "rooms",
                },
                {
                  label: "Căn thuê ngoài",
                  value: external.length,
                  sub: "Không tính vào quỹ căn nội bộ",
                  target: "external",
                },
                {
                  label: "Host đối tác",
                  value: data.hosts.length,
                  sub: "Danh bạ đối tác",
                  target: "hosts",
                },
                {
                  label: "Tiền thuê nội bộ / tháng",
                  value: money(
                    internal
                      .filter((r) => r.active)
                      .reduce((sum, r) => sum + r.monthlyRent, 0),
                  ),
                  sub: "Căn đang hoạt động",
                  target: "rooms",
                },
              ].map((k) => (
                <button
                  key={k.label}
                  onClick={() => navigate(k.target as View)}
                  className="rounded-xl border border-teal-100 bg-white p-5 text-left shadow-sm hover:border-teal-400"
                >
                  <p className="text-sm text-slate-500">{k.label}</p>
                  <p className="mt-3 break-words text-2xl font-bold text-teal-800">
                    {k.value}
                  </p>
                  <p className="mt-2 text-xs text-slate-500">{k.sub}</p>
                </button>
              ))}
            </div>
            <div className="mt-6 rounded-xl border border-teal-100 bg-white p-6">
              <h2 className="font-semibold">Bắt đầu thiết lập</h2>
              <ul className="mt-4 space-y-3 text-sm text-slate-600">
                <li>
                  1. Thêm căn hộ nội bộ đang quản lý.{" "}
                  <button
                    className="text-teal-700 underline"
                    onClick={() => navigate("rooms")}
                  >
                    Mở danh mục
                  </button>
                </li>
                <li>
                  2. Thêm Host đối tác.{" "}
                  <button
                    className="text-teal-700 underline"
                    onClick={() => navigate("hosts")}
                  >
                    Mở danh bạ
                  </button>
                </li>
                <li>
                  3. Liên kết căn thuê ngoài với Host.{" "}
                  <button
                    className="text-teal-700 underline"
                    onClick={() => navigate("external")}
                  >
                    Mở danh sách
                  </button>
                </li>
              </ul>
              <p className="mt-5 text-xs text-slate-500">
                Bản thử nghiệm chỉ dành cho Admin. Không nhập thông tin khách
                hay tài khoản ngân hàng thật trong bản này.
              </p>
            </div>
          </>
        ) : (
          <>
            {view === "rooms" && !disabled && (
              <ImportRooms
                existing={rivergate}
                submit={(items) => {
                  const created = items.map(({ code, type }) => ({
                    ...blankRoom("internal"),
                    id: uid(),
                    code,
                    type,
                    lease: {
                      block: code[0],
                      floor: String(Number(code.slice(1).split(".")[0])),
                    },
                  }));
                  const ok = save(
                    { ...data, rooms: [...data.rooms, ...created] },
                    "Đã thêm " + created.length + " căn nội bộ.",
                  );
                  if (ok) {
                    setQuery("");
                    setTypeFilter("all");
                  }
                  return ok;
                }}
              />
            )}
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-teal-100 bg-white p-4">
              <input
                className={field + " max-w-xs"}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  view === "hosts"
                    ? "Tìm tên, điện thoại Host"
                    : "Tìm mã căn, loại căn, Host"
                }
                aria-label="Tìm kiếm"
              />
              {view !== "hosts" && (
                <select
                  className={field + " max-w-48"}
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  aria-label="Loại căn"
                >
                  <option value="all">Tất cả loại căn</option>
                  {types.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              )}
              <button
                disabled={disabled}
                className={btn + " ml-auto"}
                onClick={() => {
                  setError("");
                  setNotice("");
                  if (view === "hosts") setHost(blankHost());
                  else
                    setRoom(
                      blankRoom(view === "external" ? "external" : "internal"),
                    );
                }}
              >
                + {view === "hosts" ? "Thêm Host" : "Thêm căn hộ"}
              </button>
            </div>
            <div className="overflow-x-auto rounded-xl border border-teal-100 bg-white">
              {view === "hosts" ? (
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500">
                    <tr>
                      {[
                        "Tên Host",
                        "Điện thoại",
                        "Số căn",
                        "Ghi chú",
                        "Thao tác",
                      ].map((t) => (
                        <th key={t} className="px-4 py-3">
                          {t}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleHosts.map((h) => (
                      <tr key={h.id} className="border-t border-slate-100">
                        <td className="px-4 py-3 font-semibold">{h.name}</td>
                        <td className="px-4 py-3">{h.phone || "—"}</td>
                        <td className="px-4 py-3">
                          {external.filter((r) => r.hostId === h.id).length}
                        </td>
                        <td className="px-4 py-3">{h.note || "—"}</td>
                        <td className="px-4 py-3">
                          <button
                            disabled={disabled}
                            className={secondary}
                            onClick={() => {
                              setHost({ ...h });
                              setError("");
                            }}
                          >
                            Sửa
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500">
                    <tr>
                      {[
                        "Mã căn",
                        "Loại căn",
                        view === "external" ? "Host" : "Tiền thuê / tháng",
                        "Trạng thái",
                        "Ghi chú",
                        "Thao tác",
                      ].map((t) => (
                        <th key={t} className="whitespace-nowrap px-4 py-3">
                          {t}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRooms.map((r) => (
                      <tr key={r.id} className="border-t border-slate-100">
                        <td className="px-4 py-3 font-semibold">
                          {r.code}
                          {r.kind === "internal" && (
                            <div className="text-xs font-normal text-slate-500">
                              {r.lease?.owner} · Cọc còn{" "}
                              {money(balance(r.lease))}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {types.includes(r.type)
                            ? r.type
                            : "Cần chọn lại loại căn"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {r.kind === "external"
                            ? hostName(r.hostId)
                            : money(r.monthlyRent)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={
                              "whitespace-nowrap rounded-full px-2 py-1 text-xs " +
                              (r.active
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-600")
                            }
                          >
                            {r.maintenance
                              ? "Bảo trì"
                              : r.active
                                ? "Hoạt động"
                                : "Ngừng"}
                          </span>
                        </td>
                        <td className="px-4 py-3">{r.note || "—"}</td>
                        <td className="px-4 py-3">
                          <button
                            disabled={disabled}
                            className={secondary}
                            onClick={() => {
                              setRoom({ ...r });
                              setError("");
                            }}
                          >
                            Sửa
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {(view === "hosts"
                ? visibleHosts.length
                : visibleRooms.length) === 0 && (
                <p className="p-10 text-center text-sm text-slate-500">
                  Chưa có dữ liệu phù hợp. Hãy thêm mới hoặc đổi bộ lọc.
                </p>
              )}
            </div>
          </>
        )}
      </section>
      {(room || host) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4">
          <form
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onSubmit={(e) => {
              e.preventDefault();
              if (host) saveHost();
              else saveRoom();
            }}
          >
            <h2 className="mb-5 text-xl font-bold">
              {host
                ? host.id
                  ? "Sửa Host"
                  : "Thêm Host"
                : room?.id
                  ? "Sửa căn hộ"
                  : "Thêm căn hộ"}
            </h2>
            <div className="space-y-3">
              {host && (
                <>
                  <label className="block text-sm font-medium">
                    Tên Host
                    <input
                      required
                      className={field}
                      value={host.name}
                      onChange={(e) =>
                        setHost({ ...host, name: e.target.value })
                      }
                    />
                  </label>
                  <label className="block text-sm font-medium">
                    Điện thoại thử nghiệm
                    <input
                      className={field}
                      value={host.phone}
                      onChange={(e) =>
                        setHost({ ...host, phone: e.target.value })
                      }
                    />
                  </label>
                  <label className="block text-sm font-medium">
                    Ghi chú
                    <textarea
                      className={field}
                      value={host.note}
                      onChange={(e) =>
                        setHost({ ...host, note: e.target.value })
                      }
                    />
                  </label>
                </>
              )}
              {room && (
                <>
                  <label className="block text-sm font-medium">
                    Mã căn
                    <input
                      className={field}
                      required
                      placeholder="VD: A4.08"
                      value={room.code}
                      onChange={(e) =>
                        setRoom({ ...room, code: e.target.value })
                      }
                    />
                  </label>
                  <div className="grid gap-3">
                    <label className="block text-sm font-medium">
                      Loại căn
                      <select
                        required
                        className={field}
                        value={types.includes(room.type) ? room.type : ""}
                        onChange={(e) =>
                          setRoom({ ...room, type: e.target.value })
                        }
                      >
                        {!types.includes(room.type) && (
                          <option value="" disabled>
                            Chọn lại loại căn
                          </option>
                        )}
                        {types.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  {room.kind === "internal" ? (
                    <label className="block text-sm font-medium">
                      Tiền thuê tháng (VNĐ)
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className={field}
                        value={room.monthlyRent}
                        onChange={(e) =>
                          setRoom({
                            ...room,
                            monthlyRent: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  ) : (
                    <label className="block text-sm font-medium">
                      Host đối tác
                      <select
                        required
                        className={field}
                        value={room.hostId}
                        onChange={(e) =>
                          setRoom({ ...room, hostId: e.target.value })
                        }
                      >
                        <option value="">Chọn Host</option>
                        {data.hosts.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name}
                          </option>
                        ))}
                      </select>
                      {!data.hosts.length && (
                        <button
                          type="button"
                          className="mt-2 text-sm text-teal-700 underline"
                          onClick={() => {
                            navigate("hosts");
                            setHost(blankHost());
                          }}
                        >
                          Thêm Host trước
                        </button>
                      )}
                      <p className="mt-1 text-xs text-slate-500">
                        Giá thuê ngoài sẽ ghi theo từng booking ở phiên bản sau.
                      </p>
                    </label>
                  )}
                  {room.kind === "internal" && (
                    <LeaseFields
                      value={room.lease}
                      change={(lease) => setRoom({ ...room, lease })}
                    />
                  )}
                  <label className="block text-sm font-medium">
                    Trạng thái
                    <select
                      className={field}
                      value={
                        room.maintenance ? "fix" : room.active ? "yes" : "no"
                      }
                      onChange={(e) =>
                        setRoom({
                          ...room,
                          active: e.target.value === "yes",
                          maintenance: e.target.value === "fix",
                        })
                      }
                    >
                      <option value="yes">Đang hoạt động</option>
                      <option value="fix">Bảo trì</option>
                      <option value="no">Ngừng hoạt động</option>
                    </select>
                  </label>
                  <label className="block text-sm font-medium">
                    Ghi chú
                    <textarea
                      className={field}
                      value={room.note}
                      onChange={(e) =>
                        setRoom({ ...room, note: e.target.value })
                      }
                    />
                  </label>
                </>
              )}
            </div>
            {(error || storageError) && (
              <p role="alert" className="mt-3 text-sm text-red-700">
                {error || storageError}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                className={secondary}
                onClick={() => {
                  setRoom(null);
                  setHost(null);
                  setError("");
                }}
              >
                Hủy
              </button>
              <button type="submit" className={btn} disabled={disabled}>
                Lưu
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
