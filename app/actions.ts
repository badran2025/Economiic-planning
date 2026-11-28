"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import * as s from "@/lib/db/schema";
import { computeEgp, toNum } from "@/lib/format";
import { ensureTransfersTable } from "@/lib/db/ensure";
import { getSettings } from "@/lib/queries";
import { ensureSchema } from "@/lib/db/ensure";
import { deriveInvestment } from "@/lib/investment";
import {
  DEFAULT_CATEGORIES,
  DEFAULT_INCOME_SOURCES,
  DEFAULT_INVESTMENT_DESTINATIONS,
  DEFAULT_PEOPLE,
} from "@/lib/constants";

// ---------- أدوات مساعدة ----------
function str(fd: FormData, key: string): string {
  return (fd.get(key) ?? "").toString().trim();
}
function num(fd: FormData, key: string): number {
  return toNum(str(fd, key));
}
function intOrNull(fd: FormData, key: string): number | null {
  const v = str(fd, key);
  if (!v) return null;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : null;
}
function dateOrNull(fd: FormData, key: string): string | null {
  const v = str(fd, key);
  return v || null;
}

// سعر التحويل: لو العملة جنيه = 1، ولو اتكتب سعر نستخدمه، ولو فاضي نستخدم السعر الافتراضي من الإعدادات
// (قبل كده كان بيبقى 1 فيتحسب الريال كأنه جنيه، وده كان بيخلط العملات)
async function resolveRate(currency: string, input: number): Promise<number> {
  if (currency === "EGP") return 1;
  if (input > 0) return input;
  const st = await getSettings();
  const d = currency === "SAR" ? toNum(st.rateSar) : currency === "USD" ? toNum(st.rateUsd) : 0;
  return d > 0 ? d : 1;
}

async function ensureYear(year: number) {
  if (!Number.isFinite(year)) return;
  await getDb().insert(s.years).values({ year }).onConflictDoNothing();
}

function revalidateMonth(year: number, month: number) {
  revalidatePath("/");
  revalidatePath(`/year/${year}`);
  revalidatePath(`/year/${year}/month/${month}`);
}
function revalidateAll() {
  revalidatePath("/", "layout");
}

// ---------- الإعدادات ----------
export async function updateSettings(fd: FormData) {
  await getDb()
    .update(s.settings)
    .set({
      siteTitle: str(fd, "siteTitle") || "تخطيط الدخل",
      rateSar: String(num(fd, "rateSar") || 1),
      rateUsd: String(num(fd, "rateUsd") || 1),
      updatedAt: new Date(),
    })
    .where(eq(s.settings.id, 1));
  revalidateAll();
}

// ---------- السنوات ----------
export async function addYear(fd: FormData) {
  const year = parseInt(str(fd, "year"), 10);
  if (Number.isFinite(year)) {
    await ensureYear(year);
    revalidatePath("/");
  }
}

// ---------- مراكز التكلفة (الجهات: البيت، يارا...) — جدول people ----------
export async function addPerson(fd: FormData) {
  const name = str(fd, "name");
  if (name) await findOrCreatePerson(name);
  revalidateAll();
}
export async function updatePerson(fd: FormData) {
  const id = intOrNull(fd, "id");
  if (id) await getDb().update(s.people).set({ name: str(fd, "name") }).where(eq(s.people.id, id));
  await refreshBudgetLabels();
  revalidateAll();
}
export async function deletePerson(fd: FormData) {
  const id = intOrNull(fd, "id");
  if (id) await getDb().delete(s.people).where(eq(s.people.id, id));
  await refreshBudgetLabels();
  revalidateAll();
}

