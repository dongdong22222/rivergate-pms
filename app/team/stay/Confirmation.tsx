"use client";
import { useState } from "react";
import { nights, type Order, type Unit } from "../../schedule";
import { bounds } from "./record";
import { ota, dueGuest, sourceKey } from "../smart/payment";

const types: Record<string, string> = {
  Studio: "Studio",
  "Studio sofa": "Studio with sofa bed",
  "2PN": "Two-bedroom apartment",
  "3PN": "Three-bedroom apartment",
};
const date = (s: string) =>
  new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
const image = (src: string, w: number, h: number) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const im = new Image(w, h);
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error(src));
    im.src = "/rem/" + src;
  });

// All pages are composed locally. Store the flattened JPEG as one A4 image per page
// to preserve international guest names without a third-party service or font download.
function documentBlob(images: Uint8Array[]) {
  const body: BlobPart[] = [],
    xref = [0];
  let pos = 0;
  const add = (part: string | Uint8Array) => {
    const raw =
      typeof part === "string" ? new TextEncoder().encode(part) : part;
    body.push(
      raw.buffer.slice(
        raw.byteOffset,
        raw.byteOffset + raw.byteLength,
      ) as ArrayBuffer,
    );
    pos += raw.byteLength;
  };
  function obj(value: string) {
    const n = xref.length;
    xref.push(pos);
    add(n + " 0 obj\n" + value + "\n");
  }
  add("%PDF-1.4\n%âãÏÓ\n");
  obj("<< /Type /Catalog /Pages 2 0 R >>\nendobj");
  obj(
    "<< /Type /Pages /Count " +
      images.length +
      " /Kids [" +
      images.map((_, i) => 3 + i * 3 + " 0 R").join(" ") +
      "] >>\nendobj",
  );
  images.forEach((bytes, i) => {
    const id = 3 + i * 3;
    obj(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /PageImage " +
        (id + 1) +
        " 0 R >> >> /Contents " +
        (id + 2) +
        " 0 R >>\nendobj",
    );
    obj(
      "<< /Type /XObject /Subtype /Image /Width 1588 /Height 2246 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " +
        bytes.length +
        " >>\nstream",
    );
    add(bytes);
    add("\nendstream\nendobj\n");
    const content = "q\n595.28 0 0 841.89 0 0 cm\n/PageImage Do\nQ\n";
    obj(
      "<< /Length " +
        content.length +
        " >>\nstream\n" +
        content +
        "endstream\nendobj",
    );
  });
  const start = pos;
  add("xref\n0 " + xref.length + "\n0000000000 65535 f \n");
  for (const n of xref.slice(1))
    add(String(n).padStart(10, "0") + " 00000 n \n");
  add(
    "trailer\n<< /Size " +
      xref.length +
      " /Root 1 0 R >>\nstartxref\n" +
      start +
      "\n%%EOF\n",
  );
  return new Blob(body, { type: "application/pdf" });
}
export async function make(o: Order, price: boolean, rooms: Unit[], pending: number) {
  const [logo, sky] = await Promise.all([
    image("rem-white.svg", 540, 167),
    image("horizon.svg", 1600, 350),
    document.fonts.load("700 22px RemManrope"),
    document.fonts.load("400 17px RemManrope"),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = 1588;
  canvas.height = 2246;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas");
  const c = ctx;
  c.scale(2, 2);
  const green = "#006f65",
    ink = "#0d353e",
    sub = "#4e6b73",
    light = "#e9f6f3";
  function rect(
    x: number,
    y: number,
    w: number,
    h: number,
    color: string,
    r = 0,
  ) {
    c.fillStyle = color;
    c.beginPath();
    if (r && typeof c.roundRect === "function") c.roundRect(x, y, w, h, r);
    else c.rect(x, y, w, h);
    c.fill();
  }
  function label(
    s: string,
    x: number,
    y: number,
    size = 15,
    color = ink,
    right = false,
    weight = 700,
    max = 690,
  ) {
    c.font = weight + " " + size + "px RemManrope, Arial, sans-serif";
    c.fillStyle = color;
    c.textAlign = right ? "right" : "left";
    c.fillText(s, x, y, max);
  }
  const stays = [...o.stays].sort(
    (a, b) => a.line - b.line || a.start.localeCompare(b.start),
  );
  const { from, until } = bounds(o);
  const images: Uint8Array[] = [],
    pages = Math.max(1, Math.ceil(stays.length / 4));
  const unitCodes = new Map(rooms.map(r=>[r.id,r.code]));
  const money = (value:number) => "VND " + value.toLocaleString("en-US");
  const otaCollect = ota(o);
  const uncertain = !o.collectBy && !!sourceKey(o.source);
  const status = o.status === "Đã check-out" ? "CHECKED OUT" : o.status === "Đã check-in" ? "CHECKED IN" : "CONFIRMED";
  for (let n = 0; n < pages; n++) {
    rect(0, 0, 794, 1123, "#ffffff");
    rect(0, 0, 794, 126, ink);
    c.drawImage(logo, 52, 41, 145, 45);
    label(o.branch==="refined"?"REFINED SAIGON · RIVERGATE":"REM · RIVERGATE RESIDENCE", 742, 56, 17, "#ffffff", true,700,520);
    label(
      "District 4, Ho Chi Minh City, Vietnam",
      742,
      82,
      14,
      "#a6ddd4",
      true,
      400,
    );
    rect(0, 126, 794, 4, "#c7a367");
    label("RESERVATION   /   " + o.id, 52, 179, 14, green);
    label(price ? "Reservation & payment summary" : "Booking confirmation", 50, 239, 37, ink, false, 700, 688);
    rect(599, 154, 143, 35, light, 17);
    rect(617, 168, 7, 7, green, 3.5);
    label(status, 637, 177, 12, green, false, 700, 96);
    label("SALES CHANNEL · "+o.source, 52, 272, 12, sub,false,700,690);
    label("GUEST NAME", 52, 304, 12, sub);
    label(
      o.name.trim().replace(/\s+/g, " "),
      52,
      337,
      22,
      ink,
      false,
      700,
      505,
    );
    label("GUESTS", 742, 304, 12, sub, true);
    label(String(o.guests), 742, 337, 22, ink, true);
    rect(52, 372, 690, 104, light, 13);
    for (const [labelText, value, x] of [
      ["CHECK-IN", date(from), 76],
      ["CHECK-OUT", date(until), 319],
      ["NIGHTS", String(nights(from, until)), 585],
    ] as const) {
      label(labelText, x, 409, 12, green);
      label(value, x, 448, 22, ink);
    }
    rect(289, 397, 1, 54, "#b0d9d2");
    rect(549, 397, 1, 54, "#b0d9d2");
    label("Apartment assignment", 52, 520, 22);
    const cols = [52, 234, 438, 566, 742];
    const pageStays = stays.slice(n * 4, n * 4 + 4);
    ["ROOM NO.", "APARTMENT TYPE", "CHECK-IN", "CHECK-OUT", "NIGHTS"].forEach((v,i)=>
      label(v,cols[i],556,11,sub,i===4,700, i===1?194:115));
    rect(52,568,690,1,"#82b5ae");
    pageStays.forEach((s,i)=>{
      const y=578+i*55;
      if(i%2===0) rect(52,y,690,52,"#f3f8f7",6);
      const code=s.room ? unitCodes.get(s.room) || "Not verified" : "Pending";
      label(code,64,y+31,25,green,false,700,160);
      label("Unit "+s.line,64,y+46,10,sub,false,400,145);
      label(types[s.type] || s.type,cols[1],y+28,14,ink,false,700,195);
      label(date(s.start),cols[2],y+28,13,ink,false,400,120);
      label(date(s.end),cols[3],y+28,13,ink,false,400,122);
      label(String(nights(s.start,s.end)),cols[4]-9,y+28,15,ink,true,700,70);
    });
    if (price && n === pages - 1) {
      if (otaCollect || uncertain) {
        rect(52,813,690,139,ink,12);
        label(otaCollect?"PAYMENT HANDLED BY OTA":"PAYMENT METHOD TO BE VERIFIED",74,845,13,"#a6ddd4");
        label(otaCollect?"No payment due at property":"Confirm payment with property",74,890,30,"#ffffff",false,700,644);
        label(otaCollect?"Contact the booking platform for your payment receipt.":"A guest-facing total cannot be confirmed from this record.",74,929,14,"#ffffff",false,400,644);
      } else {
        rect(52,813,690,139,ink,12);
        label("Total reservation",74,840,13,"#a6ddd4");
        label(money(o.gross),720,840,17,"#ffffff",true,700,360);
        label("Approved payments",74,866,13,"#a6ddd4");
        label(money(o.paid),720,866,17,"#ffffff",true,700,360);
        rect(74,877,646,1,"#42646a");
        label(pending>0?"BALANCE BEFORE REVIEW":"BALANCE DUE",74,902,12,"#a6ddd4");
        label(money(dueGuest(o)),720,926,32,"#ffffff",true,700,380);
        if(pending>0) label("Pending "+money(pending)+" — verify before collecting.",74,944,12,"#ffffff",false,400,650);
      }
    } else if (price) {
      label("Payment summary on final page.",52,852,14,sub,false,400);
    }
    c.save();
    c.globalAlpha=0.72;
    c.drawImage(sky,403,968,340,74);
    c.restore();
    label("RiverGate Residence", 52, 995, 16, green);
    label("Ho Chi Minh City  /  Vietnam", 52, 1021, 14, sub, false, 400);
    rect(52, 1049, 690, 1, "#b0d9d2");
    label(
      "This confirmation is not a payment receipt.",
      52,
      1082,
      13,
      sub,
      false,
      400,
    );
    label(
      o.id + "    /    " + (n + 1) + " of " + pages,
      742,
      1082,
      13,
      green,
      true,
    );
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("JPEG"))),
        "image/jpeg",
        0.94,
      ),
    );
    images.push(new Uint8Array(await blob.arrayBuffer()));
  }
  canvas.width = 0;
  return documentBlob(images);
}
export function Confirmation({ o, dirty, rooms, pending }: { o: Order; dirty: boolean; rooms: Unit[]; pending: number }) {
  const [price, P] = useState(true),
    [busy, B] = useState(false),
    [error, E] = useState(false);
  async function download() {
    if (dirty || busy) return;
    B(true);
    E(false);
    try {
      const file = await make(o, price, rooms, pending),
        a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = "REM-" + o.id + ".pdf";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch {
      E(true);
    } finally {
      B(false);
    }
  }
  return (
    <div className="stPaper">
      <button type="button" onClick={download} disabled={dirty || busy}>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5" />
        </svg>
        {busy ? "Đang tạo PDF…" : "PDF xác nhận / Bill · EN"}
      </button>
      <label>
        <input
          type="checkbox"
          checked={price}
          onChange={(e) => P(e.target.checked)}
          disabled={busy}
        />
        Kèm chi tiết thanh toán
      </label>
      {dirty && <small>Lưu đơn trước khi tải PDF.</small>}
      {error && (
        <small role="alert">
          Chưa tạo được PDF. Kiểm tra kết nối rồi thử lại.
        </small>
      )}
    </div>
  );
}
