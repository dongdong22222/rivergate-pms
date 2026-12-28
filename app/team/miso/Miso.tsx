"use client";
import { useEffect, useState, useRef, useId } from "react";

import "./miso.css";
export function Cat({ mode = "idle" }: { mode?: string }) {
  const id = useId().replace(/[^a-z0-9]/gi, ""),
    url = (s: string) => "url(#miso" + id + s + ")",
    work = mode === "type",
    pull = mode === "pull" || mode === "tired",
    happy = mode === "yay";
  return (
    <svg
      className="m74cat"
      data-mode={mode}
      viewBox="0 0 120 120"
      aria-hidden="true"
    >
      <defs>
        {[
          ["shell", "#ffffff", "#a6c8d5"],
          ["glass", "#23435b", "#081827"],
          ["mint", "#99fff0", "#13b79e"],
          ["gold", "#ffe9a3", "#ff9454"],
        ].map(([a, b, c]) => (
          <linearGradient key={a} id={"miso" + id + a} x2=".35" y2="1">
            <stop stopColor={b} />
            <stop offset="1" stopColor={c} />
          </linearGradient>
        ))}
      </defs>
      <ellipse cx="60" cy="109" rx="38" ry="5" fill="#072534" opacity=".19" />
      <g
        stroke="#15384a"
        strokeWidth="2.7"
        strokeLinejoin="round"
        strokeLinecap="round"
        fill={url("shell")}
      >
        <g className="m74tail">
          <path d="M77 95Q110 103 108 75" strokeWidth="10" fill="none" />
          <path
            d="M77 95Q110 103 108 75"
            stroke="#71e3d6"
            strokeWidth="5"
            fill="none"
          />
          <circle cx="108" cy="75" r="6" fill={url("gold")} />
        </g>
        {[36, 67].map((x, i) => (
          <rect
            className={"m74leg" + i}
            key={x}
            x={x}
            y="95"
            width="19"
            height="13"
            rx="6"
          />
        ))}
        <rect x="34" y="61" width="53" height="40" rx="18" />
        <path fill={url("mint")} d="M36 73Q59 82 85 73L82 83Q60 91 39 82Z" />
        <circle cx="60" cy="84" r="7" fill={url("gold")} />
        <path d="M60 82v4" strokeWidth="2" />
        <g className="m74head">
          <path d="M21 46Q13 7 24 8Q36 10 49 23H74Q91 6 99 9Q105 12 99 48Z" />
          <path
            fill="#ffad92"
            stroke="none"
            d="M24 17L26 34L41 27ZM96 17L78 28L95 35Z"
          />
          <rect x="13" y="22" width="94" height="53" rx="25" />
          <rect x="9" y="41" width="9" height="19" rx="4" fill={url("mint")} />
          <rect
            x="102"
            y="41"
            width="9"
            height="19"
            rx="4"
            fill={url("mint")}
          />
          <rect
            x="22"
            y="30"
            width="76"
            height="38"
            rx="18"
            fill={url("glass")}
          />
          <path
            stroke="#ffffff"
            opacity=".24"
            fill="none"
            d="M30 42Q33 34 48 34"
          />
          <g className="m74eyes" stroke="#78ffea" fill="none" strokeWidth="5">
            {happy ? (
              <path d="M36 50q6-12 12 0M72 50q6-12 12 0" />
            ) : mode === "tired" ? (
              <path d="M36 44l11 5-11 4M84 44l-11 5 11 4" />
            ) : (
              <path d="M42 44v8M78 44v8" />
            )}
          </g>
          <path
            d="M53 53q3 6 7 0q4 6 7 0"
            stroke="#b1fff3"
            strokeWidth="2.5"
            fill="none"
          />
          <path stroke="#ff9a97" d="M33 56h5M82 56h5" />
          <path d="M56 25h8" stroke="#079f90" />
          {mode === "tired" && (
            <path
              className="m74drop"
              fill="#7bd6ff"
              strokeWidth="1.7"
              d="M100 16q-13 16 0 16q12 0 0-16"
            />
          )}
        </g>
        {work && (
          <g>
            <path d="M22 94h76l6 9H16Z" fill="#7395b1" />
            <rect
              x="23"
              y="78"
              width="74"
              height="26"
              rx="5"
              fill={url("glass")}
            />
            <path d="M53 91h14m-7-5v10" stroke="#8bffdd" />
          </g>
        )}
        <g className="m74arms">
          {[0, 1].map((i) => (
            <g className={"m74paw" + i} key={i}>
              <path
                d={
                  pull
                    ? i
                      ? "M80 78L47 88"
                      : "M36 77L18 88"
                    : i
                      ? "M83 78L93 88"
                      : "M37 78L27 88"
                }
                strokeWidth="9"
              />
              <circle
                cx={pull ? 18 + i * 29 : 27 + i * 66}
                cy={pull ? 88 : 85}
                r="9"
              />
            </g>
          ))}
        </g>
        {mode === "sale" && (
          <g transform="rotate(-12 61 88)">
            <path d="M35 78H78L89 89L78 101H35Z" fill={url("gold")} />
            <circle cx="78" cy="89" r="2" fill="#123" />
            <path fill="none" d="M43 94l8-8 6 4 10-8m-6 0h6v6" />
          </g>
        )}
      </g>
    </svg>
  );
}
export function action74(s: string) {
  if (typeof window !== "undefined")
    window.dispatchEvent(new CustomEvent("rem:miso", { detail: s }));
}
export function Miso({
  orders,
  tab,
  actor,
  motion,
}: {
  orders: { id: string; status: string }[];
  tab: string;
  actor: string;
  motion: boolean;
}) {
  const [ready, R] = useState(false),
    [hide, H] = useState(false),
    [note, N] = useState(""),
    [pull, P] = useState(""),
    [rate, S] = useState(""),
    [side, D] = useState(false);
  const prev = useRef<Set<string> | null>(null),
    body = useRef<HTMLDivElement>(null),
    rope = useRef<SVGPathElement>(null),
    key = "miso74." + actor;
  useEffect(() => {
    R(true);
    try {
      H(localStorage.getItem(key) === "off");
    } catch {}
  }, [key]);
  useEffect(() => {
    const seen = prev.current;
    prev.current = new Set(orders.map((x) => x.id));
    if (!seen) return;
    const count = orders.filter(
      (x) => !seen.has(x.id) && x.status !== "Đã hủy",
    ).length;
    if (count) {
      N(count + " đơn vừa vào lịch");
      const t = setTimeout(() => N(""), 4500);
      return () => clearTimeout(t);
    }
  }, [orders]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => N(""), 4500);
    return () => clearTimeout(t);
  }, [note]);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const event = (e: Event) => {
      clearTimeout(t);
      S((e as CustomEvent).detail);
      t = setTimeout(
        () => S(""),
        (e as CustomEvent).detail === "Đang kiểm tra gửi giá" ? 90000 : 4200,
      );
    };
    window.addEventListener("rem:miso", event);
    return () => {
      clearTimeout(t);
      window.removeEventListener("rem:miso", event);
    };
  }, []);
  useEffect(() => {
    if (
      !motion ||
      hide ||
      tab !== "Lịch" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    let drag = false,
      x = 0,
      y = 0,
      px = 0,
      py = 0,
      frame = 0,
      effort = 0,
      last = 0,
      dir = 1;
    const draw = () => {
      if (!drag) return;
      const X = Math.max(43, Math.min(innerWidth - 43, x + dir * 99)),
        Y = Math.max(48, Math.min(innerHeight - 48, y - 50));
      px += (X - px) * 0.19;
      py += (Y - py) * 0.19;
      if (body.current)
        body.current.style.transform =
          "translate3d(" +
          (px - 40) +
          "px," +
          (py - 40) +
          "px,0) scaleX(" +
          dir +
          ")";
      const ax = px - 27 * dir,
        ay = py + 18;
      rope.current?.setAttribute(
        "d",
        "M" +
          ax +
          " " +
          ay +
          " Q" +
          (ax + x) / 2 +
          " " +
          ((ay + y) / 2 + Math.max(2, 19 - Math.abs(Y - py) * 0.34)) +
          " " +
          x +
          " " +
          y,
      );
      frame = requestAnimationFrame(draw);
    };
    const start = (e: DragEvent) => {
      if (
        !(e.target instanceof Element) ||
        !e.target.closest(".workspace [draggable=true]")
      )
        return;
      drag = true;
      x = px = e.clientX;
      y = py = e.clientY;
      dir = x > innerWidth - 150 ? -1 : 1;
      last = performance.now();
      effort = 0;
      P("pull");
      draw();
    };
    const move = (e: DragEvent) => {
      if (!drag || (!e.clientX && !e.clientY)) return;
      effort += Math.abs(e.clientY - y) + Math.abs(e.clientX - x) * 0.4;
      x = e.clientX;
      y = e.clientY;
      if (x > innerWidth - 64) dir = -1;
      else if (x < 64) dir = 1;
      if (effort > 310 || performance.now() - last > 1350) P("tired");
    };
    const stop = () => {
      drag = false;
      cancelAnimationFrame(frame);
      P("");
    };
    document.addEventListener("dragstart", start, true);
    document.addEventListener("dragover", move, true);
    document.addEventListener("dragend", stop, true);
    document.addEventListener("drop", stop, true);
    window.addEventListener("blur", stop);
    return () => {
      stop();
      document.removeEventListener("dragstart", start, true);
      document.removeEventListener("dragover", move, true);
      document.removeEventListener("dragend", stop, true);
      document.removeEventListener("drop", stop, true);
      window.removeEventListener("blur", stop);
    };
  }, [tab, motion, hide]);
  if (!ready) return null;
  const text = note || rate;
  return (
    <div className="m74float" data-reduce={!motion}>
      {pull && (
        <>
          <svg className="m74rope">
            <path
              ref={rope}
              fill="none"
              stroke="#f9a947"
              strokeWidth="3.5"
              strokeDasharray="6 2"
              strokeLinecap="round"
            />
          </svg>
          <div ref={body} className="m74pull">
            <Cat mode={pull} />
          </div>
        </>
      )}
      {!pull && (
        <div className="m74dock" data-left={side}>
          {text && (
            <span role="status" className="m74note">
              {note ? "✦ " : ""}
              {text}
            </span>
          )}
          {!hide && note && (
            <div className="m74burst">
              {Array.from({ length: 16 }, (_, i) => (
                <i
                  key={i}
                  style={{ transform: "rotate(" + i * 22.5 + "deg)" }}
                />
              ))}
            </div>
          )}
          <button
            type="button"
            className="m74switch"
            aria-label={hide ? "Hiện mèo Miso" : "Thu gọn mèo Miso"}
            title={hide ? "Hiện Miso" : "Thu gọn Miso"}
            onClick={() => {
              H(!hide);
              try {
                localStorage.setItem(key, hide ? "on" : "off");
              } catch {}
            }}
          >
            {hide ? (
              "🐾"
            ) : (
              <Cat
                mode={
                  note
                    ? "yay"
                    : rate
                      ? "sale"
                      : tab === "Dashboard" || tab === "AI Agents"
                        ? "type"
                        : "idle"
                }
              />
            )}
          </button>
          {!hide && (
            <button
              className="m74side"
              aria-label="Đổi cạnh cho Miso"
              onClick={() => D(!side)}
            >
              ↔
            </button>
          )}
        </div>
      )}
    </div>
  );
}
export function Track({
  stage,
  label,
  working,
}: {
  stage: number;
  label: string;
  working: boolean;
}) {
  const [run, F] = useState(false);
  useEffect(() => {
    F(true);
    const t = setTimeout(() => F(false), 470);
    return () => clearTimeout(t);
  }, [stage]);
  return (
    <div className="m74rail">
      <div role="status">Miso　·　{label}</div>
      <div className="m74track">
        <div className="m74runner" style={{ left: 2 + stage * 24 + "%" }}>
          <Cat
            mode={
              run
                ? "run"
                : working
                  ? "type"
                  : stage === 4 && label === "Hoàn thành"
                    ? "yay"
                    : "idle"
            }
          />
        </div>
        {[0, 1, 2, 3, 4].map((i) => (
          <i key={i} data-done={i <= stage} />
        ))}
      </div>
      <div className="m74labels">
        <span>Đọc PMS</span>
        <span>Kiểm tra</span>
        <span>Kế hoạch</span>
        <span>Lưu</span>
        <span>Kết quả</span>
      </div>
    </div>
  );
}
