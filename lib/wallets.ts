// كشف حساب لكل محفظة (عملة) — دالة نقيّة تتستخدم في السيرفر والواجهة.
//
// لكل عملة:  الرصيد الختامي = رصيد أول المدة + الدخل + الوارد من تحويل
//                              − المصروفات − الاستثمار − المحوّل لعملة أخرى

export type LedgerKind = "income" | "expense" | "investment" | "tin" | "tout";

// ym = سنة*100 + شهر (مثلاً 202509)
export type LedgerRow = { kind: LedgerKind; currency: string; ym: number; amount: number };

export type Rates = { EGP: number; SAR: number; USD: number };

export type CurrencyStatement = {
  currency: string;
  opening: number;
  income: number;
  transferIn: number;
  expenses: number;
  investment: number;
  transferOut: number;
  closing: number;
};

export type Statement = {
  currencies: CurrencyStatement[];
  closingEgpEstimate: number; // إجمالي الأرصدة بالجنيه (العملات الأجنبية بالسعر الافتراضي = تقدير)
  hasForeign: boolean;
};

export const ALL_START = 0;
export const ALL_END = 999999;
export const ORDER = ["EGP", "SAR", "USD"] as const;

export const ymOf = (year: number, month: number) => year * 100 + month;

export function buildStatement(rows: LedgerRow[], start: number, end: number, rates: Rates): Statement {
  const by = new Map<string, CurrencyStatement>();
  const get = (c: string) => {
    let st = by.get(c);
    if (!st) {
      st = { currency: c, opening: 0, income: 0, transferIn: 0, expenses: 0, investment: 0, transferOut: 0, closing: 0 };
      by.set(c, st);
    }
    return st;
  };

  for (const r of rows) {
    if (r.ym > end) continue; // بعد الفترة: مش بيدخل
    const st = get(r.currency);
    const plus = r.kind === "income" || r.kind === "tin";
    if (r.ym < start) {
      st.opening += plus ? r.amount : -r.amount; // قبل الفترة → رصيد أول المدة
    } else if (r.kind === "income") st.income += r.amount;
    else if (r.kind === "tin") st.transferIn += r.amount;
    else if (r.kind === "expense") st.expenses += r.amount;
    else if (r.kind === "investment") st.investment += r.amount;
    else if (r.kind === "tout") st.transferOut += r.amount;
  }

  const list: CurrencyStatement[] = [];
  for (const c of ORDER) {
    const st = get(c);
    st.closing = st.opening + st.income + st.transferIn - st.expenses - st.investment - st.transferOut;
    const active =
      st.opening !== 0 || st.income !== 0 || st.transferIn !== 0 || st.expenses !== 0 ||
      st.investment !== 0 || st.transferOut !== 0;
    if (c === "EGP" || active) list.push(st);
  }

  return {
    currencies: list,
    closingEgpEstimate: list.reduce((a, st) => a + st.closing * (rates[st.currency as keyof Rates] ?? 1), 0),
    hasForeign: list.some((st) => st.currency !== "EGP" && st.closing !== 0),
  };
}

// الفترة فاضية لو مفيش أي حركة فيها (غير رصيد أول المدة)
export function isEmptyPeriod(st: Statement): boolean {
  return st.currencies.every(
    (c) => c.income === 0 && c.transferIn === 0 && c.expenses === 0 && c.investment === 0 && c.transferOut === 0
  );
}