// ---------- بنود المصروفات (كهرباء، غاز...) — جدول categories ----------
export async function addCategory(fd: FormData) {
  const name = str(fd, "name");
  if (name) await findOrCreateCategory(name);
  revalidateAll();
}
export async function updateCategory(fd: FormData) {
  const id = intOrNull(fd, "id");
  if (id) await getDb().update(s.categories).set({ name: str(fd, "name") }).where(eq(s.categories.id, id));
  await refreshBudgetLabels();
  revalidateAll();
}
export async function deleteCategory(fd: FormData) {
  const id = intOrNull(fd, "id");
  if (id) await getDb().delete(s.categories).where(eq(s.categories.id, id));
  await refreshBudgetLabels();
  revalidateAll();
}

// إعادة توليد أسماء سطور الميزانية بعد تغيير بند أو مركز تكلفة
async function refreshBudgetLabels() {
  const db = getDb();
  const lines = await db.select().from(s.plannedExpenses);
  for (const l of lines) {
    if (!l.categoryId && !l.personId) continue;
    const label = await budgetLineLabel(l.categoryId, l.personId);
    if (label && label !== l.label) {
      await db.update(s.plannedExpenses).set({ label }).where(eq(s.plannedExpenses.id, l.id));
    }
  }
}

// ---------- مصادر الدخل الثابتة ----------
export async function addIncomeSource(fd: FormData) {
  const name = str(fd, "name");
  if (name)
    await getDb().insert(s.incomeSources).values({
      name,
      currency: str(fd, "currency") || "EGP",
      defaultAmount: String(num(fd, "defaultAmount")),
      defaultRate: String(num(fd, "defaultRate") || 1),
    });
  revalidateAll();
}
export async function updateIncomeSource(fd: FormData) {
  const id = intOrNull(fd, "id");
  if (id)
    await getDb()
      .update(s.incomeSources)
      .set({
        name: str(fd, "name"),
        currency: str(fd, "currency") || "EGP",
        defaultAmount: String(num(fd, "defaultAmount")),
        defaultRate: String(num(fd, "defaultRate") || 1),
      })
      .where(eq(s.incomeSources.id, id));
  revalidateAll();
}
export async function deleteIncomeSource(fd: FormData) {
  const id = intOrNull(fd, "id");
  if (id) await getDb().delete(s.incomeSources).where(eq(s.incomeSources.id, id));
  revalidateAll();
}

// ---------- وجهات الاستثمار ----------
export async function addInvestmentDestination(fd: FormData) {
  await ensureSchema();
  const name = str(fd, "name");
  const pct = str(fd, "percentage");
  const target = str(fd, "targetAmount");
  if (name)
    await getDb().insert(s.investmentDestinations).values({
      name,
      currency: str(fd, "currency") || "EGP",
      percentage: pct ? String(num(fd, "percentage") / 100) : null,
      targetAmount: target ? String(num(fd, "targetAmount")) : null,
    });
  revalidateAll();
}
export async function updateInvestmentDestination(fd: FormData) {
  await ensureSchema();
  const id = intOrNull(fd, "id");
  const pct = str(fd, "percentage");
  const target = str(fd, "targetAmount");
  if (id)
    await getDb()
      .update(s.investmentDestinations)
      .set({
        name: str(fd, "name"),
        currency: str(fd, "currency") || "EGP",
        percentage: pct ? String(num(fd, "percentage") / 100) : null,
        targetAmount: target ? String(num(fd, "targetAmount")) : null,
      })
      .where(eq(s.investmentDestinations.id, id));
  revalidateAll();
}
export async function deleteInvestmentDestination(fd: FormData) {
  const id = intOrNull(fd, "id");
  if (id) await getDb().delete(s.investmentDestinations).where(eq(s.investmentDestinations.id, id));
  revalidateAll();
}

