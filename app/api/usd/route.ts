export async function GET(request: Request) {
  if (!request.url) return new Response(null, { status: 400 });
  try {
    const res = await fetch(
      "https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx?b=68",
      { cache: "no-store", signal: AbortSignal.timeout(9000) },
    );
    const body = await res.text();
    if (!res.ok || !body.includes("ExrateList")) throw Error();
    return new Response(body, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Không tải được bảng tỷ giá.", { status: 502 });
  }
}
