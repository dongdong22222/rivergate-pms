"use client";
import { useState } from "react";
import { kinds } from "./schedule";
const codes =
  "A4.06 A4.08 A4.10 A4.14 A6.07 A6.08 B6.46 B07.11 B7.16 B07.17 B07.19 B07.21 B08.08 B08.20 B09.10 B10.06 B11.03 B14.08 B14.19 B15.16 B15.24 B15.31 B16.01 B16.04 B16.05 B17.04 B17.05 B17.06 B17.07 B17.14 B17.27 B17.15 B18.16 B18.32 B19.09 B19.14 B19.21 B19.27 B20.02 B20.03 B20.06 B20.07 B20.19 A10.04 A13.04 B24.02 B24.11 A27.01 B26.05 B32.05 A8.08 A27.08 B22.03 B22.10 B30.04 B32.09".split(
    " ",
  );
const sofas =
  "A4.08 A4.10 A4.14 A6.07 B6.46 B07.21 B11.03 B15.16 B15.31 B16.01 B16.05 B19.09 B19.21 B20.03 B20.19".split(
    " ",
  );
const two = "A10.04 A13.04 B24.02 B24.11 A27.01 B26.05 B32.05".split(" ");
const three = "A8.08 A27.08 B22.03 B22.10 B30.04 B32.09".split(" ");
const preset = Object.fromEntries(
  codes.map((c) => [
    c,
    two.includes(c)
      ? "2PN"
      : three.includes(c)
        ? "3PN"
        : sofas.includes(c)
          ? "Studio sofa"
          : "Studio",
  ]),
);
export const codeKey = (s: string) =>
  s
    .toUpperCase()
    .replace(/\s/g, "")
    .replace(/^([AB])0+(\d)/, "$1$2")
    .replace(/\.0+(\d)/, ".$1");
type Item = { code: string; type: string };
export default function ImportRooms({
  existing,
  submit,
}: {
  existing: (Item & { kind: string })[];
  submit: (a: Item[]) => boolean;
}) {
  const [open, O] = useState(false),
    [mode, M] = useState("2PN"),
    [values, V] = useState<Record<string, string>>(() => preset);
  const old = (c: string) =>
    existing.find((x) => codeKey(x.code) === codeKey(c));
  const fresh = codes.filter((c) => !old(c)),
    ready = fresh
      .filter((c) => values[c])
      .map((code) => ({ code, type: values[code] }));
  const conflicts = codes.filter(
    (c) =>
      old(c) && (old(c)?.type !== preset[c] || old(c)?.kind === "external"),
  );
  const missing = fresh.length - ready.length;
  const styles =
    "rounded-lg px-3 py-2 text-sm border border-teal-200 disabled:opacity-40 cursor-pointer";
  const selected = styles + " bg-teal-700 text-white";
  return (
    <div className="mb-3">
      <button className={selected} onClick={() => O(!open)}>
        {open ? "Đóng bảng nhập" : "Nhập nhanh 56 căn RVG"}
      </button>
      {open && (
        <section className="mt-3 rounded-xl border border-teal-100 bg-white p-4 text-sm">
          <h2 className="text-lg font-semibold">
            Kiểm tra danh sách RiverGate
          </h2>
          <p className="my-2">
            Danh sách gốc gồm 28 Studio, 15 Studio sofa, 7 căn 2PN và 6 căn 3PN.
            Chọn loại rồi bấm từng mã căn để gán. Bấm lại cùng loại để bỏ chọn.
          </p>
          {!!conflicts.length && (
            <p className="my-3 text-amber-800">
              Các căn sau đã tồn tại với loại khác hoặc thuộc Host. Kiểm tra thủ
              công trước khi xếp lịch.{" "}
              {conflicts
                .map((c) => c + " (" + old(c)?.type + " → " + preset[c] + ")")
                .join(", ")}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {kinds.map((t) => (
              <button
                key={t}
                className={mode === t ? selected : styles}
                onClick={() => M(t)}
              >
                {t} · {ready.filter((r) => r.type === t).length}
              </button>
            ))}
            <button
              className={styles}
              disabled={!missing}
              onClick={() =>
                V({
                  ...values,
                  ...Object.fromEntries(
                    fresh.filter((c) => !values[c]).map((c) => [c, "Studio"]),
                  ),
                })
              }
            >
              Gán Studio cho {missing} căn chưa chọn
            </button>
            <button className={styles} onClick={() => V(preset)}>
              Đặt lại lựa chọn
            </button>
          </div>
          <div className="my-3 grid max-h-[46vh] grid-cols-3 gap-2 overflow-auto sm:grid-cols-5 xl:grid-cols-8">
            {codes.map((c) => {
              const prev = old(c),
                t = values[c];
              return (
                <button
                  key={c}
                  disabled={!!prev}
                  onClick={() => V({ ...values, [c]: mode === t ? "" : mode })}
                  className="rounded-lg border border-slate-200 p-2 text-left"
                  style={{
                    background: prev
                      ? "#eef0f3"
                      : (
                          {
                            Studio: "#d8f5ed",
                            "Studio sofa": "#dbedff",
                            "2PN": "#ffedd3",
                            "3PN": "#f0e5ff",
                          } as Record<string, string>
                        )[t] || "white",
                  }}
                >
                  <strong>{c}</strong>
                  <small className="block">
                    {prev
                      ? (prev.kind === "external" ? "Host" : "Đã có") +
                        " · " +
                        prev.type
                      : t || "Chưa chọn"}
                  </small>
                </button>
              );
            })}
          </div>
          <p>
            Giữ nguyên {codes.length - fresh.length} căn trùng. Bỏ qua {missing}{" "}
            căn chưa chọn. Căn mới sẽ hoạt động ngay, tiền thuê tạm để 0 đ.
          </p>
          <button
            className={selected + " mt-3"}
            disabled={!ready.length}
            onClick={() => {
              if (
                confirm(
                  "Thêm " +
                    ready.length +
                    " căn nội bộ vào lịch? Kiểm tra loại căn và trạng thái hoạt động trước khi dùng tồn phòng.",
                ) &&
                submit(ready)
              )
                O(false);
            }}
          >
            Thêm {ready.length} căn đã chọn
          </button>
        </section>
      )}
    </div>
  );
}
