"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { State } from "../model";
import { vnDay } from "../ledger";
import { notices, clock, type Notice } from "./rules";
import "./center.css";

const filters = [
  "Tất cả",
  "Khẩn cấp",
  "Lưu trú",
  "Vận hành",
  "Tài chính",
  "Căn hộ",
] as const;
const titles = ["Khẩn cấp", "Cần xử lý", "Nhắc việc"];
function get(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function store(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {}
}
function loadRead(key: string) {
  try {
    const ids = JSON.parse(get(key) || "[]");
    return new Set<string>(Array.isArray(ids) ? ids : []);
  } catch {
    return new Set<string>();
  }
}
function play(c: AudioContext) {
  if (c.state !== "running") return;
  for (const [delay, hz] of [
    [0, 660],
    [0.12, 880],
  ]) {
    const o = c.createOscillator(),
      volume = c.createGain(),
      t = c.currentTime + delay;
    o.frequency.value = hz;
    volume.gain.setValueAtTime(0.001, t);
    volume.gain.exponentialRampToValueAtTime(0.075, t + 0.016);
    volume.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    o.connect(volume);
    volume.connect(c.destination);
    o.start(t);
    o.stop(t + 0.45);
  }
}
function Bell() {
  return (
    <svg
      aria-hidden="true"
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 6 2.5 8H3.5C3.5 15 6 15 6 9ZM10 20q2 3 4 0M12 2v1" />
    </svg>
  );
}
export default function Center({
  state,
  open,
}: {
  state: State;
  open: (n: Notice) => boolean;
}) {
  const uid = "rem.v19." + state.me.user_id,
    key = uid + ".read";
  const [now, tick] = useState(() => new Date()),
    [sound, toggle] = useState(() => get(uid + ".sound") !== "off"),
    [blocked, block] = useState(false);
  const [seen, mark] = useState(() => loadRead(key)),
    [filter, select] = useState<string>("Tất cả"),
    [only, unread] = useState(false),
    [limit, more] = useState(35);
  const modal = useRef<HTMLDialogElement>(null),
    audio = useRef<AudioContext | null>(null),
    last = useRef<Set<string> | null>(null);
  const day = vnDay(now.toISOString()),
    time = clock(now);
  const items = useMemo(
    () => notices(state.board, state.me, day, time),
    [state, day, time],
  );
  const [showing, show] = useState(false);
  const bundle = (n: Notice) =>
    n.group === "Căn hộ" ? n.title.split(" · ").at(-1)! : n.id;
  const count = new Set(items.filter((x) => !seen.has(x.id)).map(bundle)).size;
  const urgent = items.filter((x) => !x.level).length;
  const list = showing
    ? items.filter(
        (n) =>
          (!only || !seen.has(n.id)) &&
          (filter === "Tất cả" ||
            filter === n.group ||
            (filter === "Khẩn cấp" && !n.level)),
      )
    : [];
  const batches = new Map<string, Notice[]>();
  for (const n of list) {
    const label = bundle(n);
    if (!batches.has(label)) batches.set(label, []);
    batches.get(label)!.push(n);
  }
  function read(ids: string[]) {
    const next = new Set([...loadRead(key), ...seen, ...ids]);
    const keep = items.filter((x) => next.has(x.id)).map((x) => x.id);
    store(key, JSON.stringify(keep));
    mark(new Set(keep));
  }
  function unlock(preview: boolean) {
    try {
      const ctx = audio.current ?? (audio.current = new AudioContext());
      void ctx
        .resume()
        .then(() => {
          block(ctx.state !== "running");
          if (preview) play(ctx);
        })
        .catch(() => block(true));
    } catch {
      block(true);
    }
  }
  useEffect(() => {
    const sync = () => tick(new Date());
    const interval = setInterval(sync, 30000);
    const other = (e: StorageEvent) => {
      if (e.key === key) mark(loadRead(key));
      if (e.key === uid + ".sound") toggle(e.newValue !== "off");
    };
    window.addEventListener("storage", other);
    window.addEventListener("focus", sync);
    return () => {
      clearInterval(interval);
      window.removeEventListener("storage", other);
      window.removeEventListener("focus", sync);
      void audio.current?.close();
      audio.current = null;
    };
  }, [key, uid]);
  useEffect(() => {
    if (!sound) return;
    const init = () => {
      if (audio.current?.state !== "running") unlock(false);
    };
    window.addEventListener("click", init);
    window.addEventListener("keydown", init);
    return () => {
      window.removeEventListener("click", init);
      window.removeEventListener("keydown", init);
    };
  }, [sound]);
  useEffect(() => {
    const prev = last.current;
    const active = new Set(items.map((x) => x.id));
    last.current = active;
    if (
      prev &&
      sound &&
      audio.current &&
      items.some(
        (x) => x.group !== "Lưu trú" && !prev.has(x.id) && !seen.has(x.id),
      )
    )
      play(audio.current);
    if ([...seen].some((id) => !active.has(id))) {
      const kept = [...seen].filter((id) => active.has(id));
      mark(new Set(kept));
      store(key, JSON.stringify(kept));
    }
  }, [items, key, seen, sound]);
  useEffect(() => {
    if (showing && !modal.current?.open) modal.current?.showModal();
  }, [showing]);
  const close = () => modal.current?.close();
  return (
    <>
      <button
        type="button"
        className="remBell"
        aria-label={"Thông báo · " + count + " chưa đọc"}
        title="Trung tâm thông báo"
        onClick={() => {
          tick(new Date());
          select("Tất cả");
          unread(false);
          more(35);
          show(true);
        }}
      >
        <Bell />
        {count > 0 && <b>{count > 99 ? "99+" : count}</b>}
      </button>
      {showing && (
        <dialog
          onClose={() => show(false)}
          className="remCenter"
          ref={modal}
          aria-labelledby="remAlertTitle"
          onKeyDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <div className="remPanel">
            <div className="remAlertTop">
              <div>
                <h2 id="remAlertTitle">Thông báo</h2>
                <p>
                  {count} chưa đọc · {urgent} khẩn cấp
                </p>
              </div>
              <button
                className="remX"
                type="button"
                aria-label="Đóng thông báo"
                onClick={close}
              >
                ×
              </button>
            </div>
            <div className="remModes">
              {filters
                .filter(
                  (f) =>
                    f === "Tất cả" ||
                    f === "Khẩn cấp" ||
                    items.some((x) => x.group === f),
                )
                .map((f) => (
                  <button
                    key={f}
                    aria-pressed={filter === f}
                    onClick={() => {
                      select(f);
                      more(35);
                    }}
                  >
                    {f}
                  </button>
                ))}
            </div>
            <div className="remRead">
              <label>
                <input
                  type="checkbox"
                  checked={only}
                  onChange={(e) => unread(e.target.checked)}
                />{" "}
                Chưa đọc
              </label>
              <button
                disabled={!list.some((n) => !seen.has(n.id))}
                onClick={() => read(list.map((x) => x.id))}
              >
                Đánh dấu đã đọc (
                {new Set(list.filter((n) => !seen.has(n.id)).map(bundle)).size})
              </button>
            </div>
            <div className="remStack" key={filter + only}>
              {!list.length && (
                <div className="remQuiet">
                  <Bell />
                  <strong>
                    {only ? "Bạn đã đọc hết" : "Không có thông báo"}
                  </strong>
                  <p>
                    {filter === "Tất cả" && !only
                      ? "Hệ thống sẽ báo khi có việc mới."
                      : "Thử xem tất cả thông báo."}
                  </p>
                </div>
              )}
              {[...batches].slice(0, limit).map(([label, group]) => {
                const n = group[0],
                  fresh = group.filter((x) => !seen.has(x.id)).length;
                function action(x: Notice) {
                  return (
                    <button
                      key={x.id}
                      className="remGo"
                      onClick={() => {
                        if (open(x)) {
                          read([x.id]);
                          close();
                        }
                      }}
                    >
                      <strong>{x.title}</strong>
                      <p>{x.text}</p>
                      <i>
                        {x.tab === "Lịch" && x.order
                          ? "Mở booking"
                          : "Mở " + x.tab.toLowerCase()}{" "}
                        →
                      </i>
                    </button>
                  );
                }
                return (
                  <article key={label} data-level={n.level} data-read={!fresh}>
                    <div className="remLine">
                      <b>{titles[n.level]}</b>
                      <em>{n.group}</em>
                      {fresh > 0 && (
                        <button
                          onClick={() => read(group.map((x) => x.id))}
                          title="Đánh dấu đã đọc"
                          aria-label={"Đánh dấu đã đọc " + n.title}
                        >
                          ✓
                        </button>
                      )}
                    </div>
                    {group.length === 1 ? (
                      action(n)
                    ) : (
                      <details>
                        <summary>
                          {label} · {group.length} khoản
                        </summary>
                        {group.map(action)}
                      </details>
                    )}
                  </article>
                );
              })}
              {limit < batches.size && (
                <button className="remMore" onClick={() => more(limit + 35)}>
                  Xem thêm ({batches.size - limit})
                </button>
              )}
            </div>
            <div className="remControls">
              <div>
                <strong>Âm báo</strong>
                <p>
                  {blocked && sound
                    ? "Bấm Nghe thử để bật âm"
                    : "Giờ Việt Nam · " + time}
                </p>
              </div>
              <button
                onClick={() => {
                  toggle(true);
                  store(uid + ".sound", "on");
                  unlock(true);
                }}
              >
                Nghe thử
              </button>
              <button
                role="switch"
                aria-label="Âm báo"
                aria-checked={sound}
                onClick={() => {
                  if (!sound) unlock(true);
                  toggle(!sound);
                  store(uid + ".sound", sound ? "off" : "on");
                }}
              >
                {sound ? "Bật" : "Tắt"}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
}
