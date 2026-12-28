import { db } from "../../Access";
export async function agents<T>(payload: object): Promise<T> {
  const token = (await db().auth.getSession()).data.session?.access_token;
  if (!token) throw Error("Vui lòng đăng nhập lại.");
  const r = await fetch("/api/rem-agents", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(
      (payload as { op?: string }).op === "run" ? 55000 : 12000,
    ),
  });
  if (!r.headers.get("content-type")?.includes("application/json"))
    throw Error("Chưa kết nối bộ chạy V7.2.");
  const v = await r.json();
  if (!r.ok) throw Error(v.error || "Lỗi bộ chạy V7.2.");
  return v as T;
}
