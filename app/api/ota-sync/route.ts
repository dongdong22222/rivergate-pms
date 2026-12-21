// REM V2.3: server-based polling is intentionally disabled. No new SQL is required.
export async function POST() {
  return new Response(null,{status:410,headers:{"Cache-Control":"no-store"}});
}
