import type { Board } from "../model";
type Row = { kind: string; k: string; body: unknown };
export function unpack(rows: Row[]): Board {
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
  };
  for (const r of rows)
    if (r.kind === "books") b.books[r.k] = r.body as Board["books"][string];
    else (b[r.kind as Exclude<keyof Board, "books">] as unknown[]).push(r.body);
  b.receipts.sort((a, c) => c.stamp.localeCompare(a.stamp));
  return b;
}
