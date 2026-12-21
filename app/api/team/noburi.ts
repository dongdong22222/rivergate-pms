import { extract } from "../../team/noburi/normalize";
export function configured() {
  const value = process.env.NOBURI_RVG_BEARER?.trim();
  return (
    !!value &&
    value !== process.env.SUPABASE_SECRET_KEY &&
    /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+$/.test(value)
  );
}
export async function readNoburi(page: number, background = false) {
  if (!Number.isSafeInteger(page) || page < 1 || page > 300)
    throw Error("Số trang không hợp lệ.");
  const jwt = process.env.NOBURI_RVG_BEARER?.trim();
  if (!jwt)
    throw Error(
      "Chưa cấu hình kết nối riêng. Bạn có thể chọn tệp đơn Noburi để kiểm tra.",
    );
  if (
    !/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+$/.test(jwt) ||
    jwt === process.env.SUPABASE_SECRET_KEY
  )
    throw Error("Chỉ dùng JWT riêng được Noburi xác nhận cho PMS.");
  // Never use the incoming REM session for upstream authentication.
  const url = new URL("https://pms.noburi.vn/api/bookings");
  url.searchParams.set("page", String(page));
  url.searchParams.set("limit", "50");
  const response = await fetch(url, {
    method: "GET",
    headers: { Authorization: "Bearer " + jwt, Accept: "application/json" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(16000),
  });
  if (!response.ok)
    throw Error(
      "Noburi trả mã " + response.status + ". Kiểm tra quyền và hạn kết nối.",
    );
  if (
    !response.headers
      .get("content-type")
      ?.toLowerCase()
      .includes("application/json") ||
    Number(response.headers.get("content-length") || 0) > 4000000
  )
    throw Error("Máy chủ không trả danh sách JSON hợp lệ.");
  const raw = await response.json();
  const batch = extract(raw);
  if (
    batch.page !== page ||
    !batch.pages ||
    batch.size > 50 ||
    batch.pages > 300 ||
    page > batch.pages ||
    raw.pagination?.limit !== 50 ||
    batch.pages !== Math.max(1, Math.ceil(batch.total / 50)) ||
    batch.size !== Math.min(50, Math.max(0, batch.total - (page - 1) * 50))
  )
    throw Error("Phân trang không khớp. Đã dừng để tránh nhập trùng.");
  if (background) {
    batch.sourceIds = raw.bookings.map((r: { id?: number }) => {
      if (!Number.isSafeInteger(r?.id) || Number(r.id) < 1)
        throw Error("Phân trang thiếu mã dòng.");
      return String(r.id);
    });
  }
  return batch;
}
