"use client";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type { State } from "../model";
import { businessNames, type BusinessKey } from "../businessMetrics";
import { controlRequest } from "../control/client";
import {
  roles,
  branches,
  buildPlan,
  money,
  stamp,
  type RoleId,
  type BranchKey,
  type ControlStatus,
  type Manager,
} from "./model";
import "./agents.css";
import Monitor from "./Monitor";
import type { Result, Settings } from "./runner";
import type { Decision } from "./decisions";
import { useLook } from "../Appearance";
type Pref = {
  theme: "midnight" | "emerald" | "sand";
  motion: boolean;
  auto: boolean;
  enabled: RoleId[];
  targets: Partial<Record<BranchKey, number>>;
};
type Advice = { answer: string; used: unknown; partial: boolean; at: string };
const initial = (): Pref => ({
  theme: "midnight",
  motion: true,
  auto: true,
  enabled: roles.map((r) => r.id),
  targets: {},
});
function load(key: string): Pref {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null"),
      d = initial();
    if (!v) return d;
    return {
      theme: ["midnight", "emerald", "sand"].includes(v.theme)
        ? v.theme
        : d.theme,
      motion: v.motion !== false,
      auto: v.auto !== false,
      enabled: Array.isArray(v.enabled)
        ? d.enabled.filter((r) => v.enabled.includes(r))
        : d.enabled,
      targets: Object.fromEntries(
        branches
          .filter((b) => Number.isFinite(v.targets?.[b]) && v.targets[b] > 0)
          .map((b) => [b, v.targets[b]]),
      ),
    };
  } catch {
    return initial();
  }
}
const icons: Record<string, string> = {
  brain:
    "M12 5v14m0-14C9 1 5 3 5 7 1 8 2 14 5 15c-1 4 4 7 7 4m0-14c3-4 7-2 7 2 4 1 3 7 0 8 1 4-4 7-7 4M5 7l3 2m11-2-3 2M5 15l3-2m11 2-3-2",
  search: "M15 15l6 6M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0",
  chart: "M3 3v18h18M6 16l5-6 4 3 6-8",
  bed: "M3 5v16m0-5h18v5m0-5v-5H3m4 0V7h5v4",
  calendar: "M3 6h18v15H3zM7 3v6m10-6v6M3 11h18m4 4h4m4 0h4",
  wallet: "M3 6h18v14H3zM3 6l14-3v3m4 6h-6v4h6",
  globe:
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18",
  message: "M3 4h18v13H9l-6 4zM7 9h10m-10 4h6",
  shield: "M12 3l8 3v7c0 4-4 7-8 9-4-2-8-5-8-9V6zM8 12l3 3 5-6",
};
function Icon({ name }: { name: string }) {
  return (
    <svg
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name] || icons.brain} />
    </svg>
  );
}
const priority = {
  urgent: "Khẩn cấp",
  review: "Cần kiểm tra",
  info: "Theo dõi",
};
export default function AgentCenter({
  state,
  go,
  stale,
}: {
  state: State;
  go: (name: string, branch?: BranchKey) => void;
  stale: boolean;
}) {
  const look = useLook(state.me.user_id);
  const key = "rem70-agents:" + state.me.user_id;
  const [pref, P] = useState<Pref>(initial),
    [ready, R] = useState(false),
    [scope, S] = useState<BusinessKey>("all"),
    [role, A] = useState<RoleId>("director"),
    [settings, T] = useState(false),
    [server, B] = useState<ControlStatus | null>(null),
    [manager, M] = useState<Manager | null>(null),
    [now, N] = useState(Date.now()),
    [busy, L] = useState(false),
    [error, E] = useState(""),
    [advice, D] = useState<Record<string, Advice>>({}),
    [asking, K] = useState(""),
    [askError, F] = useState("");
  const [background, setBackground] = useState<{
    cfg: Settings;
    result: Result | null;
    at: number;
  } | null>(null);
  const [reviews, V] = useState<Decision[]>([]),
    [filter, H] = useState("all");
  const active = useRef(false),
    inflight = useRef(false);
  useEffect(() => {
    P(load(key));
    R(true);
    D({});
    return () => {
      R(false);
    };
  }, [key]);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem(key, JSON.stringify(pref));
      } catch {}
  }, [key, pref, ready]);
  async function refresh() {
    if (inflight.current) return;
    inflight.current = true;
    L(true);
    E("");
    try {
      const r = await Promise.allSettled([
        controlRequest<ControlStatus>({ op: "status" }),
        controlRequest<Manager>({ op: "manager" }, 35000),
        controlRequest<{ rows: Decision[] }>({ op: "planReview" }),
      ]);
      if (!active.current) return;
      V(
        r[2].status === "fulfilled" && Array.isArray(r[2].value.rows)
          ? r[2].value.rows
          : [],
      );
      B(r[0].status === "fulfilled" ? r[0].value : null);
      M(r[1].status === "fulfilled" ? r[1].value : null);
      N(Date.now());
      if (r.some((x) => x.status === "rejected"))
        E(
          "Một hoặc nhiều nguồn chưa đọc được. Dữ liệu thiếu sẽ không được suy diễn.",
        );
    } finally {
      inflight.current = false;
      if (active.current) L(false);
    }
  }
  useEffect(() => {
    active.current = true;
    void refresh();
    return () => {
      active.current = false;
    };
  }, []);
  useEffect(() => {
    if (!pref.auto || !pref.enabled.length) return;
    const t = setInterval(() => {
      N(Date.now());
      if (document.visibilityState === "visible") void refresh();
    }, 300000);
    return () => clearInterval(t);
  }, [pref.auto, pref.enabled.length]);
  useEffect(() => {
    const timer = setInterval(() => N(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const plan = useMemo(
    () =>
      buildPlan(
        state.board,
        state.today,
        now,
        server,
        manager,
        stale,
        pref.enabled,
        pref.targets,
      ),
    [
      state.board,
      state.today,
      now,
      server,
      manager,
      stale,
      pref.enabled,
      pref.targets,
    ],
  );
  const serverTasks =
    background &&
    now - background.at < 120000 &&
    background.result?.day === state.today &&
    background.result.rev === String(state.rev) &&
    !stale
      ? background.result.tasks
      : null;
  const summaries = plan.summaries.filter(
      (s) => scope === "all" || s.branch === scope,
    ),
    tasks = (serverTasks ?? plan.tasks).filter(
      (t) => scope === "all" || t.branch === scope,
    ),
    selected = roles.find((r) => r.id === role)!,
    mine = tasks.filter((t) => role === "director" || t.agent === role),
    shown = mine.filter((t) => filter === "all" || t.level === filter),
    id = role + ":" + scope;
  const insights = reviews.filter(
    (r) =>
      !stale &&
      r.date === state.today &&
      now - Date.parse(r.at) < 3600000 &&
      (scope === "all" || scope === r.branch),
  );
  async function ask() {
    if (asking || !pref.enabled.includes(role)) return;
    K(id);
    F("");
    try {
      const r = await controlRequest<Omit<Advice, "at">>(
        { op: "ask", topic: selected.topic, branch: scope },
        55000,
      );
      if (active.current)
        D((old) => ({ ...old, [id]: { ...r, at: new Date().toISOString() } }));
    } catch (e) {
      if (active.current)
        F(e instanceof Error ? e.message : "AI chưa phản hồi.");
    } finally {
      if (active.current) K("");
    }
  }

  return (
    <section
      className="agents70"
      data-theme={look.theme}
      data-motion={look.motion ? "on" : "off"}
    >
      <header className="a70-hero">
        <div className="a70-hero-copy">
          <div className="a70-brand">
            {" "}
            REM INTELLIGENCE <span>V7.4</span>
          </div>
          <h1>Trung tâm AI Agents</h1>
          <p>
            {businessNames[scope]} ·{" "}
            {state.today.split("-").reverse().join("/")}
          </p>
          <div className="a70-hero-actions">
            <button onClick={() => void refresh()} disabled={busy}>
              {busy ? "Đang đọc dữ liệu…" : "↻ Làm mới dữ liệu"}
            </button>
            <button onClick={() => T((s) => !s)} aria-expanded={settings}>
              ⚙ Hiển thị
            </button>
          </div>
        </div>
        <div className="a70-hero-stats">
          <div>
            <span>Vai trò đã bật</span>
            <strong>
              {pref.enabled.length}
              <small>/9</small>
            </strong>
          </div>
          <div>
            <span>Việc khẩn cấp</span>
            <strong>{tasks.filter((t) => t.level === "urgent").length}</strong>
          </div>
          <div>
            <span>Việc cần kiểm tra</span>
            <strong>{tasks.filter((t) => t.level === "review").length}</strong>
          </div>
        </div>
      </header>
      <div className="a70-toolbar">
        <label>
          Chi nhánh{" "}
          <select
            aria-label="Chi nhánh"
            value={scope}
            onChange={(e) => {
              S(e.target.value as BusinessKey);
              H("all");
              F("");
            }}
          >
            {Object.entries(businessNames).map(([k, n]) => (
              <option key={k} value={k}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <span className="a70-health">
          <i data-good={plan.current && plan.live} />
          {plan.current && plan.live
            ? "Đã đọc trạng thái"
            : "Nguồn thiếu / cũ"}{" "}
          · {stamp(server?.at)}
        </span>
        <span className="a70-readonly">Giá do Autopilot và VPS thực hiện</span>
      </div>
      <Monitor activity={asking?"Đang chờ phân tích AI":busy?"Đang đọc dữ liệu":""}
        scope={scope}
        onResult={(cfg, result) => {
          setBackground({ cfg, result, at: Date.now() });
          P((old) => ({
            ...old,
            enabled: cfg.enabled ? cfg.roles : [],
            targets: cfg.targets,
          }));
        }}
      />
      {error && (
        <p className="a70-warning" role="status">
          {error}
        </p>
      )}
      {stale && (
        <p className="a70-warning">
          PMS có bản mới; lưu thao tác trước khi tải lại dữ liệu.
        </p>
      )}
      {settings && (
        <section className="a70-panel a70-settings">
          <div className="a70-heading">
            <h2>Hiển thị trên thiết bị</h2>
            <button onClick={() => T(false)}>Xong</button>
          </div>
          <div className="a70-config">
            <div>
              <h3>Giao diện</h3>
              <div className="a70-themes">
                {(["midnight", "emerald", "sand"] as const).map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={look.theme === v}
                    onClick={() => look.change({ theme: v })}
                  >
                    {["Night Skyline", "Emerald Resort", "Royal Suite"][i]}
                  </button>
                ))}
              </div>
              <label>
                <input
                  type="checkbox"
                  checked={look.motion}
                  onChange={(e) => look.change({ motion: e.target.checked })}
                />{" "}
                Hiệu ứng chuyển động
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={pref.auto}
                  onChange={(e) => P((p) => ({ ...p, auto: e.target.checked }))}
                />{" "}
                Đọc lại mỗi 5 phút khi mở trang
              </label>
            </div>
          </div>
        </section>
      )}
      <div className="a70-heading">
        <h2>Chọn chuyên môn</h2>
        <span>
          {tasks.length} việc ·{" "}
          {serverTasks ? "Phiên máy chủ" : "Kiểm tra tại trình duyệt"}
        </span>
      </div>
      <div className="a70-agents">
        {roles.map((r) => {
          const count = pref.enabled.includes(r.id)
            ? tasks.filter((t) => r.id === "director" || t.agent === r.id)
                .length
            : 0;
          return (
            <button
              key={r.id}
              type="button"
              className="a70-agent"
              aria-pressed={role === r.id}
              data-enabled={pref.enabled.includes(r.id)}
              onClick={() => {
                A(r.id);
                H("all");
                F("");
              }}
            >
              <span className="a70-icon">
                <Icon name={r.icon} />
              </span>
              <span className="a70-agent-text">
                <strong>{r.name}</strong>
                <small>{r.title}</small>
              </span>
              <span className="a70-agent-count">
                <b>{count}</b>
                <small>
                  {pref.enabled.includes(r.id) ? "việc" : "Tạm dừng"}
                </small>
              </span>
            </button>
          );
        })}
      </div>
      {pref.enabled.includes(role) &&
        ["director", "sales", "revenue", "ota"].includes(role) &&
        ["all", "rem", "refined"].includes(scope) && (
          <section className="a70-panel review71">
            <div className="a70-heading">
              <h2>Biến động kế hoạch hôm nay</h2>
              <button onClick={() => go("Giá OTA")}>Mở Giá OTA →</button>
            </div>
            {!insights.length ? (
              <p>
                Chưa có kế hoạch trong 60 phút gần nhất hoặc nguồn chưa sẵn
                sàng.
              </p>
            ) : (
              <>
                <div className="reviews71">
                  {insights.map((r) => (
                    <details key={r.branch + r.room}>
                      <summary>
                        <span>
                          <small>{businessNames[r.branch]}</small>
                          <strong>{r.room}</strong>
                        </span>
                        <span>{r.action}</span>
                        <b>{money(r.price)}</b>
                      </summary>
                      <div>
                        Trống dự kiến {r.free ?? "—"} căn · Giá sàn{" "}
                        {money(r.floor)}
                        <br />
                        Thay đổi giá đề xuất{" "}
                        {r.delta === null
                          ? "—"
                          : (r.delta > 0 ? "+" : "") + money(r.delta)}{" "}
                        · Số căn đã xếp và chờ{" "}
                        {r.change === null
                          ? "—"
                          : (r.change > 0 ? "+" : "") + r.change}
                        <br />
                        {stamp(r.before)} → {stamp(r.at)}
                      </div>
                    </details>
                  ))}
                </div>
                <small>
                  So sánh hai lần lập giá gần nhất cho cùng ngày và hạng. Giá đề
                  xuất chưa xác nhận trên OTA. Biến động số căn có thể do đổi
                  lịch.
                </small>
              </>
            )}
          </section>
        )}
      <div className="a70-main" key={id}>
        <section className="a70-panel">
          <div className="a70-heading">
            <h2>{selected.name} · Kế hoạch</h2>
            <span>{shown.length} việc</span>
          </div>
          <div className="filters71">
            {(["all", "urgent", "review", "info"] as const).map((k) => (
              <button key={k} aria-pressed={filter === k} onClick={() => H(k)}>
                {k === "all" ? "Tất cả" : priority[k]} ·{" "}
                {mine.filter((t) => k === "all" || t.level === k).length}
              </button>
            ))}
          </div>
          {!pref.enabled.includes(role) ? (
            <p className="a70-empty">
              Vai trò đang tạm dừng. Bật lại trong Cấu hình máy chủ.
            </p>
          ) : shown.length ? (
            <div className="a70-tasks">
              {shown.map((t) => (
                <article key={t.id} className="a70-task">
                  <div>
                    <span className="a70-priority" data-level={t.level}>
                      {priority[t.level]}
                    </span>
                    <small>
                      {businessNames[t.branch]} ·{" "}
                      {roles.find((r) => r.id === t.agent)?.name}
                    </small>
                    <h3>{t.title}</h3>
                    <p>{t.detail}</p>
                  </div>
                  <button onClick={() => go(t.action, t.branch)}>
                    Mở {t.action} →
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <p className="a70-empty">
              Chưa có việc theo quy tắc hiện tại. Không đồng nghĩa mọi hệ thống
              đều bình thường.
            </p>
          )}
        </section>
        <section className="a70-panel a70-advice">
          <div className="a70-heading">
            <h2>Phân tích chuyên sâu</h2>
            <Icon name={selected.icon} />
          </div>
          <p>
            {selected.title} · {businessNames[scope]}
          </p>
          <button
            className="a70-primary"
            onClick={() => void ask()}
            disabled={!!asking || !pref.enabled.includes(role) || stale}
          >
            {asking === id
              ? "Đang phân tích…"
              : "Phân tích bằng AI · 1 lượt API"}
          </button>
          <small>
            Lượt thủ công tính riêng ngoài lịch AI trên máy chủ. Không tự gửi
            giá hay nhắn khách.
          </small>
          {askError && (
            <p className="a70-warning" role="alert">
              {askError}
            </p>
          )}
          {advice[id] && (
            <div className="a70-answer">
              <small>
                {stamp(advice[id].at)}
                {advice[id].partial ? " · Kết quả chưa hoàn chỉnh" : ""}
              </small>
              <p>{advice[id].answer}</p>
            </div>
          )}
        </section>
      </div>
      <div className="a70-heading">
        <h2>Hiệu quả chi nhánh</h2>
        <span>Gross tháng · nguồn hiện có</span>
      </div>
      <div className="a70-branches">
        {summaries.map((s) => (
          <article key={s.branch} className="a70-panel a70-branch">
            <h3>{s.name}</h3>
            <small>{s.source}</small>
            <strong>{money(s.gross)}</strong>
            <dl>
              <div>
                <dt>Thu đã ghi</dt>
                <dd>{money(s.cash)}</dd>
              </div>
              <div>
                <dt>Trống theo PMS</dt>
                <dd>{s.free == null ? "—" : s.free + " " + s.freeUnit}</dd>
              </div>
              <div>
                <dt>Chờ xếp hôm nay</dt>
                <dd>{s.pending ?? "—"}</dd>
              </div>
              <div>
                <dt>Việc theo dõi</dt>
                <dd>{tasks.filter((t) => t.branch === s.branch).length}</dd>
              </div>
            </dl>
            {!!pref.targets[s.branch] && s.gross !== null && (
              <div className="a70-progress">
                <span
                  style={{
                    width:
                      Math.min(
                        100,
                        Math.max(0, (s.gross / pref.targets[s.branch]!) * 100),
                      ) + "%",
                  }}
                />
              </div>
            )}
            <button
              onClick={() => {
                S(s.branch);
                A("director");
                H("all");
                document
                  .querySelector(".a70-toolbar")
                  ?.scrollIntoView({
                    block: "center",
                    behavior:
                      look.motion &&
                      !matchMedia("(prefers-reduced-motion: reduce)").matches
                        ? "smooth"
                        : "auto",
                  });
              }}
            >
              Xem chi nhánh →
            </button>
          </article>
        ))}
      </div>
      <p className="a70-muted">
        Gross theo Dashboard V6.9, không phải doanh thu thực nhận. Nguồn thiếu
        hiển thị —. Tồn theo PMS chưa phải tồn OTA được xác minh. Lịch chạy giá
        và thông báo hiện hữu không bị thay đổi.
      </p>
    </section>
  );
}
