import { payCode, sums, type HostLine } from "./hostLedger";
import type { HostPay } from "./model";
import { dateLabel } from "./ledger";
// Small dependency-free OOXML writer. All user-supplied text is literal inline text, never a formula.
const encoder = new TextEncoder();
function archive(entries: Record<string, string>) {
  const local: ArrayBuffer[] = [],
    central: ArrayBuffer[] = [];
  const crc = Uint32Array.from({ length: 256 }, (_, i) => {
    for (let j = 0; j < 8; j++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
    return i >>> 0;
  });
  let offset = 0,
    size = 0;
  const bytes = (...fields: number[][]) => {
    const v = new DataView(
      new ArrayBuffer(fields.reduce((n, [k]) => n + k, 0)),
    );
    let i = 0;
    for (const [k, x] of fields) {
      if (k === 2) v.setUint16(i, x, true);
      else v.setUint32(i, x, true);
      i += k;
    }
    return v.buffer;
  };
  for (const [name, content] of Object.entries(entries)) {
    const filename = encoder.encode(name),
      data = encoder.encode(content);
    let c = 0xffffffff;
    for (const b of data) c = (c >>> 8) ^ crc[(c ^ b) & 255];
    const h = [
      [2, 20],
      [2, 0],
      [2, 0],
      [2, 0],
      [2, 33],
      [4, c ^ 0xffffffff],
      [4, data.length],
      [4, data.length],
      [2, filename.length],
      [2, 0],
    ];
    const l = bytes([4, 0x04034b50], ...h);
    const d = bytes(
      [4, 0x02014b50],
      [2, 20],
      ...h,
      [2, 0],
      [2, 0],
      [2, 0],
      [4, 0],
      [4, offset],
    );
    local.push(l, filename.buffer as ArrayBuffer, data.buffer as ArrayBuffer);
    central.push(d, filename.buffer as ArrayBuffer);
    offset += l.byteLength + filename.length + data.length;
    size += d.byteLength + filename.length;
  }
  const count = Object.keys(entries).length;
  return new Blob(
    [
      ...local,
      ...central,
      bytes(
        [4, 0x06054b50],
        [2, 0],
        [2, 0],
        [2, count],
        [2, count],
        [4, size],
        [4, offset],
        [2, 0],
      ),
    ],
    {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
  );
}
type Cell = number | string;
const esc = (s: string) =>
  s
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .slice(0, 32767)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
  rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const ct = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
function sheet(rows: Cell[][]) {
  const cols = rows[0]
    .map(
      (_, i) =>
        '<col min="' +
        (i + 1) +
        '" max="' +
        (i + 1) +
        '" width="' +
        Math.min(
          45,
          rows.reduce((n, r) => Math.max(n, String(r[i]).length + 4), 17),
        ) +
        '" customWidth="1"/>',
    )
    .join("");
  const cells = rows
    .map(
      (row, i) =>
        '<row r="' +
        (i + 1) +
        '" ht="' +
        (i ? 20 : 26) +
        '" customHeight="1">' +
        row
          .map((v, j) => {
            const ref = String.fromCharCode(65 + j) + (i + 1);
            return typeof v === "number"
              ? '<c r="' + ref + '" s="2"><v>' + v + "</v></c>"
              : '<c r="' +
                  ref +
                  '" s="' +
                  (i ? 0 : 1) +
                  '" t="inlineStr"><is><t xml:space="preserve">' +
                  esc(v) +
                  "</t></is></c>";
          })
          .join("") +
        "</row>",
    )
    .join("");
  return (
    '<worksheet xmlns="' +
    main +
    '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' +
    cols +
    "</cols><sheetData>" +
    cells +
    '</sheetData><autoFilter ref="A1:' +
    String.fromCharCode(64 + rows[0].length) +
    rows.length +
    '"/></worksheet>'
  );
}
export function workbook(
  lines: HostLine[],
  payments: HostPay[],
  showMargin: boolean,
) {
  const paymentsRows: Cell[][] = [
    [
      "Phiếu",
      "Ngày trả",
      "Host",
      "Booking",
      "Căn",
      "Ngày đến",
      "Ngày đi",
      "Tiền phân bổ",
      "Hình thức",
      "Người ghi",
      "Ghi chú",
      "Trạng thái",
      "Lý do hủy",
      "Người hủy",
      "Thời điểm hủy (VN)",
    ],
  ];
  for (const p of payments)
    for (const x of p.parts)
      paymentsRows.push([
        payCode(p),
        dateLabel(p.day),
        p.hostName,
        x.orderId,
        x.code,
        dateLabel(x.start),
        dateLabel(x.end),
        x.amount,
        p.method,
        p.by,
        p.note,
        p.voided ? "Đã hủy" : "Đã ghi",
        p.voided?.reason || "",
        p.voided?.by || "",
        p.voided
          ? new Date(p.voided.stamp).toLocaleString("vi-VN", {
              timeZone: "Asia/Ho_Chi_Minh",
            })
          : "",
      ]);
  for (const x of lines)
    if (x.legacy > 0)
      paymentsRows.push([
        "Số cũ",
        "",
        x.host.name,
        x.order.id,
        x.unit.code,
        dateLabel(x.stay.start),
        dateLabel(x.stay.end),
        x.legacy,
        "",
        "",
        "Trước V1.7C",
        "Đã ghi",
        "",
        "",
        "",
      ]);
  const groups = new Map<string, HostLine[]>();
  for (const x of lines) {
    if (!groups.has(x.host.id)) groups.set(x.host.id, []);
    groups.get(x.host.id)!.push(x);
  }
  const profit = showMargin ? ["Gross phân bổ", "Lãi gộp dự kiến"] : [];
  const pages: Record<string, Cell[][]> = {
    "Theo Host": [
      [
        "Host",
        "Điện thoại",
        "Số chặng",
        "Tiền thuê",
        "Đã trả",
        "Còn nợ",
        ...profit,
      ],
      ...[...groups.values()].map((g) => {
        const v = sums(g);
        return [
          g[0].host.name,
          g[0].host.phone || "",
          g.length,
          v.cost,
          v.sent,
          v.due,
          ...(showMargin ? [v.gross, v.margin] : []),
        ];
      }),
    ],
    "Công nợ": [
      [
        "Host",
        "Booking",
        "Căn",
        "Loại căn",
        "Ngày đến",
        "Ngày đi",
        "Trạng thái đơn",
        "Tiền thuê",
        "Đã trả",
        "Còn nợ",
        ...profit,
      ],
      ...lines.map((x) => [
        x.host.name,
        x.order.id,
        x.unit.code,
        x.unit.type,
        dateLabel(x.stay.start),
        dateLabel(x.stay.end),
        x.order.status,
        x.stay.cost,
        x.stay.sent,
        x.due,
        ...(showMargin ? [x.gross, x.gross - x.stay.cost] : []),
      ]),
    ],
    "Lịch sử": paymentsRows,
  };
  const names = Object.keys(pages),
    relationships = (v: string) =>
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      v +
      "</Relationships>";
  const entries: Record<string, string> = {
    "[Content_Types].xml":
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' +
      ct +
      'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="' +
      ct +
      'styles+xml"/>' +
      names
        .map(
          (_, i) =>
            '<Override PartName="/xl/worksheets/sheet' +
            (i + 1) +
            '.xml" ContentType="' +
            ct +
            'worksheet+xml"/>',
        )
        .join("") +
      "</Types>",
    "_rels/.rels": relationships(
      '<Relationship Id="rId1" Type="' +
        rel +
        '/officeDocument" Target="xl/workbook.xml"/>',
    ),
    "xl/workbook.xml":
      '<workbook xmlns="' +
      main +
      '" xmlns:r="' +
      rel +
      '"><sheets>' +
      names
        .map(
          (name, i) =>
            '<sheet name="' +
            name +
            '" sheetId="' +
            (i + 1) +
            '" r:id="rId' +
            (i + 1) +
            '"/>',
        )
        .join("") +
      "</sheets></workbook>",
    "xl/_rels/workbook.xml.rels": relationships(
      names
        .map(
          (_, i) =>
            '<Relationship Id="rId' +
            (i + 1) +
            '" Type="' +
            rel +
            '/worksheet" Target="worksheets/sheet' +
            (i + 1) +
            '.xml"/>',
        )
        .join("") +
        '<Relationship Id="rStyle" Type="' +
        rel +
        '/styles" Target="styles.xml"/>',
    ),
    "xl/styles.xml":
      '<styleSheet xmlns="' +
      main +
      '"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF104549"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0"/><xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
  };
  names.forEach((name, i) => {
    entries["xl/worksheets/sheet" + (i + 1) + ".xml"] = sheet(pages[name]);
  });
  return archive(entries);
}