// ---------- الميزانية الشهرية الثابتة (بند × مركز تكلفة × مبلغ) ----------
// اسم السطر يتكوّن تلقائياً: «البند — مركز التكلفة»
async function budgetLineLabel(categoryId: number | null, personId: number | null): Promise<string> {
  const db = getDb();
  const parts: string[] = [];
  if (categoryId) {
    const c = await db.select({ name: s.categories.name }).from(s.categories).where(eq(s.categories.id, categoryId)).limit(1);
    if (c[0]) parts.push(c[0].name);
  }
  if (personId) {
    const p = await db.select({ name: s.people.name }).from(s.people).where(eq(s.people.id, personId)).limit(1);
    if (p[0]) parts.push(p[0].name);
  }
  return parts.join(" — ");
}

export async function addPlannedExpense(fd: FormData) {
  const categoryId = intOrNull(fd, "categoryId");
  const personId = intOrNull(fd, "personId");
  if (!categoryId) return; // البند إجباري
  await getDb().insert(s.plannedExpenses).values({
    label: await budgetLineLabel(categoryId, personId),
    personId,
    categoryId,
    amountEgp: String(num(fd, "amountEgp")),
  });
  revalidateAll();
}
export async function updatePlannedExpense(fd: FormData) {
  const id = intOrNull(fd, "id");
  const categoryId = intOrNull(fd, "categoryId");
  const personId = intOrNull(fd, "personId");
  if (id && categoryId)
    await getDb()
      .update(s.plannedExpenses)
      .set({
        label: await budgetLineLabel(categoryId, personId),
        personId,
        categoryId,
        amountEgp: String(num(fd, "amountEgp")),
      })
      .where(eq(s.plannedExpenses.id, id));
  revalidateAll();
}
export async function deletePlannedExpense(fd: FormData) {
  const id = intOrNull(fd, "id");
  if (id) await getDb().delete(s.plannedExpenses).where(eq(s.plannedExpenses.id, id));
  revalidateAll();
}

// ---------- عمليات الدخل ----------
// إيجاد أو إنشاء تصنيف/مستفيد/مصدر/وجهة بالاسم (لمنع التكرار بأسماء مختلفة)
async function findOrCreateCategory(name: string): Promise<number | null> {
  const n = name.trim();
  if (!n) return null;
  const db = getDb();
  const ex = await db.select({ id: s.categories.id }).from(s.categories).where(sql`lower(${s.categories.name}) = lower(${n})`).limit(1);
  if (ex.length) return ex[0].id;
  const ins = await db.insert(s.categories).values({ name: n }).returning({ id: s.categories.id });
  return ins[0].id;
}
async function findOrCreatePerson(name: string): Promise<number | null> {
  const n = name.trim();
  if (!n) return null;
  const db = getDb();
  const ex = await db.select({ id: s.people.id }).from(s.people).where(sql`lower(${s.people.name}) = lower(${n})`).limit(1);
  if (ex.length) return ex[0].id;
  const ins = await db.insert(s.people).values({ name: n }).returning({ id: s.people.id });
  return ins[0].id;
}
async function findOrCreateDestination(name: string, currency = "EGP"): Promise<number | null> {
  const n = name.trim();
  if (!n) return null;
  await ensureSchema();
  const db = getDb();
  const ex = await db.select({ id: s.investmentDestinations.id }).from(s.investmentDestinations).where(sql`lower(${s.investmentDestinations.name}) = lower(${n})`).limit(1);
  if (ex.length) return ex[0].id;
  const ins = await db.insert(s.investmentDestinations).values({ name: n, currency }).returning({ id: s.investmentDestinations.id });
  return ins[0].id;
}
async function findOrCreateIncomeSource(name: string, currency: string, amount: number, rate: number): Promise<number | null> {
  const n = name.trim();
  if (!n) return null;
  const db = getDb();
  const ex = await db.select({ id: s.incomeSources.id }).from(s.incomeSources).where(sql`lower(${s.incomeSources.name}) = lower(${n})`).limit(1);
  if (ex.length) return ex[0].id;
  const ins = await db
    .insert(s.incomeSources)
    .values({ name: n, currency, defaultAmount: String(amount), defaultRate: String(rate) })
    .returning({ id: s.incomeSources.id });
  return ins[0].id;
}

