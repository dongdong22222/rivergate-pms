"use client";
import { useMemo, useRef, useState, useEffect } from "react";
import { type Order } from "../../schedule";
import { type Batch, type Choice, branch, pasted, inspect } from "./normalize";
import "./inbox.css";
import AutoPanel from "./AutoPanel";
import {bridge,reason} from "./chrome";
type Props = {
  actor: string;
  orders: Order[];
  today: string;
  disabled: boolean;
  send: (p: Record<string, unknown>) => Promise<boolean>;
  calendar: () => void;
};
const date = (s: string) => s.split("-").reverse().join("/");
const cash = (v: number) => v.toLocaleString("vi-VN") + " đ";
const flags = {
  all: "Tất cả",
  new: "Sẵn sàng",
  review: "Cần xem",
  known: "Đã nhập",
  changed: "Thay đổi",
  skip: "Bỏ qua",
};
type Filter = keyof typeof flags;
type Picked = Record<string, Choice>;
export default function Inbox({
  actor,
  orders,
  today,
  disabled,
  send,
  calendar,
}: Props) {
  const [batch, setBatch] = useState<Batch | null>(null),
    [busy, loading] = useState(""),
    [err, error] = useState(""),
    [result, saved] = useState(""),
    [picked, select] = useState<Picked>({}),
    [drafts, setDrafts] = useState<Picked>({}),
    [filter, filterBy] = useState<Filter>("all"),
    [term, search] = useState(""),
    [limit, show] = useState(60),
    [live, online] = useState(false);
  const stop = useRef(false),
    file = useRef<HTMLInputElement>(null);
  useEffect(
    () => () => {
      stop.current = true;
    },
    [],
  );
  const rows = useMemo(
    () =>
      inspect(batch?.items || [], orders, today).sort((a, b) =>
        a.r.checkIn.localeCompare(b.r.checkIn),
      ),
    [batch, orders, today],
  );
  const matches = rows.filter(
    ({ r, flag }) =>
      (filter === "all" || flag === filter) &&
      [r.customerName, r.code, r.channel, r.room, date(r.checkIn)]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  );
  const choices = Object.values(picked);
  const off = !!busy || disabled;
  function replace(b: Batch, isLive: boolean) {
    online(isLive);
    setBatch(b);
    select({});
    setDrafts({});
    filterBy("all");
    show(60);
    search("");
    saved("");
    error("");
  }
  function discard() {
    return (
      !choices.length ||
      confirm("Bỏ các lựa chọn hiện tại để đọc lại danh sách?")
    );
  }
  async function fromFile(f: File) {
    if (off || !discard()) return;
    loading("Đang đọc tệp…");
    error("");
    try {
      if (f.size > 12000000) throw Error("Chọn tệp dưới 12 MB.");
      replace(pasted(await f.text()), false);
    } catch (e) {
      error(e instanceof Error ? e.message : "Chưa đọc được tệp.");
    } finally {
      loading("");
    }
  }
  async function fromAPI() {
    if(off || !discard())return;
    error(""); saved(""); loading("Đang đọc qua tiện ích Chrome…"); stop.current=false;
    try{
      const r=await bridge(actor,"review");
      if(!r.batch)throw Error(reason[r.note||""]||"Kiểm tra và cho phép kết nối trong tiện ích Chrome trước.");
      if(!stop.current)replace(r.batch,true);
    }catch(e){error(e instanceof Error?e.message:"Không đọc được Noburi.")}
    finally{loading("");}
  }
  function choice(x: (typeof rows)[number]): Choice {
    return (
      drafts[x.r.bookingKey] || {
        key: x.r.bookingKey,
        guests: 0,
        gross: x.r.totalPrice,
        reviewed: false,
      }
    );
  }
  function change(c: Choice) {
    const key = c.key;
    setDrafts({ ...drafts, [key]: c });
    const next = { ...picked };
    delete next[key];
    select(next);
  }
  function toggle(x: (typeof rows)[number]) {
    const c = choice(x),
      next = { ...picked };
    if (next[c.key]) delete next[c.key];
    else if (choices.length < 100) {
      next[c.key] = {
        ...c,
        reviewed: x.flag === "review" || c.gross !== x.r.totalPrice,
      };
    }
    select(next);
  }
  function bulk() {
    const next = { ...picked };
    for (const x of matches) {
      if (Object.keys(next).length >= 100) break;
      const c = choice(x);
      if (
        x.flag === "new" &&
        c.gross === x.r.totalPrice &&
        Number.isInteger(c.guests) &&
        c.guests >= 0 &&
        c.guests <= 999
      )
        next[c.key] = c;
    }
    select(next);
  }
  async function commit() {
    if (!batch || off || !choices.length) return;
    const stillValid = choices.every((c) =>
      rows.some(
        (x) =>
          x.r.bookingKey === c.key &&
          (x.flag === "new" || (x.flag === "review" && c.reviewed)),
      ),
    );
    if (!stillValid) {
      select({});
      error("Lịch vừa thay đổi. Hãy kiểm tra và chọn lại đơn.");
      return;
    }
    const reviewed = choices.filter((x) => x.reviewed).length;
    if (
      !confirm(
        "Thêm " +
          choices.length +
          " đơn vào Chờ xếp của REM?" +
          (reviewed ? "\nĐã đối chiếu riêng " + reviewed + " đơn." : "") +
          "\nCác đơn sẽ tính vào tồn theo đêm và báo cáo Gross. Không tạo phiếu thu hoặc cập nhật Noburi.",
      )
    )
      return;
    const ok = await send({
      op: "noburiImport",
      confirm: true,
      choices,
      rows: batch.items,
    });
    if (ok) {
      saved("Đã thêm " + choices.length + " đơn vào Chờ xếp.");
      select({});
      setDrafts({});
      error("");
    }
  }
  return (
    <section className="rgInbox">
      <div className="riTop">
        <div>
          <small>NOBURI &nbsp; / &nbsp; {branch}</small>
          <h1>Nhận đơn OTA</h1>
        </div>
        <div className="riActions">
          <input
            hidden
            ref={file}
            type="file"
            accept=".json,.md,.txt"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void fromFile(f);
            }}
          />
          <button disabled={off} onClick={() => file.current?.click()}>
            Chọn tệp đơn
          </button>
          <button
            disabled={off}
            className="riPrimary"
            onClick={() => fromAPI()}
          >
            Đọc từ Noburi
          </button>
          {live && batch && batch.page < batch.pages && (
            <button disabled={off} onClick={() => fromAPI()}>
              Đọc đủ {batch.pages} trang
            </button>
          )}
        </div>
      </div>
      <p>
        Booking.com và Expedia · {branch} · Bỏ qua mọi hạng Deluxe.
      </p>
      <AutoPanel actor={actor} review={() => void fromAPI()} />
      {busy && (
        <div role="status" className="riNotice">
          {busy}{" "}
          {busy.startsWith("Đang đọc trang") && (
            <button onClick={() => (stop.current = true)}>Dừng đọc</button>
          )}
        </div>
      )}
      {err && (
        <div role="alert" className="riNotice warn">
          {err}
        </div>
      )}
      {result && (
        <div role="status" className="riNotice">
          {result} <button onClick={calendar}>Mở lịch →</button>
        </div>
      )}
      {!batch ? (
        <div className="riEmpty">
          <div aria-hidden="true">↓</div>
          <h2>Nhập thủ công</h2>
          <p>
            Chọn tệp JSON hoặc Markdown từ Noburi hoặc bấm “Đọc từ Noburi” sau khi kết nối tiện ích Chrome.
          </p>
          <p>Khi nhập thủ công, chỉ các đơn bạn xác nhận mới được lưu. Lịch tự động hoạt động riêng.</p>
        </div>
      ) : (
        <>
          <div className="riCards">
            {[
              ["Đơn đúng bộ lọc", rows.length],
              ["Booking", rows.filter((x) => x.r.channel === "Booking").length],
              ["Expedia", rows.filter((x) => x.r.channel === "Expedia").length],
              ["Đã loại Deluxe", batch.deluxe],
            ].map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <p className="riSource">
            {live ? "Kết nối Noburi" : "Tệp trên máy"} ·{" "}
            {batch.pages
              ? live && batch.page === batch.pages
                ? "Đã đọc đủ " + batch.pages + " trang"
                : "Trang " + batch.page + " / " + batch.pages
              : "Dữ liệu đã lọc"}{" "}
            · {batch.prepared ? "Tệp đã lọc từ" : "Đã đọc"} {batch.size} dòng ·
            Bỏ qua {batch.other} dòng ngoài phạm vi và {batch.invalid} dòng
            thiếu mã.
          </p>
          <div className="riPanel">
            <div className="riTabs">
              {(Object.keys(flags) as Filter[]).map((k) => (
                <button
                  aria-pressed={filter === k}
                  key={k}
                  onClick={() => {
                    filterBy(k);
                    show(60);
                  }}
                >
                  {flags[k]}{" "}
                  {k === "all"
                    ? rows.length
                    : rows.filter((x) => x.flag === k).length}
                </button>
              ))}
              <input
                type="search"
                placeholder="Khách, mã OTA, kênh…"
                value={term}
                onChange={(e) => {
                  search(e.target.value);
                  show(60);
                }}
                aria-label="Tìm đơn"
              />
            </div>
            <div className="riHelp">
              Kiểm tra tổng giá khách đặt (Gross) trước khi lưu, nhất là Expedia
              thu tại quầy. Đơn thiếu số khách vẫn vào Chờ xếp. Đơn đã nhập được
              giữ nguyên khi nguồn sửa hoặc hủy.
            </div>
            <div className="riActions riBar">
              <button disabled={off} onClick={bulk}>
                Chọn đơn sẵn sàng (
                {matches.filter((x) => x.flag === "new").length})
              </button>
              <button
                disabled={off || !choices.length}
                onClick={() => select({})}
              >
                Bỏ chọn
              </button>
              <strong>
                {choices.length} / 100 đã chọn ·{" "}
                {cash(choices.reduce((s, x) => s + x.gross, 0))}
              </strong>
              <button
                disabled={off || !choices.length}
                className="riPrimary"
                onClick={commit}
              >
                Đưa {choices.length} đơn vào Chờ xếp
              </button>
            </div>
            <div className="riRows">
              {matches.slice(0, limit).map((x, i) => {
                const { r, flag, type } = x,
                  c = choice(x),
                  selected = !!picked[c.key],
                  editable = flag === "new" || flag === "review",
                  review = flag === "review" || c.gross !== r.totalPrice;
                const good =
                  Number.isSafeInteger(c.guests) &&
                  c.guests >= 0 &&
                  c.guests <= 999 &&
                  Number.isSafeInteger(c.gross) &&
                  c.gross > 0 &&
                  c.gross <= 999999999999;
                return (
                  <div
                    key={r.bookingKey + "." + i}
                    className="riLine"
                    data-active={selected}
                  >
                    <div>
                      <b className="riChip" data-channel={r.channel}>
                        {r.channel}
                      </b>
                      <small>{r.code || "Thiếu mã OTA"}</small>
                    </div>
                    <div>
                      <strong>{r.customerName || "Thiếu tên"}</strong>
                      <small>
                        {type || r.room} · {date(r.checkIn)} →{" "}
                        {date(r.checkOut)}
                      </small>
                    </div>
                    <div className="riAmount">
                      {editable ? (
                        <input
                          type="number"
                          aria-label={"Giá Gross " + r.code}
                          min={1}
                          value={c.gross || ""}
                          disabled={off}
                          onChange={(e) =>
                            change({ ...c, gross: Number(e.target.value) })
                          }
                        />
                      ) : (
                        cash(r.totalPrice)
                      )}
                      <small>
                        {r.otaCollect === true
                          ? "OTA thu"
                          : r.otaCollect === false
                            ? "Thu tại quầy"
                            : "Chưa rõ bên thu"}{" "}
                        · {cash(r.totalPrice)}
                      </small>
                    </div>
                    <div>
                      {editable && (
                        <input
                          type="number"
                          aria-label={"Số khách " + r.code}
                          placeholder="Số khách"
                          min={1}
                          max={999}
                          disabled={off}
                          value={c.guests || ""}
                          onChange={(e) =>
                            change({ ...c, guests: Number(e.target.value) })
                          }
                        />
                      )}
                      <small>
                        {editable && !c.guests
                          ? "Chưa rõ số khách"
                          : editable
                            ? "Khách"
                            : "—"}
                      </small>
                    </div>
                    <div data-warn={review || flag === "changed"}>
                      <small>{x.reason}</small>
                      {editable && (
                        <label>
                          <input
                            type="checkbox"
                            checked={selected}
                            disabled={
                              !good ||
                              off ||
                              (!selected && choices.length >= 100)
                            }
                            onChange={() => toggle(x)}
                          />
                          {review ? "Đã kiểm tra, chọn" : "Chọn"}
                        </label>
                      )}
                    </div>
                  </div>
                );
              })}
              {!matches.length && (
                <p className="riBlank">Không có đơn phù hợp với bộ lọc này.</p>
              )}
              {matches.length > limit && (
                <button onClick={() => show(limit + 60)}>Xem thêm</button>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
