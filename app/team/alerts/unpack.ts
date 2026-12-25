import type { Board } from "../model";
import type { TrashOrder } from "../trashModel";
type Row = { kind: string; k: string; body: unknown };
export function unpack(rows: Row[], includeTrash=false): Board {
  const orderRows=rows.filter(r=>r.kind==="orders");
  const trashed=new Set(orderRows.filter(r=>(r.body as TrashOrder).testTrash).map(r=>r.k));
  const b: Board = {
    rooms: [],
    hosts: [],
    hostPays: [],
    receipts: [],
    payments: [],
    closings: [],
    orders: [],
    accounts: [],
    qrAccounts: [],
    books: {},
    orderHighWater:orderRows.reduce((n,r)=>Math.max(n,Number(r.k.match(/^RG(\d+)$/)?.[1]||0)),orderRows.length),
  };
  for (const r of rows)
    if(!includeTrash && ((r.kind==="orders"&&trashed.has(r.k))||((r.kind==="receipts"||r.kind==="payments")&&trashed.has((r.body as {order:string}).order))))continue;
    else if (r.kind === "books") b.books[r.k] = r.body as Board["books"][string];
    else (b[r.kind as Exclude<keyof Board, "books">] as unknown[]).push(r.body);
  b.receipts.sort((a, c) => c.stamp.localeCompare(a.stamp));
  return b;
}