export async function addIncomeEntry(fd: FormData) {
  const year = parseInt(str(fd, "year"), 10);
  const month = parseInt(str(fd, "month"), 10);
  const currency = str(fd, "currency") || "EGP";
  const original = num(fd, "originalAmount");
  const rate = await resolveRate(currency, num(fd, "rate"));
  const label = str(fd, "label");
  let sourceId = intOrNull(fd, "sourceId");
  // مصدر دخل جديد → يُحفظ تلقائياً في الإعدادات
  if (!sourceId && str(fd, "saveSource") === "1" && label) {
    sourceId = await findOrCreateIncomeSource(label, currency, original, rate);
  }
  await ensureYear(year);
  await getDb().insert(s.incomeEntries).values({
    year,
    month,
    sourceId,
    label,
    currency,
    originalAmount: String(original),
    rate: String(rate),
    amountEgp: String(computeEgp(original, rate)),
    occurredOn: dateOrNull(fd, "occurredOn"),
    note: str(fd, "note"),
    isAdhoc: sourceId ? false : true,
  });
  revalidateMonth(year, month);
}
export async function updateIncomeEntry(fd: FormData) {
  const id = intOrNull(fd, "id");
  if (!id) return;
  const year = parseInt(str(fd, "year"), 10);
  const month = parseInt(str(fd, "month"), 10);
  const currency = str(fd, "currency") || "EGP";
  const original = num(fd, "originalAmount");
  const rate = await resolveRate(currency, num(fd, "rate"));
  await getDb()
    .update(s.incomeEntries)
    .set({
      label: str(fd, "label"),
      currency,
      originalAmount: String(original),
      rate: String(rate),
      amountEgp: String(computeEgp(original, rate)),
      occurredOn: dateOrNull(fd, "occurredOn"),
      note: str(fd, "note"),
    })
    .where(eq(s.incomeEntries.id, id));
  revalidateMonth(year, month);
}
export async function deleteIncomeEntry(fd: FormData) {
  const id = intOrNull(fd, "id");
  const year = parseInt(str(fd, "year"), 10);
  const month = parseInt(str(fd, "month"), 10);
  if (id) await getDb().delete(s.incomeEntries).where(eq(s.incomeEntries.id, id));
  revalidateMonth(year, month);
}

// ---------- عمليات المصروفات ----------
export async function addExpenseEntry(fd: FormData) {
  const year = parseInt(str(fd, "year"), 10);
  const month = parseInt(str(fd, "month"), 10);
  const currency = str(fd, "currency") || "EGP";
  const original = num(fd, "originalAmount");
  const rate = await resolveRate(currency, num(fd, "rate"));
  let categoryId = intOrNull(fd, "categoryId");
  if (!categoryId && str(fd, "categoryNew")) categoryId = await findOrCreateCategory(str(fd, "categoryNew"));
  let personId = intOrNull(fd, "personId");
  if (!personId && str(fd, "personNew")) personId = await findOrCreatePerson(str(fd, "personNew"));
  await ensureYear(year);
  await getDb().insert(s.expenseEntries).values({
    year,
    month,
    categoryId,
    personId,
    label: str(fd, "label"),
    currency,
    originalAmount: String(original),
    rate: String(rate),
    amountEgp: String(computeEgp(original, rate)),
    occurredOn: dateOrNull(fd, "occurredOn"),
    note: str(fd, "note"),
  });
  revalidateMonth(year, month);
}
export async function updateExpenseEntry(fd: FormData) {
  const id = intOrNull(fd, "id");
  if (!id) return;
  const year = parseInt(str(fd, "year"), 10);
  const month = parseInt(str(fd, "month"), 10);
  const currency = str(fd, "currency") || "EGP";
  const original = num(fd, "originalAmount");
  const rate = await resolveRate(currency, num(fd, "rate"));
  await getDb()
    .update(s.expenseEntries)
    .set({
      categoryId: intOrNull(fd, "categoryId"),
      personId: intOrNull(fd, "personId"),
      label: str(fd, "label"),
      currency,
      originalAmount: String(original),
      rate: String(rate),
      amountEgp: String(computeEgp(original, rate)),
      occurredOn: dateOrNull(fd, "occurredOn"),
      note: str(fd, "note"),
    })
    .where(eq(s.expenseEntries.id, id));
  revalidateMonth(year, month);
}
export async function deleteExpenseEntry(fd: FormData) {
  const id = intOrNull(fd, "id");
  const year = parseInt(str(fd, "year"), 10);
  const month = parseInt(str(fd, "month"), 10);
  if (id) await getDb().delete(s.expenseEntries).where(eq(s.expenseEntries.id, id));
  revalidateMonth(year, month);
}

