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
import { CURRENCIES } from "@/lib/constants";

type Opt = { id: number; name: string };
type EntryType = "income" | "expense" | "investment";
type ServerAction = (fd: FormData) => Promise<void>;
type IncomeSource = { id: number; name: string; currency: string; defaultAmount: string | number; defaultRate: string | number };
type PlannedExpense = { id: number; label: string; personId: number | null; categoryId: number | null; amountEgp: string | number };

const NEW = "__new__";

const TYPES: { key: EntryType; label: string; base: string; active: string; submit: string; text: string }[] = [
  { key: "income", label: "دخل", base: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20", active: "bg-emerald-500/20 ring-2 ring-emerald-500/50", submit: "bg-emerald-600 text-white hover:bg-emerald-600/90", text: "text-emerald-600 dark:text-emerald-400" },
  { key: "expense", label: "مصروف", base: "bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20", active: "bg-rose-500/20 ring-2 ring-rose-500/50", submit: "bg-rose-600 text-white hover:bg-rose-600/90", text: "text-rose-600 dark:text-rose-400" },
  { key: "investment", label: "استثمار", base: "bg-blue-500/10 text-blue-700 dark:text-blue-300 hover:bg-blue-500/20", active: "bg-blue-500/20 ring-2 ring-blue-500/50", submit: "bg-blue-600 text-white hover:bg-blue-600/90", text: "text-blue-600 dark:text-blue-400" },
];

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="flex size-6 items-center justify-center rounded-full bg-muted text-xs font-bold tabular-nums">{n}</span>
        <h3 className="text-sm font-semibold">{title}</h3>
      </div>
      <div className="ps-8">{children}</div>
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
}: {
  people: Opt[];
  categories: Opt[];
  destinations: Opt[];
  incomeSources: IncomeSource[];
  plannedExpenses: PlannedExpense[];
  addIncome: ServerAction;
  addExpense: ServerAction;
  addInvestment: ServerAction;
  commitIncome?: unknown;
  commitExpense?: unknown;
}) {
  const [type, setType] = useState<EntryType>("expense");
  const [period, setPeriod] = useState(currentYM());
  const [currency, setCurrency] = useState("EGP");
  const [original, setOriginal] = useState("");
  const [rate, setRate] = useState("");
  // income
  const [incMode, setIncMode] = useState<"fixed" | "new">("fixed");
  const [sourceId, setSourceId] = useState("");
  const [newSource, setNewSource] = useState("");
  // expense
  const [expMode, setExpMode] = useState<"fixed" | "new">("new");
  const [plannedId, setPlannedId] = useState("");
  const [catSel, setCatSel] = useState("");
  const [catNew, setCatNew] = useState("");
  const [perSel, setPerSel] = useState("");
  const [perNew, setPerNew] = useState("");
  const [desc, setDesc] = useState("");
  // investment
  const [destSel, setDestSel] = useState("");
  const [destNew, setDestNew] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const isEgp = currency === "EGP";
  const egp = computeEgp(toNum(original), isEgp ? 1 : toNum(rate) || 0);
  const meta = TYPES.find((t) => t.key === type)!;

  function flash(msg: string) {
    setDone(msg);
    setTimeout(() => setDone(null), 2800);
  }
  function resetAll() {
    setOriginal(""); setRate(""); setCurrency("EGP");
    setSourceId(""); setNewSource("");
    setPlannedId(""); setCatSel(""); setCatNew(""); setPerSel(""); setPerNew(""); setDesc("");
    setDestSel(""); setDestNew("");
  }

  const catReady = catSel !== "" && (catSel !== NEW || catNew.trim() !== "");
  const whatReady =
    type === "income"
      ? incMode === "fixed" ? sourceId !== "" : newSource.trim() !== ""
      : type === "expense"
      ? expMode === "fixed" ? plannedId !== "" : (catReady || desc.trim() !== "")
      : (destSel !== "" && (destSel !== NEW || destNew.trim() !== "")) || desc.trim() !== "";

  async function onSubmit() {
    const fd = new FormData();
    const year = period.slice(0, 4);
    const month = String(parseInt(period.slice(5, 7), 10));
    fd.set("year", year);
    fd.set("month", month);
    fd.set("occurredOn", period + "-01");
    fd.set("currency", currency);
    fd.set("originalAmount", original);
    fd.set("rate", rate);

    setSaving(true);
    try {
      if (type === "income") {
        if (incMode === "fixed") {
          fd.set("sourceId", sourceId);
          fd.set("label", incomeSources.find((s) => String(s.id) === sourceId)?.name ?? "");
        } else {
          fd.set("label", newSource.trim());
          fd.set("saveSource", "1");
        }
        await addIncome(fd);
        flash("تم إضافة الدخل ✓");
      } else if (type === "expense") {
        fd.set("label", desc);
        if (catSel === NEW) fd.set("categoryNew", catNew.trim());
        else if (catSel) fd.set("categoryId", catSel);
        if (perSel === NEW) fd.set("personNew", perNew.trim());
        else if (perSel) fd.set("personId", perSel);
        await addExpense(fd);
        flash("تم إضافة المصروف ✓");
      } else {
        fd.set("label", desc);
        if (destSel === NEW) fd.set("destinationNew", destNew.trim());
        else if (destSel) fd.set("destinationId", destSel);
        await addInvestment(fd);
        flash("تم إضافة الاستثمار ✓");
      }
      resetAll();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="gap-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold tracking-tight">إضافة سريعة</h2>
        {done && <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{done}</span>}
      </div>

      {/* 1. النوع */}
      <Step n={1} title="نوع العملية">
        <div className="flex flex-wrap gap-2">
          {TYPES.map((t) => (
            <button key={t.key} type="button" onClick={() => { setType(t.key); resetAll(); }} className={cn("flex-1 basis-28 rounded-md px-3 py-2.5 text-sm font-semibold transition", t.base, type === t.key && t.active)}>
              {t.label}
            </button>
          ))}
        </div>
      </Step>

      {/* 2. الشهر والسنة */}
      <Step n={2} title="الشهر والسنة اللي العملية تخصّه">
        <MonthYearPicker value={period} onChange={setPeriod} />
        <p className="mt-1.5 text-xs text-muted-foreground">
          اختر الشهر اللي العملية تخصّه فعلاً — مثلاً فاتورة شهر 8 تتسجّل على شهر 8 حتى لو دفعتها في 9، وإيجار/راتب شهر معيّن يتسجّل على شهره.
        </p>
      </Step>

      {/* 3. المصدر / البند */}
      {type === "income" && (
        <Step n={3} title="مصدر الدخل">
          <div className="flex flex-col gap-3">
            <ModeTabs value={incMode} onChange={(m) => { setIncMode(m); setSourceId(""); setNewSource(""); }} fixedLabel="مصدر ثابت" newLabel="مصدر جديد" />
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
          </div>
        </Step>
      )}

      {type === "expense" && (
        <Step n={3} title="بند المصروف">
          <div className="flex flex-col gap-3">
            <ModeTabs value={expMode} onChange={(m) => { setExpMode(m); setPlannedId(""); }} fixedLabel="بند ثابت" newLabel="بند جديد" />
            {expMode === "fixed" ? (
              <div className="max-w-xs">
                <NativeSelect value={plannedId} onChange={(e) => {
                  const id = e.target.value; setPlannedId(id);
                  const pl = plannedExpenses.find((p) => String(p.id) === id);
                  if (pl) { setCatSel(pl.categoryId ? String(pl.categoryId) : ""); setPerSel(pl.personId ? String(pl.personId) : ""); setDesc(pl.label); setOriginal(String(toNum(pl.amountEgp))); setCurrency("EGP"); setRate("1"); }
                }}>
                  <NativeSelectOption value="">— اختر بند ثابت —</NativeSelectOption>
                  {plannedExpenses.map((p) => <NativeSelectOption key={p.id} value={String(p.id)}>{p.label}</NativeSelectOption>)}
                </NativeSelect>
                {plannedExpenses.length === 0 && <p className="mt-1 text-xs text-muted-foreground">مفيش بنود ثابتة — استخدم «بند جديد».</p>}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">مركز التكلفة</Label>
                  <NativeSelect value={catSel} onChange={(e) => setCatSel(e.target.value)}>
                    <NativeSelectOption value="">— بدون —</NativeSelectOption>
                    {categories.map((c) => <NativeSelectOption key={c.id} value={String(c.id)}>{c.name}</NativeSelectOption>)}
                    <NativeSelectOption value={NEW}>+ مركز تكلفة جديد</NativeSelectOption>
                  </NativeSelect>
                  {catSel === NEW && <Input className="mt-1.5" value={catNew} onChange={(e) => setCatNew(e.target.value)} placeholder="اسم مركز التكلفة الجديد" />}
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">المستفيد</Label>
                  <NativeSelect value={perSel} onChange={(e) => setPerSel(e.target.value)}>
                    <NativeSelectOption value="">— بدون —</NativeSelectOption>
                    {people.map((o) => <NativeSelectOption key={o.id} value={String(o.id)}>{o.name}</NativeSelectOption>)}
                    <NativeSelectOption value={NEW}>+ مستفيد جديد</NativeSelectOption>
                  </NativeSelect>
                  {perSel === NEW && <Input className="mt-1.5" value={perNew} onChange={(e) => setPerNew(e.target.value)} placeholder="اسم المستفيد الجديد" />}
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs text-muted-foreground">الوصف / البيان (اختياري)</Label>
                  <Input value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="مثلاً: فاتورة كهرباء" />
                </div>
              </div>
            )}
          </div>
        </Step>
      )}

      {type === "investment" && (
        <Step n={3} title="وجهة الاستثمار">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">الوجهة</Label>
              <NativeSelect value={destSel} onChange={(e) => setDestSel(e.target.value)}>
                <NativeSelectOption value="">— بدون —</NativeSelectOption>
                {destinations.map((o) => <NativeSelectOption key={o.id} value={String(o.id)}>{o.name}</NativeSelectOption>)}
                <NativeSelectOption value={NEW}>+ وجهة جديدة</NativeSelectOption>
              </NativeSelect>
              {destSel === NEW && <Input className="mt-1.5" value={destNew} onChange={(e) => setDestNew(e.target.value)} placeholder="اسم الوجهة الجديدة" />}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">الوصف (اختياري)</Label>
              <Input value={desc} onChange={(e) => setDesc(e.target.value)} />
            </div>
          </div>
        </Step>
      )}

      {/* 4. المبلغ */}
      {whatReady && (
        <Step n={4} title="المبلغ">
          <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">المبلغ الأصلي</Label>
                <Input type="text" inputMode="decimal" value={original} onChange={(e) => setOriginal(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">العملة</Label>
                <NativeSelect value={currency} onChange={(e) => setCurrency(e.target.value)}>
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
              <span className="text-sm text-muted-foreground">المقابل بالجنيه: <span className={cn("text-base font-bold tabular-nums", meta.text)}>{fmtEgp(egp)} EGP</span></span>
              <Button type="button" onClick={onSubmit} disabled={saving || toNum(original) === 0} className={cn(meta.submit)}>
                {saving ? "جارٍ الحفظ..." : `+ إضافة ${meta.label}`}
              </Button>
            </div>
          </div>
        </Step>
      )}
    </Card>
  );
}
