import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb } from "./db";
import * as s from "./db/schema";
import { toNum } from "./format";
import { ensureSchema } from "./db/ensure";
import { loadInvestmentRows, loadLedgerRows } from "./ledger";
import { ALL_END, ALL_START, buildInvestmentWallets, parseRef, transferValueEgp, type InvDestInfo, type InvRow, type LedgerRow, type Rates } from "./wallets";

export type Totals = {
  income: number;
  expenses: number;
  investment: number;
  net: number;
};

function mkTotals(income: number, expenses: number, investment: number): Totals {
  return { income, expenses, investment, net: income - expenses - investment };
}

// ---------- الإعدادات ----------
export async function getSettings() {
  const db = getDb();
  const rows = await db.select().from(s.settings).where(eq(s.settings.id, 1)).limit(1);
  if (rows.length) return rows[0];
  const inserted = await db
    .insert(s.settings)
    .values({ id: 1 })
    .onConflictDoNothing()
    .returning();
  if (inserted.length) return inserted[0];
  const again = await db.select().from(s.settings).where(eq(s.settings.id, 1)).limit(1);
  return again[0];
}

// ---------- السنين ----------
// السنين المضافة + أي سنة فيها حركات (دخل أو مصروف أو تحويل)
export async function getYears(): Promise<number[]> {
  await ensureSchema();
  const db = getDb();
  const [declared, inc, exp, tr] = await Promise.all([
    db.select({ y: s.years.year }).from(s.years),
    db.selectDistinct({ y: s.incomeEntries.year }).from(s.incomeEntries),
    db.selectDistinct({ y: s.expenseEntries.year }).from(s.expenseEntries),
    db.selectDistinct({ y: s.transfers.year }).from(s.transfers),
  ]);
  const set = new Set<number>();
  for (const list of [declared, inc, exp, tr]) for (const r of list) set.add(r.y);
  return [...set].sort((a, b) => b - a);
}

// ---------- إجماليات الشهر (للمقارنة بالخطة) ----------
// الدخل والمصروفات بالمعادل التقديري بالجنيه (متوسط أسعار التحويلات الفعلية)، والاستثمار = صافي اللي اتحوّل لمحافظ الاستثمار
export async function getMonthTotals(year: number, month: number): Promise<Totals> {
  await ensureSchema();
  const db = getDb();
  const rates0 = await getRates();
  const one = async (table: typeof s.incomeEntries | typeof s.expenseEntries) => {
    const r = await db
      .select({ currency: table.currency, total: sql<string>`coalesce(sum(${table.originalAmount}), 0)` })
      .from(table)
      .where(and(eq(table.year, year), eq(table.month, month)))
      .groupBy(table.currency);
    return r.reduce((a, x) => a + toNum(x.total) * (rates0[x.currency as keyof Rates] ?? 1), 0);
  };
  const [income, expenses, trs, rates] = await Promise.all([
    one(s.incomeEntries),
    one(s.expenseEntries),
    db.select().from(s.transfers).where(and(eq(s.transfers.year, year), eq(s.transfers.month, month))),
    getRates(),
  ]);
  let investment = 0;
  for (const t of trs) {
    const a = parseRef(t.fromWallet)?.kind;
    const b = parseRef(t.toWallet)?.kind;
    const v = transferValueEgp(
      { fromCurrency: t.fromCurrency, toCurrency: t.toCurrency, fromAmount: toNum(t.fromAmount), toAmount: toNum(t.toAmount) },
      rates
    );
    if (a === "cur" && b === "inv") investment += v; // إيداع في الاستثمار
    else if (a === "inv" && b === "cur") investment -= v; // سحب منه
  }
  return mkTotals(income, expenses, investment);
}

// ---------- القوائم (الإعدادات/التصنيفات) ----------
export async function getPeople() {
  return getDb().select().from(s.people).orderBy(asc(s.people.sortOrder), asc(s.people.id));
}
export async function getCategories() {
  return getDb().select().from(s.categories).orderBy(asc(s.categories.sortOrder), asc(s.categories.id));
}
export async function getIncomeSources() {
  return getDb().select().from(s.incomeSources).orderBy(asc(s.incomeSources.sortOrder), asc(s.incomeSources.id));
}
export async function getInvestmentDestinations() {
  await ensureSchema();
  return getDb()
    .select()
    .from(s.investmentDestinations)
    .orderBy(asc(s.investmentDestinations.sortOrder), asc(s.investmentDestinations.id));
}
export async function getPlannedExpenses() {
  return getDb().select().from(s.plannedExpenses).orderBy(asc(s.plannedExpenses.sortOrder), asc(s.plannedExpenses.id));
}

// ---------- عمليات الشهر ----------
export async function getMonthIncome(year: number, month: number) {
  const db = getDb();
  return db
    .select()
    .from(s.incomeEntries)
    .where(and(eq(s.incomeEntries.year, year), eq(s.incomeEntries.month, month)))
    .orderBy(asc(s.incomeEntries.occurredOn), asc(s.incomeEntries.id));
}