// ---------- عمليات الاستثمار (إيداع في وجهة أو سحب منها) ----------
// بتجمّع كل حقول الحركة: الاتجاه، المبلغ على جهة المحفظة، والمبلغ على جهة الوجهة بعملتها
async function investmentFields(fd: FormData) {
  await ensureSchema();
  const db = getDb();
  const currency = str(fd, "currency") || "EGP";
  const original = num(fd, "originalAmount");
  const rate = await resolveRate(currency, num(fd, "rate"));
  const direction = str(fd, "direction") === "out" ? ("out" as const) : ("in" as const);

  let destinationId = intOrNull(fd, "destinationId");
  if (!destinationId && str(fd, "destinationNew")) {
    destinationId = await findOrCreateDestination(str(fd, "destinationNew"), str(fd, "destinationNewCurrency") || "EGP");
  }
  let destCurrency: string | null = null;
  if (destinationId) {
    const d = await db.select({ currency: s.investmentDestinations.currency }).from(s.investmentDestinations).where(eq(s.investmentDestinations.id, destinationId)).limit(1);
    destCurrency = d[0]?.currency ?? currency;
  }
  const st = await getSettings();
  const derived = deriveInvestment({
    direction,
    walletCurrency: currency,
    walletAmount: original,
    walletRate: rate,
    destCurrency,
    destAmountGiven: num(fd, "destAmount"),
    rates: { EGP: 1, SAR: toNum(st.rateSar) || 1, USD: toNum(st.rateUsd) || 1 },
  });
  return {
    destinationId,
    label: str(fd, "label"),
    currency,
    originalAmount: String(original),
    rate: String(rate),
    amountEgp: String(derived.amountEgp),
    direction: derived.direction,
    destCurrency: derived.destCurrency,
    destAmount: derived.destAmount === null ? null : String(derived.destAmount),
    occurredOn: dateOrNull(fd, "occurredOn"),
    note: str(fd, "note"),
  };
}

export async function addInvestmentEntry(fd: FormData) {
  const year = parseInt(str(fd, "year"), 10);
  const month = parseInt(str(fd, "month"), 10);
  const fields = await investmentFields(fd);
  await ensureYear(year);
  await getDb().insert(s.investmentEntries).values({ year, month, ...fields });
  revalidateMonth(year, month);
  revalidatePath("/years");
}
export async function updateInvestmentEntry(fd: FormData) {
  const id = intOrNull(fd, "id");
  if (!id) return;
  const year = parseInt(str(fd, "year"), 10);
  const month = parseInt(str(fd, "month"), 10);
  const fields = await investmentFields(fd);
  await getDb().update(s.investmentEntries).set(fields).where(eq(s.investmentEntries.id, id));
  revalidateMonth(year, month);
  revalidatePath("/years");
}
export async function deleteInvestmentEntry(fd: FormData) {
  const id = intOrNull(fd, "id");
  const year = parseInt(str(fd, "year"), 10);
  const month = parseInt(str(fd, "month"), 10);
  if (id) await getDb().delete(s.investmentEntries).where(eq(s.investmentEntries.id, id));
  revalidateMonth(year, month);
}

