"use client";
import { gate76 } from "./gate76";
import { useState, useEffect, useRef } from "react";
import { agents } from "../agents/service";
import type { Branch } from "../branches";
import "./control75.css";
type Detail = { room: string; date: string; old: number; rate: number };
export type Health75 = {
  note?: string;
  ver?: string;
  stockEnabled?: boolean;
  stockNote?: string;
  write?: boolean;
  enabled?: boolean;
  uncertain?: boolean;
  history?: { at: number; verified: boolean; details: Detail[] }[];
};
type Check = {
  ok: boolean;
  allowed: string[];
  rows?: { room: string; date: string; rate: number }[];
  reasons?: Record<string, number>;
};
type Probe = (
  body: object,
) => Promise<Health75 & { report?: { why: string[] }[] }>;
const time = (n: number) =>
  new Date(n).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
const explain = (s: string) =>
  (
    ({
      busy: "Tiện ích bận",
      actor: "Khác tài khoản Admin hoặc chưa gắn tài khoản",
      consent: "Chưa cho phép đọc",
      login: "Cần đăng nhập Noburi",
      network: "Không đọc được Noburi",
      mapping: "Liên kết phòng chưa khớp",
      branch: "Sai chi nhánh",
    }) as Record<string, string>
  )[s] || s;
