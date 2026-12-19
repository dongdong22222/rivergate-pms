"use client";
import { useEffect, useState, useRef, useMemo } from "react";
import { db } from "../Access";
import HostDesk from "./HostDesk";
import Login from "./rem/Login";
import Center from "./alerts/Center";
import type { Notice } from "./alerts/rules";
import Planner from "./TeamPlanner";
import Operations from "./Operations";
import { operations, type Target, type Job } from "./dailyStats";
import Finance from "./Finance";
import { Transfers } from "./qr/TransferView";
import { waiting } from "./ledger";

import Properties from "./Properties";
import Dashboard from "./Dashboard";
import { mayReport } from "./insights";
import { labels, roles, defaults, type State, type Member } from "./model";
import "./team.css";
import "./host.css";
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
    <div className="tmcols staffDesk">
      <section className="box">
        <h2>Nhân sự · {list.length}</h2>
        {list.map((x) => (
          <button
            className="person"
            aria-pressed={x.user_id === m.user_id}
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
            rights: m.permissions.filter(
              (k) => k !== "expenses" || m.role === "accountant",
            ),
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
        {Object.entries(labels)
          .filter(([k]) => k !== "expenses" || m.role === "accountant")
          .map(([k, label]) => (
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
export default function Team() {
  const [compact, collapse] = useState(false);
  const [state, S] = useState<State | null>(null),
    [busy, B] = useState(true),
    [msg, M] = useState(""),
    [stale, X] = useState(false),
    [tab, T] = useState("Lịch"),
    [order, O] = useState(""),
    [epoch, E] = useState(0);
  const [job, pick] = useState<Job>("in");
  const [selectedDay, chooseDay] = useState("");
  const [target, direct] = useState<Target | null>(null);
  const [fresh, observe] = useState<State | null>(null);
  const [jump, goTo] = useState<Notice | null>(null);
  const [visit, jumpKey] = useState(0);
  const lock = useRef(false);
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);
  useEffect(() => {
    const root = menu.current;
    const selected = root?.querySelector<HTMLButtonElement>(
      '[aria-current="page"]',
    );
    if (root && selected && !compact) {
      const pos =
        selected.getBoundingClientRect().left -
        root.getBoundingClientRect().left;
      if (pos < 48 || pos + selected.offsetWidth > root.clientWidth)
        root.scrollLeft +=
          pos - root.clientWidth / 2 + selected.offsetWidth / 2;
    }
  }, [tab, compact, state?.me.user_id]);
  const awaiting = useMemo(() => {
    const sums = new Map<string, number>();
    for (const receipt of state?.board.receipts || [])
      if (waiting(receipt))
        sums.set(
          receipt.order,
          (sums.get(receipt.order) || 0) + receipt.amount,
        );
    return sums;
  }, [state?.board.receipts]);
  useEffect(() => {
    if (!msg.startsWith("Đã lưu ·") || stale) return;
    const id = window.setTimeout(() => M(""), 2500);
    return () => window.clearTimeout(id);
  }, [msg, stale]);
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
      if (!next.board.payments || !next.board.closings || !next.board.hostPays)
        throw Error(
          "Hãy cập nhật cả app/api/team/route.ts lên V1.7C rồi tải lại.",
        );
      if (saved && next.rev !== committed) E((x) => x + 1);
      observe(null);
      S(next);
      X(false);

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
    let fetched = String(state.rev) + state.today,
      reading = false;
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
        // Refresh the bell without replacing any unsaved work.
        if (!reading && fetched !== String(v.rev) + v.today) {
          reading = true;
          try {
            const latest: State = await request({ op: "read" });
            if (!live || lock.current) return;
            if (JSON.stringify(latest.me) !== JSON.stringify(state?.me)) {
              location.reload();
              return;
            }
            fetched = String(latest.rev) + latest.today;
            observe(latest);
          } catch {
            if (live) M("Chưa cập nhật được thông báo. Đang thử lại.");
          } finally {
            reading = false;
          }
        }
      } catch {
        if (live && !lock.current) {
          observe(null);
          S(null);
          M("Kiểm tra kết nối hoặc quyền đăng nhập.");
          T("Lịch");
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
    if (stale || lock.current) return false;
    return load(p);
  };
  const logout = async () => {
    await db().auth.signOut({ scope: "local" });
    location.reload();
  };
  const overviewDay =
    tab === "Tổng quan" && selectedDay ? selectedDay : state?.today;
  const snapshot = useMemo(
    () =>
      state && overviewDay && (tab === "Lịch" || tab === "Tổng quan")
        ? operations(
            state.board,
            overviewDay,
            awaiting,
            state.me.role === "admin" ||
              state.me.permissions.includes("settle"),
          )
        : null,
    [state, overviewDay, awaiting, tab],
  );
  useEffect(() => {
    if (tab === "Lịch" && target) direct(null);
  }, [tab, target]);
  if (!state)
    return (
      <Login
        busy={busy}
        message={msg}
        onLogin={(form) => void load(undefined, form)}
      />
    );
  const { me, board: b, rev } = state,
    admin = me.role === "admin",
    can = (k: string) =>
      admin ||
      (me.permissions.includes(k) &&
        (k !== "expenses" || me.role === "accountant"));
  const collect = (id: string) => {
    O(id);
    T("Thu tiền");
  };
  const openHost = () => {
    collapse(false);
    T("Host");
  };
  const openNotice = (n: Notice) => {
    if (lock.current) return false;
    if (stale && !fresh) {
      M("Cần tải bản mới trước khi mở thông báo.");
      return false;
    }
    if (
      (stale ||
        fresh ||
        ["Phiếu chi", "Sổ quỹ", "Thu tiền", "Duyệt"].includes(tab)) &&
      !confirm(
        "Mở thông báo sẽ bỏ nội dung chưa lưu trên màn hình này. Tiếp tục?",
      )
    )
      return false;
    if (fresh) {
      S(fresh);
      observe(null);
      X(false);
      M("");
      E((x) => x + 1);
    }
    goTo(n);
    jumpKey((x) => x + 1);
    collapse(false);
    O(n.order || "");
    if (n.tab === "Lịch") direct({ day: n.day, order: n.order, room: n.room });
    T(n.tab);
    return true;
  };
  const tabs = [
    "Lịch",
    "Tổng quan",
    (can("host") || can("settle")) && "Host",
    can("collect") && "Thu tiền",
    can("collect") && "Phiếu chi",
    can("approve") && "Duyệt",
    can("approve") && "Sổ quỹ",
    mayReport(me) && "Báo cáo",
    can("expenses") && "Căn hộ",
    can("expenses") && "Chi phí",
    admin && "Nhân sự",
    can("audit") && "Nhật ký",
  ];
  return (
    <main
      className={
        "tm pmsShell " +
        (rev && tab === "Lịch" ? "calendar" : "moneyPage") +
        (compact ? " collapsed" : "")
      }
    >
      <header ref={menu} aria-label="Chức năng RiverGate">
        {rev > 0 && (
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
        <strong className="remNavBrand" aria-label="REM · RiverGate">
          <i aria-hidden="true" />
          <small>RiverGate</small>
        </strong>
        {rev > 0 && (
          <Center key={me.user_id} state={fresh || state} open={openNotice} />
        )}
        {rev > 0 &&
          tabs.map(
            (t) =>
              t && (
                <button
                  key={t}
                  aria-current={tab === t ? "page" : undefined}
                  className={tab === t ? "go" : ""}
                  onClick={() => {
                    collapse(false);
                    goTo(null);
                    O("");
                    if (t === "Tổng quan") {
                      chooseDay("");
                      pick("in");
                    }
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
        <Transfers
          key={epoch}
          rev={rev}
          blocked={stale || busy}
          preview={(qr) => request({ op: "previewQR", rev, ...qr })}
        >
          <div className="stage">
            {tab === "Tổng quan" && snapshot && (
              <Operations
                key={snapshot.day}
                today={state.today}
                d={snapshot}
                job={job}
                pick={pick}
                chooseDay={chooseDay}
                openHost={openHost}
                collect={can("collect") ? collect : undefined}
                printed={
                  can("booking") || can("status")
                    ? (o) => {
                        void send({
                          op: "orders",
                          orders: [{ ...o, printed: true }],
                        });
                      }
                    : undefined
                }
                view={(next) => {
                  direct(next);
                  T("Lịch");
                }}
              />
            )}
            {tab === "Lịch" && snapshot && (
              <Planner
                key={visit}
                snapshot={snapshot}
                overview={(k) => {
                  chooseDay("");
                  pick(k);
                  collapse(false);
                  T("Tổng quan");
                }}
                target={target}
                admin={admin}
                can={can}
                rooms={b.rooms}
                orders={b.orders}
                hosts={b.hosts}
                openHost={openHost}
                pending={awaiting}
                today={state.today}
                collect={collect}
                commit={async (next) => {
                  const previous = new Map(b.orders.map((o) => [o.id, o]));
                  const keys = new Set(next.map((o) => o.id));
                  if (
                    keys.size !== next.length ||
                    b.orders.some((o) => !keys.has(o.id))
                  )
                    return false;
                  const changes = next.filter((o) => {
                    const old = previous.get(o.id);
                    return (
                      old !== o &&
                      (!old || JSON.stringify(old) !== JSON.stringify(o))
                    );
                  });
                  if (!changes.length) return true;
                  return send({ op: "orders", orders: changes });
                }}
              />
            )}
            {tab === "Host" && (can("host") || can("settle")) && (
              <HostDesk
                key={visit}
                initialOrder={jump?.tab === "Host" ? jump.order : undefined}
                state={state}
                send={send}
                manage={can("host")}
                settle={can("settle")}
              />
            )}
            {tab === "Nhân sự" && admin && (
              <Members list={state.members} send={send} />
            )}
            {((["Thu tiền", "Phiếu chi"].includes(tab) && can("collect")) ||
              (["Duyệt", "Sổ quỹ"].includes(tab) && can("approve"))) && (
              <Finance
                key={tab + visit}
                focus={jump?.tab === tab ? jump : undefined}
                tab={tab}
                state={state}
                send={send}
                initial={order}
                proof={async (id, out) =>
                  (await request({ op: "proof", rev, id, out })).image
                }
              />
            )}
            {tab === "Báo cáo" && mayReport(me) && <Dashboard state={state} />}
            {(tab === "Chi phí" || tab === "Căn hộ") && can("expenses") && (
              <Properties
                key={tab + visit}
                focus={jump?.tab === tab ? jump : undefined}
                state={state}
                send={send}
                costs={tab === "Chi phí"}
              />
            )}
            {tab === "Nhật ký" && can("audit") && (
              <section className="box auditDesk">
                <h2>
                  Nhật ký hoạt động <small>80 thao tác gần nhất</small>
                </h2>
                {state.logs.map((l) => (
                  <p key={l.rev}>
                    <b>#{l.rev}</b>
                    <time>
                      {new Date(l.at).toLocaleString("vi-VN", {
                        timeZone: "Asia/Ho_Chi_Minh",
                      })}
                    </time>
                    <span>
                      {state.members.find((m) => m.user_id === l.actor)
                        ?.display_name || l.actor}
                    </span>
                    <strong>
                      {{
                        host: "Thêm căn Host",
                        editHost: "Chỉnh thông tin Host",
                        payHost: "Ghi trả Host",
                        voidHost: "Hủy phiếu trả Host",
                        orders: "Cập nhật booking",
                        init: "Khởi tạo dữ liệu",
                        member: "Cập nhật tài khoản",
                        account: "Thêm tài khoản thu",
                        receiveQR: "Cập nhật QR nhận tiền khách",
                        lease: "Cập nhật căn hộ",
                        monthly: "Tạo kỳ chi phí",
                        bill: "Ghi chi phí theo căn",
                        collect: "Gửi phiếu thu",
                        spend: "Gửi phiếu chi",
                        review: "Xử lý phiếu thu",
                        reviewSpend: "Xử lý phiếu chi",
                        close: "Chốt ngày",
                        reopen: "Mở lại ngày",
                      }[l.action] || l.action}
                    </strong>
                  </p>
                ))}
              </section>
            )}
          </div>
        </Transfers>
      )}
    </main>
  );
}