// ---------- التحويلات بين العملات (مش دخل ولا مصروف) ----------
export async function addTransfer(fd: FormData) {
  const year = parseInt(str(fd, "year"), 10);
  const month = parseInt(str(fd, "month"), 10);
  const fromCurrency = str(fd, "fromCurrency");
  const toCurrency = str(fd, "toCurrency");
  const fromAmount = num(fd, "fromAmount");
  const toAmount = num(fd, "toAmount");
  if (!Number.isFinite(year) || !Number.isFinite(month)) return;
  if (!fromCurrency || !toCurrency || fromCurrency === toCurrency) return;
  if (fromAmount <= 0 || toAmount <= 0) return;
  await ensureTransfersTable();
  await ensureYear(year);
  await getDb().insert(s.transfers).values({
    year,
    month,
    fromCurrency,
    fromAmount: String(fromAmount),
    toCurrency,
    toAmount: String(toAmount),
    rate: String(Math.round((toAmount / fromAmount) * 1e6) / 1e6),
    note: str(fd, "note"),
  });
  revalidateMonth(year, month);
  revalidatePath("/years");
}
export async function deleteTransfer(fd: FormData) {
  const id = intOrNull(fd, "id");
  const year = parseInt(str(fd, "year"), 10);
  const month = parseInt(str(fd, "month"), 10);
  await ensureTransfersTable();
  if (id) await getDb().delete(s.transfers).where(eq(s.transfers.id, id));
  revalidateMonth(year, month);
  revalidatePath("/years");
}

// ---------- توليد الدخل الثابت لشهر ----------
export async function generateRecurringIncome(fd: FormData) {
  const year = parseInt(str(fd, "year"), 10);
  const month = parseInt(str(fd, "month"), 10);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return;
  const db = getDb();
  await ensureYear(year);
  const sources = await db.select().from(s.incomeSources).where(eq(s.incomeSources.active, true));
  const existing = await db
    .select({ sourceId: s.incomeEntries.sourceId })
    .from(s.incomeEntries)
    .where(and(eq(s.incomeEntries.year, year), eq(s.incomeEntries.month, month)));
  const existingIds = new Set(existing.map((e) => e.sourceId));
  const toInsert = sources
    .filter((src) => !existingIds.has(src.id))
    .map((src) => {
      const original = toNum(src.defaultAmount);
      const rate = src.currency === "EGP" ? 1 : toNum(src.defaultRate) || 1;
      return {
        year,
        month,
        sourceId: src.id,
        label: src.name,
        currency: src.currency,
        originalAmount: String(original),
        rate: String(rate),
        amountEgp: String(computeEgp(original, rate)),
        isAdhoc: false,
      };
    });
  if (toInsert.length) await db.insert(s.incomeEntries).values(toInsert);
  revalidateMonth(year, month);
}

// ---------- توليد المصروف الثابت لشهر (من بنود المصروفات المخطّطة) ----------
export async function generateRecurringExpenses(fd: FormData) {
  const year = parseInt(str(fd, "year"), 10);
  const month = parseInt(str(fd, "month"), 10);
  if (!Number.isFinite(year) || !Number.isFinite(month)) return;
  const db = getDb();
  await ensureYear(year);
  const planned = await db.select().from(s.plannedExpenses);
  const existing = await db
    .select({ label: s.expenseEntries.label })
    .from(s.expenseEntries)
    .where(and(eq(s.expenseEntries.year, year), eq(s.expenseEntries.month, month)));
  const existingLabels = new Set(existing.map((e) => (e.label || "").trim()).filter(Boolean));
  const toInsert = planned
    .filter((p) => !existingLabels.has((p.label || "").trim()))
    .map((p) => {
      const amount = toNum(p.amountEgp);
      return {
        year,
        month,
        categoryId: p.categoryId,
        personId: p.personId,
        label: p.label,
        currency: "EGP",
        originalAmount: String(amount),
        rate: "1",
        amountEgp: String(amount),
      };
    });
  if (toInsert.length) await db.insert(s.expenseEntries).values(toInsert);
  revalidateMonth(year, month);
}

