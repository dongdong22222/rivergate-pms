export const banks: Record<string, string> = {
  "422589": "CIMB",
  "458761": "HSBC",
  "546034": "CAKE",
  "546035": "Ubank",
  "668888": "KBank",
  "963326": "TNEX",
  "963388": "Timo",
  "970400": "SaigonBank",
  "970403": "Sacombank",
  "970405": "Agribank",
  "970406": "Vikki",
  "970407": "Techcombank",
  "970408": "GPBank",
  "970409": "BacABank",
  "970410": "StandardChartered",
  "970412": "PVcomBank",
  "970414": "MBV",
  "970415": "VietinBank",
  "970416": "ACB",
  "970418": "BIDV",
  "970419": "NCB",
  "970421": "VRB",
  "970422": "MBBank",
  "970423": "TPBank",
  "970424": "ShinhanBank",
  "970425": "ABBANK",
  "970426": "MSB",
  "970427": "VietABank",
  "970428": "NamABank",
  "970429": "SCB",
  "970430": "PGBank",
  "970431": "Eximbank",
  "970432": "VPBank",
  "970433": "VietBank",
  "970434": "IndovinaBank",
  "970436": "Vietcombank",
  "970437": "HDBank",
  "970438": "BaoVietBank",
  "970439": "PublicBank",
  "970440": "SeABank",
  "970441": "VIB",
  "970442": "HongLeong",
  "970443": "SHB",
  "970444": "CBBank",
  "970446": "COOPBANK",
  "970448": "OCB",
  "970449": "LPBank",
  "970452": "KienLongBank",
  "970454": "VietCapitalBank",
  "970455": "IBKHN",
  "970456": "IBKHCM",
  "970457": "Woori",
  "970458": "UnitedOverseas",
  "970462": "KookminHN",
  "970463": "KookminHCM",
  "970465": "BSP",
  "970466": "KEBHanaHCM",
  "970467": "KEBHANAHN",
};
// Offline BIN list sourced from https://www.vietqr.io/api-bank/demo.
// Account numbers are text throughout, including leading zeroes.
export type Bank = { bin: string; number: string; holder: string };
export type Receive = { id: string; bank: Bank | null };
export type Transfer = {
  bank: Bank;
  amount: number;
  memo: string;
  title: string;
  detail: string;
  rent: boolean;
};
export type AskQR =
  | { kind: "guest"; id: string; label: string; amount: number }
  | { kind: "rent"; id: string; month: string };
export const emptyBank: Bank = { bin: "", number: "", holder: "" };
export function bankError(v: Bank) {
  if (
    !v ||
    typeof v !== "object" ||
    Object.keys(v).sort().join(",") !== "bin,holder,number" ||
    typeof v.bin !== "string" ||
    !Object.hasOwn(banks, v.bin)
  )
    return "Chọn ngân hàng nhận.";
  if (
    typeof v.number !== "string" ||
    !/^\d{4,19}$/.test(v.number) ||
    /^0+$/.test(v.number)
  )
    return "Nhập số tài khoản gồm 4 đến 19 chữ số, giữ cả số 0 ở đầu.";
  if (
    typeof v.holder !== "string" ||
    v.holder.trim().length < 2 ||
    v.holder.length > 80 ||
    !/^[\p{L}\p{M}0-9 .&()'/\-]+$/u.test(v.holder)
  )
    return "Kiểm tra tên chủ tài khoản.";
  return "";
}
export const sameBank = (a?: Bank | null, b?: Bank | null) =>
  a?.bin === b?.bin && a?.number === b?.number && a?.holder === b?.holder;
export const bankLine = (v: Bank) =>
  [banks[v.bin], v.number, v.holder].join(" · ");
export function validateAmount(n: number) {
  return !Number.isSafeInteger(n) || n <= 0 || n >= 500000000
    ? "Số tiền QR phải từ 1 đến 499.999.999 đồng."
    : "";
}
function field(tag: string, value: string) {
  if (!value || value.length > 99 || !/^[ -~]+$/.test(value))
    throw Error("Dữ liệu chuyển khoản không hợp lệ.");
  return tag + String(value.length).padStart(2, "0") + value;
}
export function checksum(raw: string) {
  let crc = 0xffff;
  for (let i = 0; i < raw.length; i++) {
    crc ^= raw.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++)
      crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}
export function payload({
  bank,
  amount,
  memo,
}: Pick<Transfer, "bank" | "amount" | "memo">) {
  const error = bankError(bank) || validateAmount(amount);
  if (error) throw Error(error);
  if (!/^[A-Za-z0-9 ]{1,50}$/.test(memo))
    throw Error("Kiểm tra nội dung chuyển khoản.");
  const recipient = field("00", bank.bin) + field("01", bank.number);
  const data =
    field("00", "A000000727") +
    field("01", recipient) +
    field("02", "QRIBFTTA");
  const raw =
    "000201010212" +
    field("38", data) +
    "5303704" +
    field("54", String(amount)) +
    "5802VN" +
    field("62", field("08", memo)) +
    "6304";
  return raw + checksum(raw);
}
