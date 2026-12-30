import { agents } from "../agents/service";
import { scan } from "../noburi/fullBridge";
import type { FullSnapshot } from "../noburi/fullSync";
type Pair = [FullSnapshot, FullSnapshot];
type Report = { reasons?: Record<string, number>; owner76?: string };
let owner = "",
  loading = false,
  last = 0,
  pair: Pair | undefined,
  issue = "";
function refresh(actor: string) {
  if (loading || Date.now() - last < 90000) return;
  loading = true;
  last = Date.now();
  void (async () => {
    try {
      const rem = await scan(actor, "rem");
      if (owner !== actor) return;
      const ref = await scan(actor, "refined");
      if (owner !== actor) return;
      if (ref.branch !== "refined" || Date.now() - rem.at > 240000)
        throw Error("Cần hai lịch mới có nhãn chi nhánh");
      pair = [rem, ref];
      issue = "";
      const saved = pair;
      setTimeout(() => {
        if (pair === saved) pair = undefined;
      }, 300000);
    } catch (e) {
      if (owner === actor)
        issue = e instanceof Error ? e.message : "Không đọc được hai lịch";
    } finally {
      loading = false;
    }
  })();
}
export async function gate76<T extends Report>(
  actor: string,
  id: string,
  auto = false,
) {
  if (owner !== actor) {
    owner = actor;
    pair = undefined;
    last = 0;
    issue = "";
  }
  const now = Date.now();
  if (pair && pair.some((p) => now - p.at > 240000 || p.at > now + 30000))
    pair = undefined;
  const q = { op: "gate", version: 753, branch: "rem", id };
  let v: T;
  if (pair) {
    try {
      v = await agents<T>({ ...q, pair76: pair });
    } catch (e) {
      pair = undefined;
      issue = "Không dùng được hai lịch. Đang giữ các đơn chưa rõ.";
      v = await agents<T>(q);
    }
  } else v = await agents<T>(q);
  const unknown = Object.keys(v.reasons || {}).some((s) =>
    s.includes("Chưa rõ chủ đơn"),
  );
  if (auto && ((unknown && !pair) || (pair && now - pair[0].at > 180000)))
    refresh(actor);
  if (unknown && !pair)
    v.owner76 = loading
      ? "Đang đọc hai lịch để xác định chi nhánh"
      : issue || "Chờ lượt tự đối chiếu hai lịch";
  return v;
}
