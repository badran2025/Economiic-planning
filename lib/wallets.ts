// كشف حساب لكل محفظة — دوال نقيّة بتتستخدم في السيرفر والواجهة.
//
// المحافظ نوعين:
//   • محفظة صرف بعملتها   → "cur:EGP" | "cur:SAR" | "cur:USD"
//   • محفظة استثمار (وجهة) → "inv:<id>"  (و"inv:none" لاستثمار قديم من غير وجهة)
//
// كل تحويل = من محفظة إلى محفظة (أي مزيج). وكل محفظة بيتحسب رصيدها:
//   الرصيد = رصيد أول المدة + الداخل (دخل / وارد من محافظ تانية) − الخارج (مصروفات / محوّل لمحافظ تانية)

export type LedgerKind =
  | "income"      // دخل (بيدخل محفظة صرف)
  | "expense"     // مصروف (بيخرج من محفظة صرف)
  | "tin"         // وارد من محفظة صرف تانية
  | "tout"        // محوّل لمحفظة صرف تانية
  | "iout"        // وارد من سحب محفظة استثمار
  | "investment"; // محوّل لمحفظة استثمار

// ym = سنة*100 + شهر (مثلاً 202509). peer = المحفظة التانية في التحويل (لو فيه)
export type LedgerRow = { kind: LedgerKind; currency: string; ym: number; amount: number; peer?: string };

export type Rates = { EGP: number; SAR: number; USD: number };

// تفصيل الوارد والصادر حسب الطرف التاني
// income: peer = "src:<اسم المصدر>" (الدخل جاي من أنهي مصدر)
export type FlowDetail = { kind: "income" | "tin" | "tout" | "iout" | "investment"; peer: string; amount: number };

export type CurrencyStatement = {
  currency: string;
  opening: number;
  income: number;
  transferIn: number;
  fromInvestment: number;
  expenses: number;
  investment: number;
  transferOut: number;
  closing: number;
  details: FlowDetail[];
};

export type Statement = {
  currencies: CurrencyStatement[];
  closingEgpEstimate: number; // إجمالي الأرصدة بالجنيه (العملات الأجنبية بالسعر الافتراضي = تقدير)
  hasForeign: boolean;
};

export const ALL_START = 0;
export const ALL_END = 999999;
export const ORDER = ["EGP", "SAR", "USD"] as const;
export const CUR_NAMES: Record<string, string> = { EGP: "الجنيه", SAR: "الريال", USD: "الدولار" };

export const ymOf = (year: number, month: number) => year * 100 + month;

// ---------- مراجع المحافظ ----------
export type WalletRef = { kind: "cur"; currency: string } | { kind: "inv"; destId: number | null };

export const curRef = (c: string) => `cur:${c}`;
export const invRef = (id: number | null) => `inv:${id ?? "none"}`;

export function parseRef(ref: string): WalletRef | null {
  if (ref.startsWith("cur:")) return { kind: "cur", currency: ref.slice(4) };
  if (ref === "inv:none") return { kind: "inv", destId: null };
  if (ref.startsWith("inv:")) {
    const id = Number(ref.slice(4));
    return Number.isFinite(id) ? { kind: "inv", destId: id } : null;
  }
  return null;
}

// اسم المحفظة للعرض. destNames: رقم الوجهة ← اسمها
export function walletLabel(ref: string, destNames: Record<number, string> = {}): string {
  if (ref.startsWith("src:")) return ref.slice(4) || "دخل";
  const r = parseRef(ref);
  if (!r) return ref;
  if (r.kind === "cur") return `محفظة ${CUR_NAMES[r.currency] ?? r.currency}`;
  if (r.destId === null) return "استثمار بدون وجهة";
  return destNames[r.destId] ?? "وجهة محذوفة";
}

// ---------- تحويل → صفوف دفتر الحركات ----------
export type TransferRow = {
  fromWallet: string;
  toWallet: string;
  fromCurrency: string;
  toCurrency: string;
  fromAmount: number;
  toAmount: number;
  ym: number;
};

// كل تحويل بيطلّع صف لكل طرف: صف خروج من الأولى وصف دخول للتانية
export function transferToLedger(t: TransferRow): LedgerRow[] {
  const a = parseRef(t.fromWallet);
  const b = parseRef(t.toWallet);
  const out: LedgerRow[] = [];
  if (a?.kind === "cur") {
    out.push({ kind: b?.kind === "inv" ? "investment" : "tout", currency: a.currency, ym: t.ym, amount: t.fromAmount, peer: t.toWallet });
  }
  if (b?.kind === "cur") {
    out.push({ kind: a?.kind === "inv" ? "iout" : "tin", currency: b.currency, ym: t.ym, amount: t.toAmount, peer: t.fromWallet });
  }
  return out;
}

export function transferToInv(t: TransferRow): InvRow[] {
  const a = parseRef(t.fromWallet);
  const b = parseRef(t.toWallet);
  const out: InvRow[] = [];
  if (a?.kind === "inv") out.push({ destId: a.destId, currency: t.fromCurrency, ym: t.ym, amount: t.fromAmount, dir: "out", peer: t.toWallet });
  if (b?.kind === "inv") out.push({ destId: b.destId, currency: t.toCurrency, ym: t.ym, amount: t.toAmount, dir: "in", peer: t.fromWallet });
  return out;
}

