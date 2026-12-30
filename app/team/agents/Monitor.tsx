"use client";
import { useState, useEffect, useRef } from "react";
import { roles, stamp, type BranchKey } from "./model";
import { businessNames, type BusinessKey } from "../businessMetrics";
import type { Settings, Result } from "./runner";
import { Track } from "../miso/Miso";
import { agents } from "./service";
import "./monitor.css";
import "../rates/control75.css";
type Row = {
  slot: number;
  version: number;
  started: string;
  finished: string | null;
  status: string;
  issue: string | null;
  result: Result | null;
};
type Status = {
  changes?:
    | {
        branch: string;
        actor: string | null;
        at: string;
        paused: boolean;
        version: number;
      }[]
    | null;
  audit?:
    | {
        at: string;
        branch: string;
        details: import("../noburi/dispatch73").Assignment[];
      }[]
    | null;
  settings: Settings;
  history: Row[];
  at: string | null;
  advice: string;
};
const label: Record<string, string> = {
  running: "Đang chạy",
  done: "Hoàn thành",
  failed: "Lỗi",
  partial: "Thiếu nguồn",
  cancelled: "Đã hủy",
};
export default function Monitor({
  scope,
  activity,
  onResult,
}: {
  scope: BusinessKey;
  activity?: string;
  onResult: (s: Settings, r: Result | null) => void;
}) {
  const [data, set] = useState<Status | null>(null),
    [draft, edit] = useState<Settings | null>(null),
    [busy, B] = useState(false),
    [err, E] = useState(""),
    [msg, M] = useState(""),
    [now, N] = useState(Date.now);
  const [running, U] = useState(false),
    [step, J] = useState<{
      stage: number;
      status: string;
      slot: number;
      started: string;
      ai_window: string | null;
    } | null>(null);
  const seq = useRef(0),
    lock = useRef(false);
  async function read() {
    const n = ++seq.current;
    try {
      const v = await agents<Status>({ op: "status" });
      if (n !== seq.current) return;
      const last = v.history.find((h) => h.status !== "running");
      const age = Date.now() - Date.parse(last?.finished || "");
      const fresh =
        last &&
        last.version === v.settings.version &&
        age >= 0 &&
        age <= 720000 &&
        v.settings.enabled;
      if (v.history[0]?.status !== "running") J(null);
      set(v);
      E("");
      N(Date.now());
      onResult(v.settings, fresh ? last.result : null);
    } catch (e) {
      if (n === seq.current) {
        set(null);
        E(e instanceof Error ? e.message : "Không đọc được máy chủ.");
      }
    }
  }
  useEffect(() => {
    void read();
    const t = setInterval(() => {
      N(Date.now());
      if (!lock.current && !document.hidden) void read();
    }, 60000);
    return () => {
      seq.current++;
      clearInterval(t);
    };
  }, []);
  useEffect(() => {
    if (!running && data?.history[0]?.status !== "running") return;
    let done = false,
      t: ReturnType<typeof setTimeout>;
    async function poll() {
      if (done) return;
      try {
        const { row } = await agents<{ row: typeof step }>({ op: "progress" });
        if (done) return;
        if (
          row &&
          row.status === "running" &&
          Date.now() - Date.parse(row.started) < 120000
        )
          J(row);
        else if (!running) {
          J(null);
          if (!lock.current) void read();
          return;
        }
      } catch {
        return;
      }
      if (!done) t = setTimeout(poll, 1000);
    }
    void poll();
    return () => {
      done = true;
      clearTimeout(t);
    };
  }, [running, data?.history[0]?.status]);
  useEffect(() => {
    if (!data?.settings.enabled || running) return;
    let last = 0;
    const timer = setInterval(() => {
      const dt = Date.now() % 300000;
      if (
        document.hidden ||
        lock.current ||
        dt > 35000 ||
        Date.now() - last < 3800
      )
        return;
      last = Date.now();
      void agents<{ row: typeof step }>({ op: "progress" })
        .then(({ row }) => {
          if (!row || lock.current) return;
          if (
            row.status === "running" &&
            Date.now() - Date.parse(row.started) < 120000
          ) {
            J(row);
            if (data.history[0]?.slot !== row.slot) void read();
          } else if (
            data.history[0]?.slot !== row.slot ||
            data.history[0]?.status !== row.status
          ) {
            J(null);
            void read();
          }
        })
        .catch(() => {});
    }, 2000);
    return () => clearInterval(timer);
  }, [data, running]);
  async function perform(s?: Settings) {
    if (lock.current) return;
    lock.current = true;
    if (!s) U(true);
    B(true);
    E("");
    M("");
    seq.current++;
    try {
      const v = await agents<{ skip?: string; committed?: boolean }>(
        s ? { op: "save", settings: s } : { op: "run" },
      );
      if (s) edit(null);
      M(
        s
          ? "Đã lưu trên máy chủ. Đợi lượt kiểm tra mới."
          : v.skip === "busy"
            ? "Khung này đã được nhận. Không chạy trùng."
            : v.skip === "paused"
              ? "Đang tạm dừng."
              : v.committed
                ? "Đã ghi kết quả kiểm tra."
                : "Cấu hình vừa đổi, đã bỏ kết quả.",
      );
      await read();
    } catch (e) {
      E(e instanceof Error ? e.message : "Chưa hoàn thành.");
    } finally {
      lock.current = false;
      U(false);
      J(null);
      B(false);
    }
  }
  async function switch75(branch: "rem" | "refined", paused: boolean) {
    if (lock.current || !data || draft) return;
    const name = businessNames[branch];
    if (
      !confirm(
        paused
          ? "Tạm dừng các lượt tự gửi và tự xếp mới của " +
              name +
              "? Lệnh đã gửi vẫn có thể hoàn tất."
          : "Cho phép " +
              name +
              " tự gửi giá thật và tự xếp theo các chức năng đã bật?",
      )
    )
      return;
    lock.current = true;
    B(true);
    M("");
    E("");
    try {
      await agents({
        op: "branch75",
        branch,
        paused,
        version: data.settings.version,
      });
      await read();
      M(
        name +
          (paused
            ? " đã tạm dừng."
            : " đã được cấp phép. Đợi phiên kiểm tra mới."),
      );
    } catch (e) {
      E(e instanceof Error ? e.message : "Chưa lưu được.");
    } finally {
      B(false);
      lock.current = false;
    }
  }
  const c = data?.settings,
    h = data?.history[0],
    age = now - Date.parse(h?.finished || h?.started || "");
  const state = !c
    ? "Chưa kết nối"
    : !c.enabled
      ? "Đang dừng"
      : !h
        ? "Chờ lượt đầu"
        : age > 720000 || (h.status === "running" && age > 120000)
          ? "Quá hạn"
          : h.version !== c.version
            ? "Đợi cấu hình mới"
            : label[h.status] || "Chưa rõ";
  return (
    <section className="m72 a70-panel">
      <div className="m72head">
        <div>
          <h2>Điều hành trên máy chủ</h2>
          <small>Kiểm tra mỗi 5 phút · Giờ Việt Nam</small>
        </div>
        <strong>{state}</strong>
      </div>
      <Track
        stage={
          activity
            ? activity.includes("AI")
              ? 2
              : 0
            : (step?.stage ??
              (running
                ? 0
                : h?.status === "done" || h?.status === "partial"
                  ? 4
                  : 0))
        }
        working={!!activity || running || !!step}
        label={
          activity ||
          err ||
          (step
            ? [
                "Đang đọc lịch và giá",
                "Đang kiểm tra sức chứa",
                step.ai_window
                  ? "Đang lập kế hoạch AI"
                  : "Đang tổng hợp ưu tiên",
                "Đang lưu kết quả",
              ][step.stage]
            : running
              ? "Đang yêu cầu kiểm tra"
              : state)
        }
      />
      {err && <p role="alert">{err}</p>}
      {msg && <p role="status">{msg}</p>}
      {c && data && (
        <>
          <div className="m72row">
            <div>
              Lần ghi gần nhất
              <b>{stamp(data.history.find((x) => x.finished)?.finished)}</b>
            </div>
            <div>
              Vai trò đã bật<b>{c.roles.length}/9</b>
            </div>
            <div>
              AI tự động
              <b>{c.ai ? c.ai + " lượt/ngày tối đa" : "Tắt gọi API"}</b>
            </div>
            <div>
              Bản cấu hình{" "}
              <b>
                {c.version} · {state}
              </b>
            </div>
          </div>
          <div className="v75grid">
            {(["rem", "refined"] as const)
              .filter((k) => scope === "all" || k === scope)
              .map((k) => {
                const paused = k === "rem" ? c.pause_rem : c.pause_refined,
                  assigned = k === "rem" ? c.assign_rem : c.assign_refined,
                  missing = typeof paused !== "boolean";
                const blocked = h?.result?.blocks.includes(k);
                return (
                  <section className="v75card" key={k}>
                    <div className="v75tools">
                      <h3>{businessNames[k]}</h3>
                      <button
                        className="v75switch"
                        role="switch"
                        aria-label={"Cho phép tự động " + businessNames[k]}
                        aria-checked={paused === false}
                        disabled={
                          busy || !!draft || missing || (!c.enabled && paused)
                        }
                        onClick={() => void switch75(k, !paused)}
                      >
                        {missing
                          ? "Thiếu SQL"
                          : paused
                            ? "Đang tạm dừng"
                            : "Đã cấp phép"}
                      </button>
                    </div>
                    <p>
                      {missing
                        ? "Cài SQL V7.5C để mở công tắc."
                        : !c.enabled
                          ? "AI Agents đang tắt"
                          : paused
                            ? "Tạm dừng tự gửi và tự xếp"
                            : !h ||
                                h.version !== c.version ||
                                age > 720000 ||
                                !h.result
                              ? "Chờ kiểm tra mới"
                              : blocked
                                ? "Bị chặn ở bước kiểm tra an toàn"
                                : "Xem kết quả gửi thực tế trong Giá OTA & AI"}
                    </p>
                    <small>
                      Xếp căn ·{" "}
                      {assigned && c.roles.includes("operations")
                        ? k === "rem" && c.upgrade_rem
                          ? "Cho phép nâng Studio lên Sofa"
                          : "Đúng hạng"
                        : "Tắt"}
                    </small>
                    <details>
                      <summary>Lịch sử bật / tắt</summary>
                      {!data.changes
                        ? "Chưa đọc được lịch sử"
                        : !data.changes.some((v) => v.branch === k)
                          ? "Chưa thấy thay đổi trong 25 bản gần nhất"
                          : data.changes
                              .filter((v) => v.branch === k)
                              .map((v) => (
                                <p key={v.version}>
                                  {stamp(v.at)} ·{" "}
                                  {v.paused ? "Tạm dừng" : "Cấp phép"} · v
                                  {v.version}
                                  <br />
                                  {v.actor ? "ID Admin " + v.actor : "Khởi tạo"}
                                </p>
                              ))}
                    </details>
                  </section>
                );
              })}
          </div>
          <div className="dispatch73">
            <b>Điều phối căn · Hôm nay</b>
            {data.audit === null ? (
              <p>Chưa có SQL V7.3. Tự xếp đang tắt.</p>
            ) : (
              <>
                <small>
                  Chạy theo đồng bộ lịch Noburi trên Chrome VPS. Chỉ ghi lịch
                  nội bộ. Giữ nguyên giá và chủ đơn.
                </small>
                <details>
                  <summary>Nhật ký tự xếp · 8 lượt gần nhất</summary>
                  {!data.audit?.length && (
                    <p>Chưa ghi nhận lượt xếp tự động.</p>
                  )}
                  {data.audit
                    ?.filter((x) => scope === "all" || x.branch === scope)
                    .map((x) => (
                      <div key={x.at}>
                        <b>
                          {stamp(x.at)} · {x.branch}
                        </b>
                        {x.details.map((y) => (
                          <p key={y.id}>
                            {y.id} ·{" "}
                            {y.from === y.to ? y.to : y.from + " → " + y.to} ·{" "}
                            {y.code} · {y.start} → {y.end}
                          </p>
                        ))}
                      </div>
                    ))}
                </details>
              </>
            )}
          </div>
          {h?.issue && <p role="alert">{h.issue}</p>}
          {h?.result?.warnings.length ? (
            <details>
              <summary>
                Cảnh báo toàn hệ thống ({h.result.warnings.length})
              </summary>
              {h.result.warnings.map((w, i) => (
                <p key={i}>{w}</p>
              ))}
            </details>
          ) : null}
          {!!h?.result?.blocks.length && (
            <p>
              Cần kiểm tra nguồn hoặc tồn phòng ở{" "}
              {h.result.blocks
                .map((k) => businessNames[k as BranchKey])
                .join(", ")}
              .
            </p>
          )}
          <div className="m72tools">
            <button
              disabled={busy || !c.enabled}
              onClick={() => void perform()}
            >
              Chạy kiểm tra
            </button>
            <button disabled={busy} onClick={() => edit(draft ? null : c)}>
              {draft ? "Đóng cấu hình" : "Cấu hình máy chủ"}
            </button>
          </div>
          <small>
            {draft ? "Đóng hoặc lưu cấu hình trước khi đổi công tắc. " : ""}Công
            tắc áp dụng riêng cho lượt tự gửi giá và tự xếp mới. Bến Thành và
            Hikari dùng tiện ích riêng.
          </small>
          {draft && (
            <div className="m72edit">
              <label>
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  onChange={(e) =>
                    edit({ ...draft, enabled: e.target.checked })
                  }
                />{" "}
                Chạy nền và kiểm tra trước khi gửi REM / Refined
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={!!draft.assign_rem}
                  disabled={data.audit === null}
                  onChange={(e) =>
                    edit({
                      ...draft,
                      assign_rem: e.target.checked,
                      upgrade_rem: e.target.checked && draft.upgrade_rem,
                    })
                  }
                />{" "}
                Tự xếp REM đúng hạng khi đồng bộ đơn đến hôm nay
              </label>
              <label>
                <input
                  type="checkbox"
                  disabled={!draft.assign_rem || data.audit === null}
                  checked={!!draft.upgrade_rem}
                  onChange={(e) =>
                    edit({ ...draft, upgrade_rem: e.target.checked })
                  }
                />{" "}
                REM · Nâng Studio lên Studio Sofa khi thiếu căn trống xuyên
                suốt, giữ nguyên tiền
              </label>
              <label>
                <input
                  type="checkbox"
                  disabled={data.audit === null}
                  checked={!!draft.assign_refined}
                  onChange={(e) =>
                    edit({ ...draft, assign_refined: e.target.checked })
                  }
                />{" "}
                Refined · Tự xếp đúng hạng trong kho riêng khi nguồn ghi rõ
                Refined
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={draft.alerts}
                  onChange={(e) => edit({ ...draft, alerts: e.target.checked })}
                />{" "}
                Đưa cảnh báo khẩn vào hàng đợi thông báo REM hiện có
              </label>
              <label>
                Phân tích AI tổng hợp có phí{" "}
                <select
                  value={draft.ai}
                  onChange={(e) =>
                    edit({ ...draft, ai: Number(e.target.value) })
                  }
                >
                  {["Tắt", "08h", "08h và 14h", "08h, 14h và 20h"].map(
                    (t, i) => (
                      <option key={i} value={i}>
                        {t}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <small>
                Chỉ áp dụng cho Director AI chạy nền. Mỗi khung tối đa một lượt,
                bắt đầu từ lần kiểm tra đầu trong khung. AI thủ công và
                Autopilot tính riêng.
              </small>
              <div className="m72checks">
                {roles.map((r) => (
                  <label key={r.id}>
                    <input
                      type="checkbox"
                      checked={draft.roles.includes(r.id)}
                      onChange={() =>
                        edit({
                          ...draft,
                          roles: draft.roles.includes(r.id)
                            ? draft.roles.filter((k) => k !== r.id)
                            : [...draft.roles, r.id],
                        })
                      }
                    />
                    {r.name}
                  </label>
                ))}
              </div>
              {(["rem", "refined"] as const).map((k) => (
                <label key={k}>
                  Mục tiêu Gross tháng · {businessNames[k]} (đ)
                  <input
                    type="number"
                    min="1"
                    max="1000000000000"
                    placeholder="Chưa đặt"
                    value={draft.targets[k] ?? ""}
                    onChange={(e) => {
                      const t = { ...draft.targets };
                      if (e.target.value) t[k] = Number(e.target.value);
                      else delete t[k];
                      edit({ ...draft, targets: t });
                    }}
                  />
                </label>
              ))}
              <button
                disabled={
                  busy ||
                  draft.version !== c.version ||
                  (draft.enabled && !draft.roles.length)
                }
                onClick={() => void perform(draft)}
              >
                Lưu cấu hình máy chủ
              </button>
              {draft.version !== c.version && (
                <p>
                  Đã có thay đổi từ thiết bị khác. Đóng rồi mở lại cấu hình.
                </p>
              )}
            </div>
          )}
          {data.advice && (
            <details>
              <summary>Kế hoạch AI toàn hệ thống · {stamp(data.at)}</summary>
              <p style={{ whiteSpace: "pre-wrap" }}>{data.advice}</p>
            </details>
          )}
          <details>
            <summary>Nhật ký 6 lần gần nhất</summary>
            {data.history.map((x) => (
              <details key={x.slot}>
                <summary>
                  {stamp(x.started)} · {label[x.status]} ·{" "}
                  {x.result?.tasks.filter(
                    (t) => scope === "all" || t.branch === scope,
                  ).length ?? "—"}{" "}
                  việc
                </summary>
                <p>{x.issue}</p>
                {x.result?.tasks
                  .filter((t) => scope === "all" || t.branch === scope)
                  .map((t) => (
                    <p key={t.id}>
                      <b>
                        {businessNames[t.branch]} · {t.title}
                      </b>{" "}
                      — {t.detail}
                    </p>
                  ))}
              </details>
            ))}
          </details>
        </>
      )}
      <button disabled={busy} onClick={() => void read()}>
        Đọc lại trạng thái
      </button>
    </section>
  );
}
