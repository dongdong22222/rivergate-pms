"use client";
import {Owners75a} from "./Owners75a";
import { dispatch73 } from "./dispatch73";
import { useState, useEffect, useMemo } from "react";
import type { Branch } from "../branches";
import type { Board } from "../model";
import { decisions, applySelection, type FullSnapshot } from "./fullSync";
import { scan, autoKey, autoStatus } from "./fullBridge";
import "./scheduleSync.css";
export default function ScheduleSync({
  actor,
  board,
  today,
  disabled,
  send,
  branch = "refined",
}: {
  branch?: Branch;
  actor: string;
  board: Board;
  today: string;
  disabled: boolean;
  send: (p: Record<string, unknown>) => Promise<boolean>;
}) {
  const [snapshot, S] = useState<FullSnapshot | null>(null),
    [busy, B] = useState(false),
    [msg, M] = useState(""),
    [selected, Q] = useState<string[]>([]),
    [open, O] = useState(true),
    [filter, F] = useState("diff"),
    [auto, A] = useState(false),
    [status, U] = useState("");
  useEffect(() => {
    const refresh = () => {
      try {
        A(localStorage.getItem(autoKey(actor, branch)) === "1");
        U(localStorage.getItem(autoStatus(actor, branch)) || "");
      } catch {}
    };
    refresh();
    const t = setInterval(refresh, 2000);
    return () => clearInterval(t);
  }, [actor, branch]);
  const preview = useMemo(
    () =>
      snapshot
        ? dispatch73(board, snapshot, today, branch, branch === "rem").actions
        : [],
    [board, snapshot, today, branch],
  );
  const rows = snapshot ? decisions(board, snapshot, today, branch) : [];
  const safe = rows.filter((x) => x.kind === "move" || x.kind === "import"),
    test = rows.filter((x) => x.kind === "cancel"),
    review = rows.filter((x) => x.kind === "review");
  const picked = rows.filter((x) => selected.includes(x.key) && x.next);
  const visible =
    filter === "all"
      ? rows
      : filter === "cancel"
        ? test
        : filter === "review"
          ? review
          : rows.filter((x) => x.kind !== "same");
  async function read() {
    B(true);
    M("");
    S(null);
    Q([]);
    try {
      S(await scan(actor, branch));
      M("Đã đọc. Kiểm tra và chọn đơn cần đồng bộ.");
    } catch (e) {
      M((e as Error).message);
    } finally {
      B(false);
    }
  }
  function toggleAuto() {
    const enable = !auto;
    if (
      enable &&
      !confirm(
        branch === "rem"
          ? "Tự nhập đơn OTA mới đủ điều kiện và cập nhật lịch đơn đã liên kết mỗi 5 phút? Không tự hủy, không sao chép thanh toán."
          : "Tự đồng bộ lịch các đơn đã liên kết mỗi 5 phút? Không nhập đơn mới hoặc hủy đơn tự động.",
      )
    )
      return;
    try {
      localStorage.setItem(autoKey(actor, branch), enable ? "1" : "0");
      A(enable);
      window.dispatchEvent(new Event("rem-refined-auto"));
    } catch {
      M("Không lưu được cấu hình trên Chrome.");
    }
  }
  async function apply() {
    if (!snapshot || Date.now() - snapshot.at > 300000) {
      M("Bản đọc quá 5 phút. Hãy đọc lại.");
      return;
    }
    const keys = picked.map((x) => x.key);
    if (!keys.length) return;
    const result = applySelection(board, rows, keys);
    if (result.error) {
      M(result.error + " · Chọn lại nhóm đơn hoặc xử lý xung đột.");
      return;
    }
    const cancel = picked.filter((x) => x.kind === "cancel").length;
    if (
      !confirm(
        "Đồng bộ " +
          (picked.length - cancel) +
          " đơn theo Noburi" +
          (cancel ? " và HỦY " + cancel + " đơn bạn xác nhận là test" : "") +
          "? Không xóa vĩnh viễn, không gửi ngược Noburi.",
      )
    )
      return;
    B(true);
    try {
      const ok = await send({
        op: branch === "rem" ? "remFullSync" : "refinedFullSync",
        mode: "manual",
        snapshot,
        keys,
        confirmCancel: cancel > 0,
      });
      if (ok) {
        Q([]);
        M(
          "Đã lưu " + picked.length + " thay đổi vào REM. Đọc lại để kiểm tra.",
        );
      } else M("Chưa lưu được. Kiểm tra thông báo REM.");
    } finally {
      B(false);
    }
  }
  return (
    <section className="sync34">
      {branch==="rem" && <Owners75a {...{actor,board,today,send,disabled:disabled||busy}}/>}
      <div className="sync34head">
        <div>
          <span className="sync34tag">
            {branch === "rem" ? "REM RIVERGATE" : "REFINED SAIGON RIVERGATE"}
          </span>
          <h2>Đồng bộ toàn bộ lịch Noburi</h2>
          <p>Ghép mã căn / ID đơn · Noburi → REM · Không ghi ngược.</p>
        </div>
        <button onClick={() => O(!open)}>{open ? "Thu gọn" : "Mở rộng"}</button>
      </div>
      {open && (
        <>
          <div className="sync34bar">
            <button
              className="sync34primary"
              disabled={busy || disabled}
              onClick={() => void read()}
            >
              {busy ? "Đang xử lý…" : "Đọc toàn bộ lịch"}
            </button>
            <a
              href="https://pms.noburi.vn/index.html"
              target="_blank"
              rel="noreferrer"
            >
              Mở Noburi ↗
            </a>
            <button disabled={busy} onClick={toggleAuto}>
              {auto ? "● Tự đồng bộ: Bật" : "○ Tự đồng bộ: Tắt"}
            </button>
            <span>
              {status ||
                (branch === "rem"
                  ? "Mỗi 5 phút · nhập đơn đủ điều kiện, cập nhật lịch · giữ Chrome và REM mở."
                  : "Mỗi 5 phút · chỉ đơn đã liên kết · giữ Chrome và REM mở.")}
            </span>
          </div>
          {msg && (
            <p role="status" className="sync34message">
              {msg}
            </p>
          )}
          {snapshot && (
            <>
              <details className="sync34message" open>
                <summary>
                  Xem thử tự xếp · {preview.length} đơn đã có trên lịch nội bộ
                </summary>
                <p>
                  Chỉ mô phỏng theo lần đọc, giả định bật tự xếp
                  {branch === "rem" ? " và nâng Studio lên Studio Sofa" : ""}.
                  Chưa tính đơn sắp nhập. Máy chủ kiểm tra lại khi tự đồng bộ.
                </p>
                {preview.map((x) => (
                  <p key={x.id}>
                    <b>
                      {x.id} · {x.code}
                    </b>{" "}
                    · {x.from === x.to ? x.to : x.from + " → " + x.to} ·{" "}
                    {x.start} → {x.end}
                  </p>
                ))}
                {!preview.length && (
                  <small>
                    Kiểm tra ngày đến, mã OTA, chủ đơn, trạng thái khóa, tiền đã
                    thu và căn còn trống xuyên suốt.
                  </small>
                )}
              </details>
              <div className="sync34stats">
                <div>
                  <strong>
                    {rows.filter((x) => x.kind === "same").length}
                  </strong>
                  Đã khớp
                </div>
                <div>
                  <strong>
                    {rows.filter((x) => x.kind === "move").length}
                  </strong>
                  Cập nhật lịch
                </div>
                <div>
                  <strong>
                    {rows.filter((x) => x.kind === "import").length}
                  </strong>
                  Nhập mới
                </div>
                <div>
                  <strong>{test.length}</strong>Đơn REM chưa liên kết
                </div>
                <div>
                  <strong>{review.length}</strong>Cần kiểm tra
                </div>
              </div>
              <div className="sync34bar">
                <label>
                  <input
                    type="checkbox"
                    checked={
                      safe.length > 0 &&
                      safe.every((x) => selected.includes(x.key))
                    }
                    onChange={(e) =>
                      Q(
                        e.target.checked
                          ? [
                              ...new Set([
                                ...selected,
                                ...safe.map((x) => x.key),
                              ]),
                            ]
                          : selected.filter(
                              (k) => !safe.some((x) => x.key === k),
                            ),
                      )
                    }
                    disabled={busy || disabled || !safe.length}
                  />{" "}
                  Chọn các đơn có thể đồng bộ
                </label>
                <select value={filter} onChange={(e) => F(e.target.value)}>
                  <option value="diff">Có khác biệt</option>
                  <option value="all">Tất cả</option>
                  <option value="cancel">Đơn chưa liên kết</option>
                  <option value="review">Cần kiểm tra</option>
                </select>
                <button
                  className="sync34primary"
                  onClick={() => void apply()}
                  disabled={busy || disabled || !picked.length}
                >
                  Xác nhận {picked.length} thay đổi
                </button>
              </div>
              <div className="sync34scroll">
                <table>
                  <thead>
                    <tr>
                      <th></th>
                      <th>Đơn / khách</th>
                      <th>Lịch REM</th>
                      <th>Lịch Noburi</th>
                      <th>Hành động</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((x) => (
                      <tr key={x.key}>
                        <td>
                          <input
                            aria-label={"Chọn " + x.id}
                            type="checkbox"
                            disabled={!x.next || busy || disabled}
                            checked={!!x.next && selected.includes(x.key)}
                            onChange={(e) =>
                              Q(
                                e.target.checked
                                  ? [...selected, x.key]
                                  : selected.filter((k) => k !== x.key),
                              )
                            }
                          />
                        </td>
                        <td>
                          <b>{x.id}</b>
                          <small>{x.name}</small>
                        </td>
                        <td>{x.local}</td>
                        <td>{x.remote}</td>
                        <td>
                          <b>
                            {
                              {
                                move: "Cập nhật",
                                import: "Nhập mới",
                                cancel: "Hủy đơn test",
                                review: "Kiểm tra",
                                same: "Khớp",
                              }[x.kind]
                            }
                          </b>
                          <small>{x.reason}</small>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!visible.length && <p>Không có dòng trong bộ lọc này.</p>}
              </div>
              <p className="sync34foot">
                Đọc {snapshot.pages} trang · bỏ qua {snapshot.excluded} Deluxe /
                thiếu ID. Không tự hủy, không sao chép thanh toán; đơn có tài
                chính hoặc không nhận diện được cần kiểm tra. Đơn test hủy từng
                dòng sau xác nhận, không xóa vĩnh viễn.
              </p>
            </>
          )}
        </>
      )}
    </section>
  );
}