// ---------- كشف محافظ الصرف ----------
export function buildStatement(rows: LedgerRow[], start: number, end: number, rates: Rates): Statement {
  const by = new Map<string, CurrencyStatement>();
  const det = new Map<string, Map<string, FlowDetail>>();
  const get = (c: string) => {
    let st = by.get(c);
    if (!st) {
      st = { currency: c, opening: 0, income: 0, transferIn: 0, fromInvestment: 0, expenses: 0, investment: 0, transferOut: 0, closing: 0, details: [] };
      by.set(c, st);
      det.set(c, new Map());
    }
    return st;
  };

  for (const r of rows) {
    if (r.ym > end) continue; // بعد الفترة: مش بيدخل
    const st = get(r.currency);
    const plus = r.kind === "income" || r.kind === "tin" || r.kind === "iout";
    if (r.ym < start) {
      st.opening += plus ? r.amount : -r.amount; // قبل الفترة → رصيد أول المدة
      continue;
    }
    if (r.kind === "expense") st.expenses += r.amount;
    else {
      if (r.kind === "income") st.income += r.amount;
      else if (r.kind === "tin") st.transferIn += r.amount;
      else if (r.kind === "iout") st.fromInvestment += r.amount;
      else if (r.kind === "tout") st.transferOut += r.amount;
      else if (r.kind === "investment") st.investment += r.amount;
      const key = `${r.kind}|${r.peer ?? ""}`;
      const m = det.get(r.currency)!;
      const cur = m.get(key);
      if (cur) cur.amount += r.amount;
      else m.set(key, { kind: r.kind, peer: r.peer ?? "", amount: r.amount });
    }
  }

  const list: CurrencyStatement[] = [];
  for (const c of ORDER) {
    const st = get(c);
    st.closing = st.opening + st.income + st.transferIn + st.fromInvestment - st.expenses - st.investment - st.transferOut;
    st.details = [...det.get(c)!.values()];
    const active =
      st.opening !== 0 || st.income !== 0 || st.transferIn !== 0 || st.fromInvestment !== 0 || st.expenses !== 0 ||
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
    (c) => c.income === 0 && c.transferIn === 0 && c.fromInvestment === 0 && c.expenses === 0 && c.investment === 0 && c.transferOut === 0
  );
}

// ===================== محافظ الاستثمار =====================
// كل وجهة استثمار محفظة بعملتها (ثاندر = جنيه، دولار البيت = دولار...).
// الرصيد = رصيد أول المدة + الوارد − الصادر (كلها بعملة الوجهة).

export type InvRow = { destId: number | null; currency: string; ym: number; amount: number; dir: "in" | "out"; peer?: string };
export type InvDestInfo = { id: number; name: string; currency: string; target: number | null; active: boolean };
export type InvDetail = { dir: "in" | "out"; peer: string; amount: number };
export type InvWallet = {
  key: string;
  destId: number | null;
  name: string;
  currency: string;
  target: number | null;
  opening: number;
  deposits: number;
  withdrawals: number;
  closing: number;
  details: InvDetail[];
};

export function buildInvestmentWallets(rows: InvRow[], dests: InvDestInfo[], start: number, end: number): InvWallet[] {
  const by = new Map<string, InvWallet>();
  const det = new Map<string, Map<string, InvDetail>>();
  const order: string[] = [];
  const keyOf = (id: number | null, cur: string) => `${id ?? "none"}|${cur}`;
  const make = (id: number | null, cur: string): InvWallet => {
    const d = dests.find((x) => x.id === id);
    const own = !!d && d.currency === cur;
    const w: InvWallet = {
      key: keyOf(id, cur),
      destId: id,
      name: d ? d.name : id === null ? "بدون وجهة" : "وجهة محذوفة",
      currency: cur,
      target: own ? d!.target : null,
      opening: 0, deposits: 0, withdrawals: 0, closing: 0, details: [],
    };
    by.set(w.key, w);
    det.set(w.key, new Map());
    order.push(w.key);
    return w;
  };

  // كل وجهة نشطة تظهر بمحفظتها حتى لو لسه فاضية
  for (const d of dests) if (d.active) make(d.id, d.currency);

  for (const r of rows) {
    if (r.ym > end) continue;
    const w = by.get(keyOf(r.destId, r.currency)) ?? make(r.destId, r.currency);
    if (r.ym < start) {
      w.opening += r.dir === "in" ? r.amount : -r.amount;
      continue;
    }
    if (r.dir === "in") w.deposits += r.amount;
    else w.withdrawals += r.amount;
    const key = `${r.dir}|${r.peer ?? ""}`;
    const m = det.get(w.key)!;
    const cur = m.get(key);
    if (cur) cur.amount += r.amount;
    else m.set(key, { dir: r.dir, peer: r.peer ?? "", amount: r.amount });
  }

  const out: InvWallet[] = [];
  for (const k of order) {
    const w = by.get(k)!;
    w.closing = w.opening + w.deposits - w.withdrawals;
    w.details = [...det.get(k)!.values()];
    const own = dests.some((d) => d.id === w.destId && d.currency === w.currency && d.active);
    const active = w.opening !== 0 || w.deposits !== 0 || w.withdrawals !== 0;
    if (own || active) out.push(w);
  }
  return out;
}

// قيمة التحويل بالجنيه (لمقارنة الخطة): لو أي طرف جنيه ناخد مبلغه، وإلا بالسعر الافتراضي
export function transferValueEgp(t: Pick<TransferRow, "fromCurrency" | "toCurrency" | "fromAmount" | "toAmount">, rates: Rates): number {
  if (t.fromCurrency === "EGP") return t.fromAmount;
  if (t.toCurrency === "EGP") return t.toAmount;
  return t.fromAmount * (rates[t.fromCurrency as keyof Rates] ?? 1);
}
