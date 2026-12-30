"use client";
import { useState } from "react";
import type { Board } from "../model";
import { scan } from "./fullBridge";
import type { FullSnapshot } from "./fullSync";
import { owners75a } from "./owner75a";
export function Owners75a({
  actor,
  board,
  today,
  disabled,
  send,
}: {
  actor: string;
  board: Board;
  today: string;
  disabled: boolean;
  send: (p: Record<string, unknown>) => Promise<boolean>;
}) {
  const [pair, set] = useState<[FullSnapshot, FullSnapshot] | null>(null),
    [busy, B] = useState(false),
    [msg, M] = useState(""),
    [ids, Q] = useState<string[]>([]);
  let rows: ReturnType<typeof owners75a> = [];
  let expired = false;
  if (pair)
    try {
      rows = owners75a(board, ...pair, today);
    } catch {
      expired = true;
    }
  async function load() {
    B(true);
    set(null);
    Q([]);
    M("Đang đọc REM rồi Refined…");
    try {
      const a = await scan(actor, "rem"),
        b = await scan(actor, "refined");
      const list = owners75a(board, a, b, today);
      set([a, b]);
      M(
        list.filter((x) => x.branch).length +
          "/" +
          list.length +
          " đơn khớp. Chưa lưu.",
      );
    } catch (e) {
      M(e instanceof Error ? e.message : "Không đọc được lịch");
    } finally {
      B(false);
    }
  }
  const matches = rows
    .filter((x) => x.branch && ids.includes(x.id))
    .map(({ id, branch }) => ({ id, branch }));
  async function save() {
    if (
      !pair ||
      !matches.length ||
      !confirm(
        "Ghi chủ cho " +
          matches.length +
          " đơn đã chọn (REM " +
          matches.filter((x) => x.branch === "rem").length +
          ", Refined " +
          matches.filter((x) => x.branch === "refined").length +
          ")? Số liệu theo chi nhánh sẽ thay đổi.",
      )
    )
      return;
    B(true);
    try {
      if (
        await send({
          op: "owner75a",
          matches,
          rem: pair[0],
          ref: pair[1],
          confirm: true,
        })
      ) {
        set(null);
        Q([]);
        M("Đã lưu. Đợi kế hoạch mới trước khi đối chiếu giá.");
      } else M("Chưa lưu, kiểm tra thông báo.");
    } catch {
      M("Đọc lại PMS để xác nhận kết quả.");
    } finally {
      B(false);
    }
  }
  return (
    <details style={{ padding: 12 }}>
      <summary>Đối chiếu chủ đơn cũ · REM và Refined</summary>
      <p>
        Chỉ cập nhật nhãn chi nhánh sau khi Admin duyệt. Không chuyển căn, không
        sửa tiền.
      </p>
      <button type="button" disabled={busy || disabled} onClick={load}>
        Đọc hai lịch
      </button>{" "}
      {expired ? "Kết quả hết hạn. Đọc lại hai lịch." : msg}
      {!!rows.length && (
        <>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              Q(
                rows
                  .filter((x) => x.branch)
                  .slice(0, 100)
                  .map((x) => x.id),
              )
            }
          >
            Chọn đơn khớp (tối đa 100)
          </button>
          <div style={{ maxHeight: 280, overflow: "auto" }}>
            {rows.map((x) => (
              <label style={{ display: "block", padding: 5 }} key={x.id}>
                <input
                  type="checkbox"
                  checked={ids.includes(x.id)}
                  disabled={busy || !x.branch}
                  onChange={(e) =>
                    Q(
                      e.target.checked
                        ? [...ids, x.id].slice(0, 100)
                        : ids.filter((i) => i !== x.id),
                    )
                  }
                />{" "}
                {x.id} · {x.code} · {x.type} · {x.start} → {x.end} ·{" "}
                <b>{x.branch?.toUpperCase() || x.reason}</b>
              </label>
            ))}
          </div>
          <button
            type="button"
            disabled={busy || disabled || !matches.length}
            onClick={save}
          >
            Duyệt và lưu {matches.length} đơn
          </button>
        </>
      )}
    </details>
  );
}