export async function getMonthExpenses(year: number, month: number) {
  const db = getDb();
  return db
    .select({
      id: s.expenseEntries.id,
      year: s.expenseEntries.year,
      month: s.expenseEntries.month,
      categoryId: s.expenseEntries.categoryId,
      personId: s.expenseEntries.personId,
      label: s.expenseEntries.label,
      currency: s.expenseEntries.currency,
      originalAmount: s.expenseEntries.originalAmount,
      rate: s.expenseEntries.rate,
      amountEgp: s.expenseEntries.amountEgp,
      occurredOn: s.expenseEntries.occurredOn,
      note: s.expenseEntries.note,
      categoryName: s.categories.name,
      personName: s.people.name,
    })
    .from(s.expenseEntries)
    .leftJoin(s.categories, eq(s.expenseEntries.categoryId, s.categories.id))
    .leftJoin(s.people, eq(s.expenseEntries.personId, s.people.id))
    .where(and(eq(s.expenseEntries.year, year), eq(s.expenseEntries.month, month)))
    .orderBy(asc(s.expenseEntries.occurredOn), asc(s.expenseEntries.id));
}

// ---------- الخطة (الثابتة) للمقارنة ----------
export type PlanSummary = {
  plannedIncome: number;
  plannedExpenses: number;
  plannedSurplus: number;
  plannedInvestment: number;
  destinations: { id: number; name: string; percentage: number | null; planned: number }[];
};

export async function getPlanSummary(): Promise<PlanSummary> {
  const [sources, planned, dests, rates] = await Promise.all([
    getIncomeSources(),
    getPlannedExpenses(),
    getInvestmentDestinations(),
    getRates(),
  ]);
  const plannedIncome = sources
    .filter((x) => x.active)
    .reduce((a, x) => a + toNum(x.defaultAmount) * (rates[x.currency as keyof Rates] ?? 1), 0);
  const plannedExpenses = planned.reduce((a, x) => a + toNum(x.amountEgp), 0);
  const plannedSurplus = Math.max(plannedIncome - plannedExpenses, 0);
  const destinations = dests
    .filter((d) => d.active)
    .map((d) => ({
      id: d.id,
      name: d.name,
      percentage: d.percentage === null ? null : toNum(d.percentage),
      planned: d.percentage === null ? 0 : toNum(d.percentage) * plannedSurplus,
    }));
  const plannedInvestment = destinations.reduce((a, d) => a + d.planned, 0);
  return { plannedIncome, plannedExpenses, plannedSurplus, plannedInvestment, destinations };
}

// ---------- تقدّم الاستثمار (رصيد الوجهة بعملتها مقابل هدفها) ----------
export async function getInvestmentProgress() {
  const { rows, dests } = await getInvestmentData();
  const wallets = buildInvestmentWallets(rows, dests, ALL_START, ALL_END);
  return dests.map((d) => ({
    id: d.id,
    name: d.name,
    currency: d.currency,
    target: d.target,
    // الرصيد بعملة الوجهة نفسها (إيداعات − سحوبات)
    actual: wallets.find((w) => w.destId === d.id && w.currency === d.currency)?.closing ?? 0,
  }));
}

// ---------- دفتر الحركات (لكشف حساب كل محفظة) ----------
// كل الحركات مجمّعة + أسعار التقدير، وبنبني منها كشف الحساب لأي فترة
export async function getLedger(): Promise<{ rows: LedgerRow[]; rates: Rates }> {
  await ensureSchema();
  const [rows, rates] = await Promise.all([loadLedgerRows(getDb()), getRates()]);
  return { rows, rates };
}

// مفيش سعر ثابت ولا سعر وقت الدخل/المصروف. المعادل بالجنيه تقديري = متوسط أسعار التحويلات الفعلية
// (مبلغ الجنيه ÷ المبلغ الأجنبي في كل تحويل فيه جنيه)، وصفر لو لسه مفيش تحويل بالعملة دي.
export async function getRates(): Promise<Rates> {
  const trs = await getDb().select().from(s.transfers);
  const sum: Record<string, { egp: number; fx: number }> = {};
  for (const t of trs) {
    const fa = toNum(t.fromAmount), ta = toNum(t.toAmount);
    let cur: string | null = null, egp = 0, fx = 0;
    if (t.fromCurrency === "EGP" && t.toCurrency !== "EGP") { cur = t.toCurrency; egp = fa; fx = ta; }
    else if (t.toCurrency === "EGP" && t.fromCurrency !== "EGP") { cur = t.fromCurrency; egp = ta; fx = fa; }
    if (!cur) continue;
    const x = (sum[cur] ??= { egp: 0, fx: 0 });
    x.egp += egp; x.fx += fx;
  }
  const avg = (c: string) => (sum[c] && sum[c].fx > 0 ? sum[c].egp / sum[c].fx : 0);
  return { EGP: 1, SAR: avg("SAR"), USD: avg("USD") };
}

// ---------- محافظ الاستثمار ----------
export async function getInvestmentData(): Promise<{ rows: InvRow[]; dests: InvDestInfo[] }> {
  await ensureSchema();
  const [rows, list] = await Promise.all([loadInvestmentRows(getDb()), getInvestmentDestinations()]);
  return {
    rows,
    dests: list.map((d) => ({
      id: d.id,
      name: d.name,
      currency: d.currency,
      target: d.targetAmount === null ? null : toNum(d.targetAmount),
      active: d.active,
    })),
  };
}

// ---------- التحويلات ----------
export async function getMonthTransfers(year: number, month: number) {
  await ensureSchema();
  return getDb()
    .select()
    .from(s.transfers)
    .where(and(eq(s.transfers.year, year), eq(s.transfers.month, month)))
    .orderBy(asc(s.transfers.id));
}
