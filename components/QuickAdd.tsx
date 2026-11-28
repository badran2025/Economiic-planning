"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import MonthYearPicker, { currentYM } from "@/components/MonthYearPicker";
import { cn } from "@/lib/utils";
import { computeEgp, fmtEgp, toNum } from "@/lib/format";
import { CURRENCIES, monthName } from "@/lib/constants";

type Opt = { id: number; name: string };
type DestOpt = { id: number; name: string; currency: string };
type EntryType = "income" | "expense" | "investment" | "transfer";
type ServerAction = (fd: FormData) => Promise<void>;
type IncomeSource = { id: number; name: string; currency: string; defaultAmount: string | number; defaultRate: string | number };
type PlannedExpense = { id: number; label: string; personId: number | null; categoryId: number | null; amountEgp: string | number };

const NEW = "__new__";

const TYPES: { key: EntryType; label: string; big: string; text: string; submit: string }[] = [
  { key: "income", label: "دخل", big: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 ring-emerald-500/40", text: "text-emerald-600 dark:text-emerald-400", submit: "bg-emerald-600 text-white hover:bg-emerald-600/90" },
  { key: "expense", label: "مصروف", big: "bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 ring-rose-500/40", text: "text-rose-600 dark:text-rose-400", submit: "bg-rose-600 text-white hover:bg-rose-600/90" },
  { key: "transfer", label: "تحويل", big: "bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 ring-amber-500/40", text: "text-amber-600 dark:text-amber-400", submit: "bg-amber-600 text-white hover:bg-amber-600/90" },
  { key: "investment", label: "استثمار", big: "bg-blue-500/10 text-blue-700 dark:text-blue-300 hover:bg-blue-500/20 ring-blue-500/40", text: "text-blue-600 dark:text-blue-400", submit: "bg-blue-600 text-white hover:bg-blue-600/90" },
];

function Summary({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm">
      <span><span className="text-muted-foreground">{label}: </span><span className="font-semibold">{value}</span></span>
      <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={onEdit}>تغيير</Button>
    </div>
  );
}

function StepTitle({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground tabular-nums">{n}</span>
      <h3 className="text-sm font-semibold">{children}</h3>
    </div>
  );
}

function ModeTabs({ value, onChange, fixedLabel, newLabel }: { value: "fixed" | "new"; onChange: (v: "fixed" | "new") => void; fixedLabel: string; newLabel: string }) {
  return (
    <div className="inline-flex rounded-md border p-0.5">
      {(["fixed", "new"] as const).map((m) => (
        <button key={m} type="button" onClick={() => onChange(m)} className={cn("rounded px-3 py-1.5 text-sm font-medium transition", value === m ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
          {m === "fixed" ? fixedLabel : newLabel}
        </button>
      ))}
    </div>
  );
}

export default function QuickAdd({
  people,
  categories,
  destinations,
  incomeSources,
  plannedExpenses,
  addIncome,
  addExpense,
  addInvestment,
  addTransfer,
  wallets,
  defaultRates,
}: {
  people: Opt[];
  categories: Opt[];
  destinations: DestOpt[];
  incomeSources: IncomeSource[];
  plannedExpenses: PlannedExpense[];
  addIncome: ServerAction;
  addExpense: ServerAction;
  addInvestment: ServerAction;
  addTransfer: ServerAction;
  wallets?: React.ReactNode;
  defaultRates?: { SAR: number; USD: number };
}) {
  const [type, setType] = useState<EntryType | null>(null);
  const [step, setStep] = useState(1);
  const [period, setPeriod] = useState(currentYM());
  const [currency, setCurrency] = useState("EGP");
  const [original, setOriginal] = useState("");
  const [rate, setRate] = useState("");
  const [incMode, setIncMode] = useState<"fixed" | "new">("fixed");
  const [sourceId, setSourceId] = useState("");
  const [newSource, setNewSource] = useState("");
  const [expMode, setExpMode] = useState<"fixed" | "new">("new");
  const [plannedId, setPlannedId] = useState("");
  const [catSel, setCatSel] = useState("");
  const [catNew, setCatNew] = useState("");
  const [perSel, setPerSel] = useState("");
  const [perNew, setPerNew] = useState("");
  const [desc, setDesc] = useState("");
  const [destSel, setDestSel] = useState("");
  const [destNew, setDestNew] = useState("");
  const [destNewCur, setDestNewCur] = useState("EGP");
  const [invDir, setInvDir] = useState<"in" | "out">("in");
  const [invWalletCur, setInvWalletCur] = useState("SAR");
  const [invWalletAmt, setInvWalletAmt] = useState("");
  const [invDestAmt, setInvDestAmt] = useState("");
  const [fromCur, setFromCur] = useState("SAR");
  const [fromAmt, setFromAmt] = useState("");
  const [toCur, setToCur] = useState("EGP");
  const [toAmt, setToAmt] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const isEgp = currency === "EGP";
  const egp = computeEgp(toNum(original), isEgp ? 1 : toNum(rate) || 0);
  const meta = TYPES.find((t) => t.key === type);

  function startOver() {
    setType(null); setStep(1);
    setCurrency("EGP"); setOriginal(""); setRate("");
    setIncMode("fixed"); setSourceId(""); setNewSource("");
    setExpMode("new"); setPlannedId(""); setCatSel(""); setCatNew(""); setPerSel(""); setPerNew(""); setDesc("");
    setDestSel(""); setDestNew(""); setDestNewCur("EGP");
    setInvDir("in"); setInvWalletCur("SAR"); setInvWalletAmt(""); setInvDestAmt("");
    setFromCur("SAR"); setFromAmt(""); setToCur("EGP"); setToAmt("");
  }
  function flash(msg: string) {
    setDone(msg);
    setTimeout(() => setDone(null), 3000);
  }

  const catReady = catSel !== "" && (catSel !== NEW || catNew.trim() !== "");
  const perOk = perSel === "" || perSel !== NEW || perNew.trim() !== "";
  const whatReady =
    type === "income"
      ? incMode === "fixed" ? sourceId !== "" : newSource.trim() !== ""
      : type === "expense"
      ? (expMode === "fixed" ? plannedId !== "" : catReady) && perOk
      : false;

  function whatSummary(): string {
    if (type === "income") return incMode === "fixed" ? (incomeSources.find((s) => String(s.id) === sourceId)?.name ?? "—") : newSource.trim() || "—";
    if (type === "expense") {
      if (expMode === "fixed") return plannedExpenses.find((p) => String(p.id) === plannedId)?.label ?? "—";
      const cat = catSel === NEW ? catNew.trim() : categories.find((c) => String(c.id) === catSel)?.name;
      const per = perSel === NEW ? perNew.trim() : people.find((o) => String(o.id) === perSel)?.name;
      return [cat, per].filter(Boolean).join(" — ") || "—";
    }
    return "—";
  }

  // ===== الاستثمار: وجهة + اتجاه (إيداع/سحب) + مبلغ خرج ومبلغ وصل =====
  const destChosen = destSel !== "" && (destSel !== NEW || destNew.trim() !== "");
  const destObj = destinations.find((o) => String(o.id) === destSel);
  const destCur = destSel === NEW ? destNewCur : destObj?.currency ?? "EGP";
  const destName = destSel === NEW ? destNew.trim() : destObj?.name ?? "—";
  const sameCur = destCur === invWalletCur;
  const rateOf = (c: string) => (c === "EGP" ? 1 : defaultRates?.[c as "SAR" | "USD"] ?? 1);
  // تقدير المبلغ على جهة الوجهة من الأسعار الافتراضية (بيظهر كاقتراح بس)
  const invEstimate = Math.round(((toNum(invWalletAmt) * rateOf(invWalletCur)) / rateOf(destCur)) * 100) / 100;
  const invDestEff = sameCur ? toNum(invWalletAmt) : toNum(invDestAmt);
  const invReady = toNum(invWalletAmt) > 0 && invDestEff > 0;
  const invRate = !sameCur && toNum(invWalletAmt) > 0 && toNum(invDestAmt) > 0 ? toNum(invDestAmt) / toNum(invWalletAmt) : 0;
  const walletWord = invDir === "in" ? "خرج من" : "وصل لـ";
  const fmtRate = (r: number) => (Math.round(r * 10000) / 10000).toString();
  // r = كام وحدة من عملة الوجهة بتقابل وحدة من عملة المحفظة. نعرضه من جهة العملة الأغلى عشان يتقري طبيعي
  const showRate = (r: number, wallet: string, dest: string) =>
    r >= 1 ? `1 ${wallet} = ${fmtRate(r)} ${dest}` : `1 ${dest} = ${fmtRate(1 / r)} ${wallet}`;

  async function submitInvestment() {
    const fd = new FormData();
    fd.set("year", period.slice(0, 4));
    fd.set("month", String(parseInt(period.slice(5, 7), 10)));
    fd.set("occurredOn", period + "-01");
    fd.set("direction", invDir);
    fd.set("currency", invWalletCur);
    fd.set("originalAmount", invWalletAmt);
    // سعر الجنيه لعملة المحفظة: لو الوجهة بالجنيه نحسبه من المبلغين الفعليين، وإلا السعر الافتراضي
    if (invWalletCur !== "EGP" && destCur === "EGP" && toNum(invDestAmt) > 0 && toNum(invWalletAmt) > 0) {
      fd.set("rate", String(toNum(invDestAmt) / toNum(invWalletAmt)));
    }
    if (!sameCur) fd.set("destAmount", invDestAmt);
    fd.set("label", desc);
    if (destSel === NEW) { fd.set("destinationNew", destNew.trim()); fd.set("destinationNewCurrency", destNewCur); }
    else if (destSel) fd.set("destinationId", destSel);
    setSaving(true);
    try {
      await addInvestment(fd);
      startOver();
      flash(invDir === "in" ? "تم تسجيل الإيداع في الاستثمار ✓" : "تم تسجيل السحب من الاستثمار ✓");
    } finally {
      setSaving(false);
    }
  }

  const trRate = toNum(fromAmt) > 0 && toNum(toAmt) > 0 ? toNum(toAmt) / toNum(fromAmt) : 0;
  const trReady = toNum(fromAmt) > 0 && toNum(toAmt) > 0 && fromCur !== toCur;

  async function submitTransfer() {
    const fd = new FormData();
    fd.set("year", period.slice(0, 4));
    fd.set("month", String(parseInt(period.slice(5, 7), 10)));
    fd.set("fromCurrency", fromCur);
    fd.set("fromAmount", fromAmt);
    fd.set("toCurrency", toCur);
    fd.set("toAmount", toAmt);
    setSaving(true);
    try {
      await addTransfer(fd);
      startOver();
      flash("تم تسجيل التحويل ✓");
    } finally {
      setSaving(false);
    }
  }

  async function onSubmit() {
    if (!type || type === "transfer" || type === "investment") return;
    const fd = new FormData();
    fd.set("year", period.slice(0, 4));
    fd.set("month", String(parseInt(period.slice(5, 7), 10)));
    fd.set("occurredOn", period + "-01");
    fd.set("currency", currency);
    fd.set("originalAmount", original);
    fd.set("rate", rate);
    setSaving(true);
    try {
      if (type === "income") {
        if (incMode === "fixed") { fd.set("sourceId", sourceId); fd.set("label", incomeSources.find((s) => String(s.id) === sourceId)?.name ?? ""); }
        else { fd.set("label", newSource.trim()); fd.set("saveSource", "1"); }
        await addIncome(fd);
      } else if (type === "expense") {
        fd.set("label", desc);
        if (catSel === NEW) fd.set("categoryNew", catNew.trim()); else if (catSel) fd.set("categoryId", catSel);
        if (perSel === NEW) fd.set("personNew", perNew.trim()); else if (perSel) fd.set("personId", perSel);
        await addExpense(fd);
      }
      const names: Record<string, string> = { income: "الدخل", expense: "المصروف" };
      const msg = `تم إضافة ${names[type]} ✓`;
      startOver();
      flash(msg);
    } finally {
      setSaving(false);
    }
  }

  // ===== Step 1: الاختيار الكبير =====
  if (!type || step === 1) {
    return (
      <div className="flex flex-col gap-4">
        {done && (
          <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-center text-sm font-bold text-emerald-700 dark:text-emerald-300">{done}</div>
        )}
        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-tight">إضافة عملية</h1>
          <p className="mt-1 text-sm text-muted-foreground">اختار نوع العملية عشان تبدأ</p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {TYPES.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => { setType(t.key); setStep(2); }}
              className={cn("flex min-h-36 flex-col items-center justify-center gap-2 rounded-xl ring-1 ring-inset transition", t.big)}
            >
              <span className="text-2xl font-extrabold">{t.label}</span>
              <span className="text-xs opacity-70">اضغط للإضافة</span>
            </button>
          ))}
        </div>
        {wallets}
      </div>
    );
  }

  const m = meta!;
  return (
    <Card className="gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold tracking-tight">إضافة {m.label}</h2>
        {done && <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{done}</span>}
      </div>

      {/* step 1 summary */}
      <Summary label="النوع" value={m.label} onEdit={startOver} />

      {/* Step 2: الشهر والسنة */}
      {step === 2 && (
        <div className="flex flex-col gap-2">
          <StepTitle n={2}>الشهر والسنة اللي العملية تخصّه</StepTitle>
          <div className="ps-8">
            <MonthYearPicker value={period} onChange={setPeriod} />
            <p className="mt-1.5 text-xs text-muted-foreground">اختر الشهر اللي العملية تخصّه فعلاً — فاتورة شهر 8 تتسجّل على 8 حتى لو دفعتها في 9.</p>
            <div className="mt-3"><Button type="button" onClick={() => setStep(3)}>التالي ←</Button></div>
          </div>
        </div>
      )}
      {step > 2 && <Summary label="الشهر" value={`${monthName(parseInt(period.slice(5, 7), 10))} ${period.slice(0, 4)}`} onEdit={() => setStep(2)} />}

      {/* Step 3: المصدر / البند */}
      {(type === "income" || type === "expense") && step === 3 && (
        <div className="flex flex-col gap-2">
          <StepTitle n={3}>{type === "income" ? "مصدر الدخل" : "بند المصروف"}</StepTitle>
          <div className="flex flex-col gap-3 ps-8">
            {type === "income" && (
              <>
                <ModeTabs value={incMode} onChange={(v) => { setIncMode(v); setSourceId(""); setNewSource(""); }} fixedLabel="مصدر ثابت" newLabel="مصدر جديد" />
                {incMode === "fixed" ? (
                  <div className="max-w-xs">
                    <NativeSelect value={sourceId} onChange={(e) => {
                      const id = e.target.value; setSourceId(id);
                      const src = incomeSources.find((s) => String(s.id) === id);
                      if (src) { setCurrency(src.currency); setOriginal(String(toNum(src.defaultAmount))); setRate(String(toNum(src.defaultRate) || 1)); }
                    }}>
                      <NativeSelectOption value="">— اختر مصدر —</NativeSelectOption>
                      {incomeSources.map((s) => <NativeSelectOption key={s.id} value={String(s.id)}>{s.name}</NativeSelectOption>)}
                    </NativeSelect>
                    {incomeSources.length === 0 && <p className="mt-1 text-xs text-muted-foreground">مفيش مصادر محفوظة — استخدم «مصدر جديد».</p>}
                  </div>
                ) : (
                  <div className="max-w-xs">
                    <Input value={newSource} onChange={(e) => setNewSource(e.target.value)} placeholder="اكتب اسم مصدر الدخل الجديد" />
                    <p className="mt-1 text-xs text-muted-foreground">هيتحفظ تلقائياً في مصادر الدخل بالإعدادات.</p>
                  </div>
                )}
              </>
            )}
            {type === "expense" && (
              <>
                <ModeTabs value={expMode} onChange={(v) => { setExpMode(v); setPlannedId(""); }} fixedLabel="بند ثابت" newLabel="بند جديد" />
                {expMode === "fixed" ? (
                  <div className="max-w-xs">
                    <NativeSelect value={plannedId} onChange={(e) => {
                      const id = e.target.value; setPlannedId(id);
                      const pl = plannedExpenses.find((p) => String(p.id) === id);
                      if (pl) { setCatSel(pl.categoryId ? String(pl.categoryId) : ""); setPerSel(pl.personId ? String(pl.personId) : ""); setDesc(""); setOriginal(String(toNum(pl.amountEgp))); setCurrency("EGP"); setRate("1"); }
                    }}>
                      <NativeSelectOption value="">— اختر بند ثابت —</NativeSelectOption>
                      {plannedExpenses.map((p) => <NativeSelectOption key={p.id} value={String(p.id)}>{p.label}</NativeSelectOption>)}
                    </NativeSelect>
                    {plannedExpenses.length === 0 && <p className="mt-1 text-xs text-muted-foreground">مفيش بنود ثابتة — استخدم «بند جديد».</p>}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-muted-foreground">بند المصروف</Label>
                      <NativeSelect value={catSel} onChange={(e) => setCatSel(e.target.value)}>
                        <NativeSelectOption value="">— اختر البند —</NativeSelectOption>
                        {categories.map((c) => <NativeSelectOption key={c.id} value={String(c.id)}>{c.name}</NativeSelectOption>)}
                        <NativeSelectOption value={NEW}>+ بند جديد</NativeSelectOption>
                      </NativeSelect>
                      {catSel === NEW && <Input className="mt-1.5" value={catNew} onChange={(e) => setCatNew(e.target.value)} placeholder="اسم البند الجديد" />}
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs text-muted-foreground">مركز التكلفة</Label>
                      <NativeSelect value={perSel} onChange={(e) => setPerSel(e.target.value)}>
                        <NativeSelectOption value="">— بدون —</NativeSelectOption>
                        {people.map((o) => <NativeSelectOption key={o.id} value={String(o.id)}>{o.name}</NativeSelectOption>)}
                        <NativeSelectOption value={NEW}>+ مركز تكلفة جديد</NativeSelectOption>
                      </NativeSelect>
                      {perSel === NEW && <Input className="mt-1.5" value={perNew} onChange={(e) => setPerNew(e.target.value)} placeholder="اسم مركز التكلفة الجديد" />}
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label className="text-xs text-muted-foreground">الوصف / البيان (اختياري)</Label>
                      <Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="مثلاً: فاتورة كهرباء شهر 8" />
                    </div>
                  </div>
                )}
              </>
            )}
            <div><Button type="button" disabled={!whatReady} onClick={() => setStep(4)}>التالي ←</Button></div>
          </div>
        </div>
      )}
      {(type === "income" || type === "expense") && step > 3 && <Summary label={type === "income" ? "المصدر" : "البند"} value={whatSummary()} onEdit={() => setStep(3)} />}

      {/* Step 4: المبلغ */}
      {(type === "income" || type === "expense") && step === 4 && (
        <div className="flex flex-col gap-2">
          <StepTitle n={4}>المبلغ</StepTitle>
          <div className="ps-8">
            <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">المبلغ الأصلي</Label>
                  <Input type="text" inputMode="decimal" autoFocus value={original} onChange={(e) => setOriginal(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">العملة</Label>
                  <NativeSelect value={currency} onChange={(e) => {
                    const c = e.target.value; setCurrency(c);
                    const d = defaultRates?.[c as "SAR" | "USD"];
                    if (c !== "EGP" && d) setRate(String(d));
                  }}>
                    {CURRENCIES.map((c) => <NativeSelectOption key={c.code} value={c.code}>{c.label}</NativeSelectOption>)}
                  </NativeSelect>
                </div>
                {!isEgp && (
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">سعر التحويل للجنيه</Label>
                    <Input type="text" inputMode="decimal" placeholder="13.6" value={rate} onChange={(e) => setRate(e.target.value)} />
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">المقابل بالجنيه: <span className={cn("text-base font-bold tabular-nums", m.text)}>{fmtEgp(egp)} EGP</span></span>
                <Button type="button" onClick={onSubmit} disabled={saving || toNum(original) === 0} className={cn(m.submit)}>
                  {saving ? "جارٍ الحفظ..." : `+ إضافة ${m.label}`}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* ===== استثمار: وجهة + اتجاه ===== */}
      {type === "investment" && step === 3 && (
        <div className="flex flex-col gap-2">
          <StepTitle n={3}>وجهة الاستثمار</StepTitle>
          <div className="flex flex-col gap-3 ps-8">
            <div className="inline-flex w-fit rounded-md border p-0.5">
              {([["in", "إيداع في الوجهة"], ["out", "سحب من الوجهة"]] as const).map(([v, label]) => (
                <button key={v} type="button" onClick={() => setInvDir(v)} className={cn("rounded px-3 py-1.5 text-sm font-medium transition", invDir === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                  {label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">الوجهة (محفظة الاستثمار)</Label>
                <NativeSelect value={destSel} onChange={(e) => setDestSel(e.target.value)}>
                  <NativeSelectOption value="">— اختر الوجهة —</NativeSelectOption>
                  {destinations.map((o) => <NativeSelectOption key={o.id} value={String(o.id)}>{o.name} ({o.currency})</NativeSelectOption>)}
                  <NativeSelectOption value={NEW}>+ وجهة جديدة</NativeSelectOption>
                </NativeSelect>
              </div>
              {destSel === NEW && (
                <>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">اسم الوجهة الجديدة</Label>
                    <Input value={destNew} onChange={(e) => setDestNew(e.target.value)} placeholder="مثلاً: ثاندر" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">عملة الوجهة</Label>
                    <NativeSelect value={destNewCur} onChange={(e) => setDestNewCur(e.target.value)}>
                      {CURRENCIES.map((c) => <NativeSelectOption key={c.code} value={c.code}>{c.label}</NativeSelectOption>)}
                    </NativeSelect>
                  </div>
                </>
              )}
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs text-muted-foreground">الوصف (اختياري)</Label>
                <Input value={desc} onChange={(e) => setDesc(e.target.value)} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {invDir === "in"
                ? "الإيداع بينقص من محفظة الصرف وبيزوّد رصيد الوجهة — مش مصروف."
                : "السحب بينقص من رصيد الوجهة وبيزوّد محفظة الصرف (مثلاً دولار البيت ← محفظة الجنيه وقت الزنقة)."}
            </p>
            <div><Button type="button" disabled={!destChosen} onClick={() => setStep(4)}>التالي ←</Button></div>
          </div>
        </div>
      )}
      {type === "investment" && step > 3 && <Summary label={invDir === "in" ? "إيداع في" : "سحب من"} value={`${destName} (${destCur})`} onEdit={() => setStep(3)} />}

      {/* ===== استثمار: المبلغين ===== */}
      {type === "investment" && step === 4 && (
        <div className="flex flex-col gap-2">
          <StepTitle n={4}>المبلغ</StepTitle>
          <div className="ps-8">
            <div className="flex flex-col gap-4 rounded-lg border bg-muted/30 p-4">
              {/* جهة محفظة الصرف */}
              <div>
                <p className="mb-1.5 text-sm font-semibold">
                  {invDir === "in" ? "المبلغ اللي خرج من محفظتك" : "المبلغ اللي وصل لمحفظتك"}
                </p>
                <div className="grid max-w-md grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">المبلغ</Label>
                    <Input type="text" inputMode="decimal" autoFocus value={invWalletAmt} onChange={(e) => setInvWalletAmt(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">{walletWord === "خرج من" ? "من محفظة" : "لمحفظة"}</Label>
                    <NativeSelect value={invWalletCur} onChange={(e) => setInvWalletCur(e.target.value)}>
                      {CURRENCIES.map((c) => <NativeSelectOption key={c.code} value={c.code}>{c.label}</NativeSelectOption>)}
                    </NativeSelect>
                  </div>
                </div>
              </div>

              {/* جهة الوجهة */}
              {sameCur ? (
                <p className="text-xs text-muted-foreground">نفس العملة ({destCur}) فالمبلغ على جهة {destName} هو نفس المبلغ.</p>
              ) : (
                <div>
                  <p className="mb-1.5 text-sm font-semibold">
                    {invDir === "in" ? "المبلغ اللي وصل للوجهة" : "المبلغ اللي خرج من الوجهة"}: <bdi>{destName}</bdi> (<bdi>{destCur}</bdi>)
                  </p>
                  <div className="grid max-w-md grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs text-muted-foreground">المبلغ بـ {destCur}</Label>
                      <Input type="text" inputMode="decimal" value={invDestAmt} placeholder={invEstimate > 0 ? String(invEstimate) : ""} onChange={(e) => setInvDestAmt(e.target.value)} />
                    </div>
                    {invEstimate > 0 && (
                      <div className="flex items-end">
                        <Button type="button" variant="outline" size="sm" onClick={() => setInvDestAmt(String(invEstimate))}>
                          استخدم التقدير ({invEstimate})
                        </Button>
                      </div>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">اكتب المبلغ الفعلي اللي استلمته. التقدير من سعر الإعدادات بس.</p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">
                  {sameCur ? "نفس العملة" : "سعر التحويل الفعلي: "}
                  {!sameCur && (
                    <span dir="ltr" className={cn("inline-block text-base font-bold tabular-nums", m.text)}>
                      {invRate ? showRate(invRate, invWalletCur, destCur) : "—"}
                    </span>
                  )}
                </span>
                <Button type="button" onClick={submitInvestment} disabled={saving || !invReady} className={cn(m.submit)}>
                  {saving ? "جارٍ الحفظ..." : invDir === "in" ? "+ تسجيل الإيداع" : "+ تسجيل السحب"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== تحويل بين عملتين ===== */}
      {type === "transfer" && step === 3 && (
        <div className="flex flex-col gap-2">
          <StepTitle n={3}>المبلغ اللي خرج</StepTitle>
          <div className="ps-8">
            <div className="grid max-w-md grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">المبلغ</Label>
                <Input type="text" inputMode="decimal" autoFocus value={fromAmt} onChange={(e) => setFromAmt(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">العملة</Label>
                <NativeSelect value={fromCur} onChange={(e) => setFromCur(e.target.value)}>
                  {CURRENCIES.map((c) => <NativeSelectOption key={c.code} value={c.code}>{c.label}</NativeSelectOption>)}
                </NativeSelect>
              </div>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">اللي اتخصم من رصيدك (مثلاً بالريال).</p>
            <div className="mt-3"><Button type="button" disabled={toNum(fromAmt) <= 0} onClick={() => setStep(4)}>التالي ←</Button></div>
          </div>
        </div>
      )}
      {type === "transfer" && step > 3 && <Summary label="خرج" value={`${fromAmt} ${fromCur}`} onEdit={() => setStep(3)} />}

      {type === "transfer" && step === 4 && (
        <div className="flex flex-col gap-2">
          <StepTitle n={4}>المبلغ اللي وصل</StepTitle>
          <div className="ps-8">
            <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-4">
              <div className="grid max-w-md grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">المبلغ</Label>
                  <Input type="text" inputMode="decimal" autoFocus value={toAmt} onChange={(e) => setToAmt(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">العملة</Label>
                  <NativeSelect value={toCur} onChange={(e) => setToCur(e.target.value)}>
                    {CURRENCIES.map((c) => <NativeSelectOption key={c.code} value={c.code}>{c.label}</NativeSelectOption>)}
                  </NativeSelect>
                </div>
              </div>
              {fromCur === toCur && <p className="text-xs text-rose-600">لازم العملتين تكون مختلفة.</p>}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">
                  سعر التحويل الفعلي:{" "}
                  <span className={cn("text-base font-bold tabular-nums", m.text)}>
                    {trRate ? (trRate >= 1 ? `1 ${fromCur} = ${(Math.round(trRate * 10000) / 10000).toString()} ${toCur}` : `1 ${toCur} = ${(Math.round((1 / trRate) * 10000) / 10000).toString()} ${fromCur}`) : "—"}
                  </span>
                </span>
                <Button type="button" onClick={submitTransfer} disabled={saving || !trReady} className={cn(m.submit)}>
                  {saving ? "جارٍ الحفظ..." : "+ تسجيل التحويل"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
