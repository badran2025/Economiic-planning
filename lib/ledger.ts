// تحميل الحركات من قاعدة البيانات. بياخد db كمعامل عشان نفس الكود يتجرّب على Postgres حقيقي في الاختبارات.
import { sql } from "drizzle-orm";
import type { PgDatabase } from "drizzle-orm/pg-core";
import * as s from "./db/schema";
import { toNum } from "./format";
import { transferToInv, transferToLedger, ymOf, type InvRow, type LedgerKind, type LedgerRow, type TransferRow } from "./wallets";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyDb = PgDatabase<any, any, any>;

type EntryTable = typeof s.expenseEntries;

// الدخل: مجمّع حسب المصدر (اسم المصدر المحفوظ، وإلا اسم الدخل اللي اتكتب) عشان الكشف يقول الدخل جاي من أنهي مصدر
export async function loadIncomeRows(db: AnyDb): Promise<LedgerRow[]> {
  const t = s.incomeEntries;
  const src = sql<string>`coalesce(${s.incomeSources.name}, nullif(${t.label}, ''), 'دخل')`;
  const rows = await db
    .select({
      currency: t.currency,
      year: t.year,
      month: t.month,
      source: src,
      total: sql<string>`coalesce(sum(${t.originalAmount}), 0)`,
    })
    .from(t)
    .leftJoin(s.incomeSources, sql`${t.sourceId} = ${s.incomeSources.id}`)
    .groupBy(t.currency, t.year, t.month, src);
  return rows.map((r) => ({ kind: "income" as LedgerKind, currency: r.currency, ym: ymOf(r.year, r.month), amount: toNum(r.total), peer: `src:${r.source}` }));
}

// المصروفات: بتخرج من محفظة صرف بعملتها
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

// كل التحويلات (بين أي محفظتين) مجمّعة حسب المحفظتين والشهر
export async function loadTransferRows(db: AnyDb): Promise<TransferRow[]> {
  const t = s.transfers;
  const rows = await db
    .select({
      fromWallet: t.fromWallet,
      toWallet: t.toWallet,
      fromCurrency: t.fromCurrency,
      toCurrency: t.toCurrency,
      year: t.year,
      month: t.month,
      fromTotal: sql<string>`coalesce(sum(${t.fromAmount}), 0)`,
      toTotal: sql<string>`coalesce(sum(${t.toAmount}), 0)`,
    })
    .from(t)
    .groupBy(t.fromWallet, t.toWallet, t.fromCurrency, t.toCurrency, t.year, t.month);
  return rows.map((r) => ({
    fromWallet: r.fromWallet,
    toWallet: r.toWallet,
    fromCurrency: r.fromCurrency,
    toCurrency: r.toCurrency,
    fromAmount: toNum(r.fromTotal),
    toAmount: toNum(r.toTotal),
    ym: ymOf(r.year, r.month),
  }));
}

export async function loadLedgerRows(db: AnyDb): Promise<LedgerRow[]> {
  const [inc, exp, tr] = await Promise.all([
    loadIncomeRows(db),
    entryRows(db, s.expenseEntries, "expense"),
    loadTransferRows(db),
  ]);
  return [...inc, ...exp, ...tr.flatMap(transferToLedger)];
}

export async function loadInvestmentRows(db: AnyDb): Promise<InvRow[]> {
  return (await loadTransferRows(db)).flatMap(transferToInv);
}