export default function Trace75({
  branch,
  actor,
  summary76,
  id,
  probe,
  policy,
  status,
  receipt,
  refresh,
  live,
}: {
  branch: Branch;
  actor?: string;
  summary76?: string;
  id?: string;
  probe: Probe;
  policy: {
    enabled: boolean;
    autoSend?: boolean;
    floors: Record<string, number | undefined>;
    up: number;
    down: number;
  };
  status: string;
  receipt: string;
  refresh: number;
  live?: { id: string; server: string; remote: string };
}) {
  const [ext, X] = useState<Health75>({}),
    [busy, B] = useState(false),
    [at, A] = useState(0),
    [gate, G] = useState(""),
    [remote, N] = useState(""),
    [notes, L] = useState<string[]>([]);
  const rem = branch === "rem",
    ref = useRef(probe);
  useEffect(() => {
    ref.current = probe;
  });
  useEffect(() => {
    let active = true;
    if (!rem) return;
    const load = async () => {
      try {
        const v = await ref.current({ cmd: "status75c" });
        if (active) X(v);
      } catch {
        if (active) X({ note: "Kiểm tra tiện ích 1.9.5 và tài khoản Chrome" });
      }
    };
    void load();
    const timer = setInterval(load, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [refresh, rem]);
  const seq = useRef(0);
  useEffect(() => {
    seq.current++;
    A(0);
    G("");
    N("");
    L([]);
    B(false);
  }, [id]);
  useEffect(() => {
    if (!at || busy) return;
    const timer = setTimeout(() => {
      A(0);
      G("");
      N("");
      L([]);
    }, 90000);
    return () => clearTimeout(timer);
  }, [at, busy]);
  async function inspect() {
    const n = ++seq.current;
    B(true);
    G("");
    N("");
    L([]);
    A(Date.now());
    try {
      if (!id) throw Error("Chưa có kế hoạch");
      const v =
        rem && actor
          ? await gate76<Check>(actor, id)
          : await agents<Check>({ op: "gate", version: 753, branch, id });
      if (n !== seq.current) return;
      const count = v.allowed.length;
      G(count + " ô qua máy chủ");
      const reasons = Object.entries(v.reasons || {}).map(
        ([k, n]) => k + " · " + n,
      );
      L(reasons);
      if (rem && v.rows?.length) {
        const x = await probe({
          cmd: "audit75",
          rows: v.rows,
          up: policy.up,
          down: policy.down,
          floors: Object.fromEntries(
            Object.entries(policy.floors).map(([k, v]) => [
              k,
              Math.ceil(Number(v) / 0.6),
            ]),
          ),
        });
        if (n !== seq.current) return;
        if (!x.report || x.report.length !== count)
          throw Error(explain(x.note || "Thiếu kết quả Noburi"));
        const bad: Record<string, number> = {};
        for (const y of x.report)
          if (y.why.length) bad[y.why[0]] = (bad[y.why[0]] || 0) + 1;
        N(x.report.filter((y) => !y.why.length).length + " ô cần gửi giá");
        L([...reasons, ...Object.entries(bad).map(([k, n]) => k + " · " + n)]);
      }
    } catch (e) {
      if (n === seq.current)
        L((prev) => [...prev, e instanceof Error ? e.message : "Lỗi kiểm tra"]);
    } finally {
      if (n === seq.current) B(false);
    }
  }
  const latest = live?.id === id ? live : undefined,
    serverText = gate || (!at ? latest?.server : ""),
    remoteText = remote || (!at ? latest?.remote : "");
  const ready = policy.enabled && policy.autoSend,
    checked = ext.history?.find((v) => v.verified);
  return (
    <section className="v75card">
      <div className="v75tools">
        <h3>{rem ? "REM Rivergate" : "Refined Saigon"} · Theo dõi gửi giá</h3>
        <button type="button" disabled={busy} onClick={() => void inspect()}>
          {busy ? "Đang đọc…" : "Kiểm tra chỉ đọc"}
        </button>
      </div>
      {rem && (
        <div
          style={{
            background: "#edf8f5",
            borderRadius: 10,
            padding: 12,
            marginBottom: 10,
            lineHeight: 1.6,
          }}
        >
          <strong>V7.6 · Tồn phòng REM</strong> ·{" "}
          {ext.stockEnabled ? "Cho phép giảm tồn" : "Chưa bật giảm tồn"}
          <br />
          {summary76 ||
            ext.stockNote ||
            "Giá và tồn được kiểm tra riêng. Không tự mở bán."}
        </div>
      )}
      <div className="v75steps">
        <div data-state={ready ? "ok" : "warn"}>
          <small>01 · Cấu hình giá</small>
          <b>{ready ? "Cho phép gửi" : "Đang tắt"}</b>
        </div>
        <div
          data-state={
            serverText && !serverText.startsWith("0 ")
              ? "ok"
              : serverText || (at && !busy)
                ? "warn"
                : ""
          }
        >
          <small>02 · Giá sàn & PMS</small>
          <b>
            {serverText ||
              (!at ? "Chưa kiểm tra" : busy ? "Đang đọc" : "Chưa qua")}
          </b>
        </div>
        {rem && (
          <>
            <div data-state={ext.uncertain || !ext.enabled ? "warn" : "ok"}>
              <small>03 · Chrome {ext.ver}</small>
              <b>
                {ext.note
                  ? explain(ext.note)
                  : ext.uncertain
                    ? "Kiểm tra lệnh cũ"
                    : ext.enabled && ext.write
                      ? "Đã cấp quyền"
                      : "Chưa cấp quyền"}
              </b>
            </div>
            <div
              data-state={
                remoteText ? (remoteText.startsWith("0 ") ? "warn" : "ok") : ""
              }
            >
              <small>04 · Tồn & liên kết</small>
              <b>{remoteText || "Chưa đối chiếu"}</b>
            </div>
          </>
        )}
        <div data-state={checked || receipt ? "ok" : ""}>
          <small>{rem ? "05" : "03"} · Lần khớp gần nhất</small>
          <b>
            {checked
              ? checked.details.length + " ô · " + time(checked.at)
              : receipt || "Chưa có biên nhận"}
          </b>
        </div>
      </div>
      <p role="status">
        <strong>Tự gửi · </strong>
        {ready
          ? status || "Đợi kiểm tra tự động"
          : "Chưa bật cả kế hoạch và tự gửi trong cấu hình giá."}
      </p>
      {!!at && (
        <p>
          <strong>Kiểm tra riêng lúc {time(at)}</strong> ·{" "}
          {notes.join(" · ") || "Không ghi giá trong lượt kiểm tra này."}
        </p>
      )}
      <small>
        Giữ tab chi nhánh trên VPS. Kiểm tra chỉ đọc không dừng lịch tự gửi.
        Noburi xác nhận giá gốc, giá hiển thị trên OTA cần kiểm tra riêng.
      </small>
      {rem && (
        <details>
          <summary>
            Lịch sử giá gốc trên Chrome này · {ext.history?.length || 0} lượt
          </summary>
          {ext.history?.map((batch) => (
            <details key={batch.at}>
              <summary>
                {time(batch.at)} ·{" "}
                {batch.verified
                  ? "Đã khớp"
                  : "Chưa xác minh, kiểm tra trước khi gửi lại"}{" "}
                · {batch.details.length} ô
              </summary>
              {batch.details.map((y) => (
                <div className="v75line" key={y.room + y.date}>
                  <b>
                    {y.room} · {y.date}
                  </b>{" "}
                  {y.old.toLocaleString("vi-VN")} →{" "}
                  {y.rate.toLocaleString("vi-VN")} đ
                </div>
              ))}
            </details>
          ))}
        </details>
      )}
    </section>
  );
}
