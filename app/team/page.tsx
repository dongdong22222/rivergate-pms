"use client";
import { useEffect, useState, useRef } from "react";
import { db } from "../Access";
import { kinds } from "../schedule";
import Planner from "./TeamPlanner";
import Finance from "./Finance";
import { pending, waiting } from "./ledger";

import Monthly, { type Books } from "../Monthly";
import { labels, roles, defaults, type State, type Member } from "./model";
import "./team.css";
type Send = (p: Record<string, unknown>) => Promise<boolean>;
async function request(p: Record<string, unknown>) {
  const token = (await db().auth.getSession()).data.session?.access_token;
  if (!token) throw Error("Vui lòng đăng nhập.");
  const res = await fetch("/api/team", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(p),
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Kiểm tra kết nối.");
  return data;
}
function Members({ list, send }: { list: Member[]; send: Send }) {
  const [m, set] = useState<Member>({
    display_name: "",
    role: "staff",
    user_id: "",
    permissions: defaults.staff,
    enabled: true,
  });
  const [link, L] = useState(false);
  return (
    <div className="tmcols">
      <section className="box">
        <h2>Nhân sự · {list.length}</h2>
        {list.map((x) => (
          <button
            className="person"
            key={x.user_id}
            disabled={x.role === "admin"}
            onClick={() => set(x)}
          >
            {x.display_name} · {roles[x.role]}{" "}
            <b>{x.enabled ? "Đang mở" : "Đã khóa"}</b>
          </button>
        ))}
        <button
          onClick={() => {
            L(false);
            set({
              display_name: "",
              role: "staff",
              user_id: "",
              permissions: defaults.staff,
              enabled: true,
            });
          }}
        >
          ＋ Thêm tài khoản
        </button>
      </section>
      <form
        className="box"
        key={m.user_id}
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (
            !m.user_id &&
            !link &&
            !confirm(
              "Bạn đã xác minh email này thuộc nhân viên? Tài khoản được kích hoạt ngay.",
            )
          )
            return;
          send({
            op: "member",
            name: m.display_name,
            role: m.role,
            rights: m.permissions,
            enabled: m.enabled,
            id: m.user_id || f.get("uid"),
            email: f.get("email"),
            password: f.get("pw"),
          });
        }}
      >
        <h2>{m.user_id ? "Cập nhật quyền" : "Tạo tài khoản"}</h2>
        {!m.user_id && (
          <>
            <label>
              <input type="checkbox" checked={link} onChange={() => L(!link)} />{" "}
              Đã có tài khoản Supabase Auth
            </label>
            {link ? (
              <input
                required
                name="uid"
                placeholder="UID từ Authentication → Users"
              />
            ) : (
              <>
                <input
                  required
                  type="email"
                  name="email"
                  autoComplete="off"
                  placeholder="Email đã xác minh"
                />
                <input
                  required
                  type="password"
                  autoComplete="new-password"
                  minLength={12}
                  name="pw"
                  placeholder="Mật khẩu từ 12 ký tự"
                />
              </>
            )}
          </>
        )}
        <input
          required
          value={m.display_name}
          placeholder="Họ tên"
          onChange={(e) => set({ ...m, display_name: e.target.value })}
        />
        <select
          value={m.role}
          onChange={(e) => {
            const role = e.target.value as Member["role"];
            set({ ...m, role, permissions: defaults[role] });
          }}
        >
          {(["staff", "ota", "accountant"] as const).map((k) => (
            <option key={k} value={k}>
              {roles[k]}
            </option>
          ))}
        </select>
        <p>
          Mọi thành viên đang mở đều xem được lịch, thông tin khách và giá bán.
          Đổi vai trò sẽ đặt lại quyền mặc định.
        </p>
        {Object.entries(labels).map(([k, label]) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={m.permissions.includes(k)}
              onChange={(e) =>
                set({
                  ...m,
                  permissions: e.target.checked
                    ? [...m.permissions, k]
                    : m.permissions.filter((x) => x !== k),
                })
              }
            />{" "}
            {label}
          </label>
        ))}
        <label>
          <input
            type="checkbox"
            checked={m.enabled}
            onChange={(e) => set({ ...m, enabled: e.target.checked })}
          />{" "}
          Cho phép truy cập PMS
        </label>
        <button className="go">Lưu tài khoản</button>
      </form>
    </div>
  );
}
function Hosts({ b, send }: { b: State["board"]; send: Send }) {
  const [id, I] = useState("");
  return (
    <div className="tmcols">
      <form
        className="box"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          send({
            op: "host",
            hostId: id,
            name: b.hosts.find((h) => h.id === id)?.name || f.get("name"),
            phone: f.get("phone"),
            code: f.get("code"),
            type: f.get("type"),
          });
        }}
      >
        <h2>Thêm căn thuê ngoài</h2>
        <select value={id} onChange={(e) => I(e.target.value)}>
          <option value="">＋ Host mới</option>
          {b.hosts.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name} · {h.phone}
            </option>
          ))}
        </select>
        {!id && (
          <>
            <input required name="name" placeholder="Tên Host" />
            <input name="phone" placeholder="Điện thoại" />
          </>
        )}
        <input required name="code" placeholder="Mã căn, ví dụ B18.05" />
        <select name="type">
          {kinds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button className="go">Thêm căn</button>
        <p>
          Trong Xếp lịch, mở đơn và chọn căn này để nhập tổng giá thuê cho từng
          chặng.
        </p>
      </form>
      <section className="box">
        <h2>Danh sách căn Host</h2>
        {b.rooms
          .filter((r) => r.kind === "external")
          .map((r) => (
            <p key={r.id}>
              {r.code} · {r.type} ·{" "}
              {b.hosts.find((h) => h.id === r.hostId)?.name}
            </p>
          ))}
      </section>
    </div>
  );
}
export default function Team() {
  const [compact, collapse] = useState(false);
  const [state, S] = useState<State | null>(null),
    [busy, B] = useState(true),
    [msg, M] = useState(""),
    [stale, X] = useState(false),
    [tab, T] = useState("Lịch"),
    [order, O] = useState(""),
    [draft, D] = useState<Books | null>(null),
    [epoch, E] = useState(0);
  const lock = useRef(false);
  async function load(p?: Record<string, unknown>, login?: FormData) {
    if (lock.current) return false;
    lock.current = true;
    B(true);
    M("");
    let saved = false;
    let committed = 0;
    try {
      if (login) {
        const { error } = await db().auth.signInWithPassword({
          email: String(login.get("email")).trim(),
          password: String(login.get("pw")),
        });
        if (error)
          throw Error("Không đăng nhập được. Kiểm tra email và mật khẩu.");
      }
      if (p) {
        committed = (
          await request({ ...p, postDay: state?.today, rev: state?.rev })
        ).rev;
        saved = true;
      }
      if (!p || p.op === "member") E((x) => x + 1);
      const next: State = await request({ op: "read" });
      if (!next.board.payments || !next.board.closings)
        throw Error(
          "Hãy cập nhật cả app/api/team/route.ts lên V1.6B rồi tải lại.",
        );
      if (saved && next.rev !== committed) E((x) => x + 1);
      S(next);
      X(false);
      D(null);
      if (saved)
        M(
          (p?.op === "spend" || p?.op === "collect"
            ? "Đã gửi kế toán · Chờ duyệt"
            : "Đã lưu") +
            " · Bản " +
            committed,
        );
      return true;
    } catch (e) {
      const err = e instanceof Error ? e.message : "Kiểm tra kết nối";
      if (saved || err.includes("vừa thay đổi")) X(true);
      M(
        (saved ? "Đã lưu, cần tải lại. " : p ? "Chưa xác nhận lưu. " : "") +
          err,
      );
      return false;
    } finally {
      lock.current = false;
      B(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (!state) return;
    let live = true;
    async function ping() {
      if (lock.current) return;
      try {
        const v = await request({ op: "ping" });
        if (!live || lock.current) return;
        if (JSON.stringify(v.me) !== JSON.stringify(state?.me)) {
          location.reload();
          return;
        }
        if (v.today !== state?.today) {
          M("Đã sang ngày mới theo giờ Việt Nam.");
          X(true);
        } else if (v.rev !== state?.rev) X(true);
      } catch {
        if (live && !lock.current) {
          S(null);
          M("Kiểm tra kết nối hoặc quyền đăng nhập.");
          T("Lịch");
          D(null);
        }
      }
    }
    const t = setInterval(ping, 15000);
    window.addEventListener("focus", ping);
    return () => {
      live = false;
      clearInterval(t);
      window.removeEventListener("focus", ping);
    };
  }, [state]);
  const send: Send = async (p) => {
    if (draft && p.op !== "expenses") {
      M("Lưu chi phí tháng trước khi tiếp tục.");
      return false;
    }
    if (stale || lock.current) return false;
    return load(p);
  };
  const logout = async () => {
    await db().auth.signOut({ scope: "local" });
    location.reload();
  };
  if (!state)
    return (
      <main className="tm login">
        <form
          className="box"
          onSubmit={(e) => {
            e.preventDefault();
            void load(undefined, new FormData(e.currentTarget));
          }}
        >
          <h2>RiverGate · Làm việc nhóm</h2>
          <p>{busy ? "Đang kết nối…" : msg}</p>
          <input required name="email" type="email" placeholder="Email" />
          <input required name="pw" type="password" placeholder="Mật khẩu" />
          <button className="go" disabled={busy}>
            Đăng nhập
          </button>
        </form>
      </main>
    );
  const { me, board: b, rev } = state,
    admin = me.role === "admin",
    can = (k: string) => admin || me.permissions.includes(k);
  const tabs = [
    "Lịch",
    can("host") && "Host",
    can("collect") && "Thu tiền",
    can("collect") && "Phiếu chi",
    can("approve") && "Duyệt",
    can("approve") && "Sổ quỹ",
    can("expenses") && "Chi phí",
    admin && "Nhân sự",
    can("audit") && "Nhật ký",
  ];
  return (
    <main
      className={
        rev && tab === "Lịch"
          ? "tm calendar" + (compact ? " collapsed" : "")
          : ["Thu tiền", "Phiếu chi", "Duyệt", "Sổ quỹ"].includes(tab)
            ? "tm moneyPage"
            : "tm"
      }
    >
      <header>
        {rev > 0 && tab === "Lịch" && (
          <button
            className="toggle"
            title={compact ? "Mở menu" : "Thu menu"}
            aria-label={compact ? "Mở menu" : "Thu menu"}
            aria-expanded={!compact}
            onClick={() => collapse(!compact)}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <path d="M1 4h16M1 9h16M1 14h16" />
            </svg>
          </button>
        )}
        <strong>
          <svg width="25" height="24" viewBox="0 0 25 24" fill="#60e4cd">
            <path d="M1 20V9l6-3v14zm8 0V4l6-3v19zm8 0V7l6 3v10zM1 22h22v1H1z" />
          </svg>
          RIVERGATE
        </strong>
        {rev > 0 &&
          tabs.map(
            (t) =>
              t && (
                <button
                  key={t}
                  className={tab === t ? "go" : ""}
                  onClick={() => {
                    collapse(false);
                    O("");
                    T(t);
                  }}
                >
                  {t}
                  {t === "Duyệt"
                    ? " · " +
                      [...b.receipts, ...b.payments].filter(waiting).length
                    : ""}
                </button>
              ),
          )}
        <span>
          {me.display_name} · {roles[me.role]}
        </span>
        <button
          onClick={() => {
            if (confirm("Tải lại và bỏ các thay đổi chưa lưu?"))
              location.reload();
          }}
        >
          ↻ Bản {rev}
        </button>
        <button onClick={logout}>Đăng xuất</button>
      </header>
      {busy && <div className="veil">Đang xử lý…</div>}
      {(msg || stale) && (
        <div className="notice" role="alert">
          {msg}{" "}
          {stale && "Có bản mới. Ghi lại phần đang sửa trước khi tải lại."}{" "}
          <button onClick={() => (stale ? location.reload() : M(""))}>
            {stale ? "Tải lại" : "Đóng"}
          </button>
        </div>
      )}
      {!rev ? (
        <section className="box">
          <h2>Khởi tạo dữ liệu nhóm</h2>
          {admin && state.snapshot ? (
            <>
              <p>
                Sao chép một lần từ bản Supabase mới nhất. Từ đây lịch nhóm và
                trang cũ hoạt động riêng.
              </p>
              <button
                className="go"
                onClick={() =>
                  confirm(
                    "Dùng bản " +
                      state.snapshot +
                      " làm dữ liệu đầu tiên cho nhóm?",
                  ) && send({ op: "init", snapshot: state.snapshot })
                }
              >
                Khởi tạo từ bản {state.snapshot}
              </button>
            </>
          ) : (
            <p>Cần Admin sao lưu tại trang cũ và khởi tạo nhóm.</p>
          )}
        </section>
      ) : (
        <div className="stage" key={epoch}>
          {tab === "Lịch" && (
            <Planner
              admin={admin}
              can={can}
              rooms={b.rooms}
              orders={b.orders}
              hosts={b.hosts}
              pendingFor={(id) => pending(b.receipts, id)}
              collect={(id) => {
                O(id);
                T("Thu tiền");
              }}
              commit={async (next) => {
                if (b.orders.some((o) => !next.some((n) => n.id === o.id)))
                  return false;
                return send({
                  op: "orders",
                  orders: next.filter(
                    (o) =>
                      JSON.stringify(o) !==
                      JSON.stringify(b.orders.find((x) => x.id === o.id)),
                  ),
                });
              }}
            />
          )}
          {tab === "Host" && can("host") && (
            <Hosts key={rev} b={b} send={send} />
          )}
          {tab === "Nhân sự" && admin && (
            <Members list={state.members} send={send} />
          )}
          {((["Thu tiền", "Phiếu chi"].includes(tab) && can("collect")) ||
            (["Duyệt", "Sổ quỹ"].includes(tab) && can("approve"))) && (
            <Finance
              key={tab}
              tab={tab}
              state={state}
              send={send}
              initial={order}
              proof={async (id, out) =>
                (await request({ op: "proof", rev, id, out })).image
              }
            />
          )}
          {tab === "Chi phí" && can("expenses") && (
            <>
              <section className="box">
                Bấm lưu sau khi nhập.{" "}
                {draft &&
                  Object.keys(draft)
                    .filter(
                      (k) =>
                        JSON.stringify(draft[k]) !== JSON.stringify(b.books[k]),
                    )
                    .map((month) => (
                      <button
                        className="go"
                        key={month}
                        onClick={() =>
                          send({ op: "expenses", month, book: draft[month] })
                        }
                      >
                        Lưu {month}
                      </button>
                    ))}
              </section>
              <Monthly
                rooms={b.rooms.filter((r) => r.kind === "internal")}
                books={draft || b.books}
                commit={(v) => {
                  if (
                    Object.keys(v).filter(
                      (k) =>
                        JSON.stringify(v[k]) !== JSON.stringify(b.books[k]),
                    ).length > 1
                  ) {
                    M("Lưu tháng đang sửa trước.");
                    return false;
                  }
                  D(
                    Object.keys(v).some(
                      (k) =>
                        JSON.stringify(v[k]) !== JSON.stringify(b.books[k]),
                    )
                      ? v
                      : null,
                  );
                  return true;
                }}
              />
            </>
          )}
          {tab === "Nhật ký" && can("audit") && (
            <section className="box">
              <h2>80 thao tác gần nhất</h2>
              {state.logs.map((l) => (
                <p key={l.rev}>
                  #{l.rev} · {new Date(l.at).toLocaleString("vi-VN")} ·{" "}
                  {state.members.find((m) => m.user_id === l.actor)
                    ?.display_name || l.actor}{" "}
                  ·{" "}
                  {{
                    collect: "Gửi phiếu thu",
                    spend: "Gửi phiếu chi",
                    review: "Xử lý phiếu thu",
                    reviewSpend: "Xử lý phiếu chi",
                    close: "Chốt ngày",
                    reopen: "Mở lại ngày",
                  }[l.action] || l.action}
                </p>
              ))}
            </section>
          )}
        </div>
      )}
    </main>
  );
}