// ---------- اعتماد دفعة دخل بعد المراجعة ----------
export async function commitIncomeBatch(payload: {
  year: number;
  month: number;
  occurredOn: string | null;
  items: {
    sourceId: number | null;
    label: string;
    currency: string;
    originalAmount: number;
    rate: number;
  }[];
}) {
  const { year, month, occurredOn, items } = payload;
  if (!Number.isFinite(year) || !Number.isFinite(month)) return;
  await ensureYear(year);
  const rows = [];
  for (const it of items) {
    if (toNum(it.originalAmount) === 0 && !it.label) continue;
    const original = toNum(it.originalAmount);
    const currency = it.currency || "EGP";
    const rate = await resolveRate(currency, toNum(it.rate));
    rows.push({
      year,
      month,
      sourceId: it.sourceId ?? null,
      label: it.label || "",
      currency,
      originalAmount: String(original),
      rate: String(rate),
      amountEgp: String(computeEgp(original, rate)),
      occurredOn: occurredOn || null,
      isAdhoc: false,
    });
  }
  if (rows.length) await getDb().insert(s.incomeEntries).values(rows);
  revalidateMonth(year, month);
}

// ---------- اعتماد دفعة مصروفات بعد المراجعة ----------
export async function commitExpenseBatch(payload: {
  year: number;
  month: number;
  occurredOn: string | null;
  items: {
    label: string;
    personId: number | null;
    categoryId: number | null;
    amountEgp: number;
  }[];
}) {
  const { year, month, occurredOn, items } = payload;
  if (!Number.isFinite(year) || !Number.isFinite(month)) return;
  await ensureYear(year);
  const rows = items
    .filter((it) => toNum(it.amountEgp) !== 0 || it.label)
    .map((it) => {
      const amount = toNum(it.amountEgp);
      return {
        year,
        month,
        categoryId: it.categoryId ?? null,
        personId: it.personId ?? null,
        label: it.label || "",
        currency: "EGP",
        originalAmount: String(amount),
        rate: "1",
        amountEgp: String(amount),
        occurredOn: occurredOn || null,
      };
    });
  if (rows.length) await getDb().insert(s.expenseEntries).values(rows);
  revalidateMonth(year, month);
}

// ---------- تحميل التصنيفات الافتراضية ----------
export async function loadDefaults() {
  await ensureSchema();
  const db = getDb();
  const [p, c, src, dst] = await Promise.all([
    db.select().from(s.people).limit(1),
    db.select().from(s.categories).limit(1),
    db.select().from(s.incomeSources).limit(1),
    db.select().from(s.investmentDestinations).limit(1),
  ]);
  if (!p.length)
    await db.insert(s.people).values(DEFAULT_PEOPLE.map((name, i) => ({ name, sortOrder: i })));
  if (!c.length)
    await db.insert(s.categories).values(DEFAULT_CATEGORIES.map((name, i) => ({ name, sortOrder: i })));
  if (!src.length)
    await db.insert(s.incomeSources).values(
      DEFAULT_INCOME_SOURCES.map((x, i) => ({
        name: x.name,
        currency: x.currency,
        defaultAmount: String(x.defaultAmount),
        defaultRate: String(x.defaultRate),
        sortOrder: i,
      }))
    );
  if (!dst.length)
    await db.insert(s.investmentDestinations).values(
      DEFAULT_INVESTMENT_DESTINATIONS.map((x, i) => ({
        name: x.name,
        percentage: x.percentage === null ? null : String(x.percentage),
        targetAmount: x.targetAmount === null ? null : String(x.targetAmount),
        sortOrder: i,
      }))
    );
  revalidateAll();
}
