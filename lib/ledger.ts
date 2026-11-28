// تحميل الحركات من قاعدة البيانات. بياخد db كمعامل عشان نفس الكود يتجرّب على Postgres حقيقي في الاختبارات.
import { sql } from "drizzle-orm";
import type { PgDatabase } from "drizzle-orm/pg-core";
import * as s from "./db/schema";
import { toNum } from "./format";
import { ymOf, type InvRow, type LedgerKind, type LedgerRow } from "./wallets";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyDb = PgDatabase<any, any, any>;

type EntryTable = typeof s.incomeEntries | typeof s.expenseEntries;

async function entryRows(db: AnyDb, table: EntryTable, kind: LedgerKind): Promise<LedgerRow[]> {
  const rows = await db
    .select({
      currency: table.currency,
      year: table.year,
      month: table.month,
      total: sql<string>`coalesce(sum(${table.originalAmount}), 0)`,
    })
    .from(table)
    .groupBy(table.currency, table.year, table.month);
  return rows.map((r) => ({ kind, currency: r.currency, ym: ymOf(r.year, r.month), amount: toNum(r.total) }));
}

// الاستثمار: الإيداع بينقص محفظة الصرف (investment)، والسحب بيزوّدها (iout)
async function investmentWalletRows(db: AnyDb): Promise<LedgerRow[]> {
  const t = s.investmentEntries;
  const rows = await db
    .select({
      currency: t.currency,
      direction: t.direction,
      year: t.year,
      month: t.month,
      total: sql<string>`coalesce(sum(${t.originalAmount}), 0)`,
    })
    .from(t)
    .groupBy(t.currency, t.direction, t.year, t.month);
  return rows.map((r) => ({
    kind: (r.direction === "out" ? "iout" : "investment") as LedgerKind,
    currency: r.currency,
    ym: ymOf(r.year, r.month),
    amount: toNum(r.total),
  }));
}

// محافظ الاستثمار: المبلغ بعملة الوجهة (لو مفيش مبلغ مستلم محفوظ، يبقى نفس عملة ومبلغ الحركة)
export async function loadInvestmentRows(db: AnyDb): Promise<InvRow[]> {
  const t = s.investmentEntries;
  const cur = sql<string>`coalesce(${t.destCurrency}, ${t.currency})`;
  const amt = sql<string>`coalesce(${t.destAmount}, ${t.originalAmount})`;
  const rows = await db
    .select({
      destId: t.destinationId,
      currency: cur,
      direction: t.direction,
      year: t.year,
      month: t.month,
      total: sql<string>`coalesce(sum(${amt}), 0)`,
    })
    .from(t)
    .groupBy(t.destinationId, cur, t.direction, t.year, t.month);
  return rows.map((r) => ({
    destId: r.destId,
    currency: r.currency,
    ym: ymOf(r.year, r.month),
    amount: toNum(r.total),
    dir: r.direction === "out" ? "out" : "in",
  }));
}

export async function loadLedgerRows(db: AnyDb): Promise<LedgerRow[]> {
  const [inc, exp, inv, tOut, tIn] = await Promise.all([
    entryRows(db, s.incomeEntries, "income"),
    entryRows(db, s.expenseEntries, "expense"),
    investmentWalletRows(db),
    db
      .select({ currency: s.transfers.fromCurrency, year: s.transfers.year, month: s.transfers.month, total: sql<string>`coalesce(sum(${s.transfers.fromAmount}), 0)` })
      .from(s.transfers)
      .groupBy(s.transfers.fromCurrency, s.transfers.year, s.transfers.month),
    db
      .select({ currency: s.transfers.toCurrency, year: s.transfers.year, month: s.transfers.month, total: sql<string>`coalesce(sum(${s.transfers.toAmount}), 0)` })
      .from(s.transfers)
      .groupBy(s.transfers.toCurrency, s.transfers.year, s.transfers.month),
  ]);
  const tr = (list: typeof tOut, kind: LedgerKind): LedgerRow[] =>
    list.map((r) => ({ kind, currency: r.currency, ym: ymOf(r.year, r.month), amount: toNum(r.total) }));
  return [...inc, ...exp, ...inv, ...tr(tOut, "tout"), ...tr(tIn, "tin")];
}
