"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption, NativeSelectOptGroup } from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { toNum } from "@/lib/format";
import { CURRENCIES } from "@/lib/constants";
import { CUR_NAMES, invRef, curRef } from "@/lib/wallets";

type DestOpt = { id: number; name: string; currency: string };
type ServerAction = (fd: FormData) => Promise<void>;

export type WalletOption = { ref: string; label: string; currency: string; group: "cash" | "inv" };

const NEW = "inv:new";

// كل المحافظ في قائمة واحدة: محافظ الصرف + محفظة لكل وجهة استثمار
export function buildWalletOptions(destinations: DestOpt[]): WalletOption[] {
  const cash = CURRENCIES.map((c) => ({ ref: curRef(c.code), label: `محفظة ${CUR_NAMES[c.code] ?? c.code} (${c.code})`, currency: c.code, group: "cash" as const }));
  const inv = destinations.map((d) => ({ ref: invRef(d.id), label: `${d.name} (${d.currency})`, currency: d.currency, group: "inv" as const }));
  return [...cash, ...inv];
}

function StepTitle({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex size-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground tabular-nums">{n}</span>
      <h3 className="text-sm font-semibold">{children}</h3>
    </div>
  );
}

function Summary({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-sm">
      <span><span className="text-muted-foreground">{label}: </span><span className="font-semibold">{value}</span></span>
      <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={onEdit}>تغيير</Button>
    </div>
  );
}

function WalletSelect({
  value,
  onChange,
  options,
  allowNew,
}: {
  value: string;
  onChange: (v: string) => void;
  options: WalletOption[];
  allowNew?: boolean;
}) {
  const cash = options.filter((o) => o.group === "cash");
  const inv = options.filter((o) => o.group === "inv");
  return (
    <NativeSelect value={value} onChange={(e) => onChange(e.target.value)}>
      <NativeSelectOption value="">— اختر المحفظة —</NativeSelectOption>
      <NativeSelectOptGroup label="محافظ الصرف">
        {cash.map((o) => <NativeSelectOption key={o.ref} value={o.ref}>{o.label}</NativeSelectOption>)}
      </NativeSelectOptGroup>
      {(inv.length > 0 || allowNew) && (
        <NativeSelectOptGroup label="محافظ الاستثمار">
          {inv.map((o) => <NativeSelectOption key={o.ref} value={o.ref}>{o.label}</NativeSelectOption>)}
          {allowNew && <NativeSelectOption value={NEW}>+ وجهة استثمار جديدة</NativeSelectOption>}
        </NativeSelectOptGroup>
      )}
    </NativeSelect>
  );
}

// سعر مقروء: من جهة العملة الأغلى (1 USD = 50 EGP مش 1 EGP = 0.02 USD)
function rateText(r: number, from: string, to: string): string {
  const f = (x: number) => (Math.round(x * 10000) / 10000).toString();
  return r >= 1 ? `1 ${from} = ${f(r)} ${to}` : `1 ${to} = ${f(1 / r)} ${from}`;
}

// ===== تحويل من أي محفظة إلى أي محفظة (محفظة صرف أو محفظة استثمار) =====
// mode="invest": اختصار الاستثمار: إيداع (صرف ← استثمار) أو سحب (استثمار ← صرف)
export default function TransferWizard({
  period,
  destinations,
  addTransfer,
  mode,
  onDone,
  tone,
}: {
  period: string;
  destinations: DestOpt[];
  addTransfer: ServerAction;
  mode: "transfer" | "invest";
  onDone: (msg: string) => void;
  tone: { text: string; submit: string };
}) {
  const options = buildWalletOptions(destinations);
  const [step, setStep] = useState(3);
  const [dir, setDir] = useState<"in" | "out">("in"); // invest فقط: in = إيداع، out = سحب
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [fromAmt, setFromAmt] = useState("");
  const [toAmt, setToAmt] = useState("");
  const [newName, setNewName] = useState("");
  const [newCur, setNewCur] = useState("EGP");
  const [saving, setSaving] = useState(false);

  const optOf = (ref: string) => options.find((o) => o.ref === ref);
  const fromOpt = optOf(from);
  const toIsNew = to === NEW;
  const toOpt = toIsNew ? ({ ref: NEW, label: newName.trim() || "وجهة جديدة", currency: newCur, group: "inv" } as WalletOption) : optOf(to);

  const fromCur = fromOpt?.currency ?? "";
  const toCur = toOpt?.currency ?? "";
  const sameCur = !!fromCur && fromCur === toCur;
  const eff = sameCur ? toNum(fromAmt) : toNum(toAmt);
  const rate = fromCur && toCur && !sameCur && toNum(fromAmt) > 0 && toNum(toAmt) > 0 ? toNum(toAmt) / toNum(fromAmt) : 0;

  // الاختصار: بيحدد نوع الطرفين بس
  const fromOptions = mode === "invest" ? options.filter((o) => o.group === (dir === "in" ? "cash" : "inv")) : options;
  const toOptions = (mode === "invest" ? options.filter((o) => o.group === (dir === "in" ? "inv" : "cash")) : options).filter((o) => o.ref !== from);

  const stepOneReady = !!from && !!to && from !== to && (!toIsNew || newName.trim() !== "") && toNum(fromAmt) > 0;
  const ready = stepOneReady && eff > 0;

  async function submit() {
    const fd = new FormData();
    fd.set("year", period.slice(0, 4));
    fd.set("month", String(parseInt(period.slice(5, 7), 10)));
    fd.set("fromWallet", from);
    fd.set("toWallet", to);
    fd.set("fromAmount", fromAmt);
    fd.set("toAmount", sameCur ? fromAmt : toAmt);
    if (toIsNew) { fd.set("newDestName", newName.trim()); fd.set("newDestCurrency", newCur); }
    setSaving(true);
    try {
      await addTransfer(fd);
      onDone(mode === "invest" ? (dir === "in" ? "تم تسجيل الإيداع في الاستثمار ✓" : "تم تسجيل السحب من الاستثمار ✓") : "تم تسجيل التحويل ✓");
    } finally {
      setSaving(false);
    }
  }

  // ----- الخطوة 3: من محفظة + كام خرج -----
  if (step === 3) {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <StepTitle n={3}>{mode === "invest" && dir === "in" ? "الإيداع من أنهي محفظة؟" : "التحويل من أنهي محفظة؟"}</StepTitle>
          <div className="flex flex-col gap-3 ps-8">
            {mode === "invest" && (
              <div className="inline-flex w-fit rounded-md border p-0.5">
                {([["in", "إيداع في الاستثمار"], ["out", "سحب من الاستثمار"]] as const).map(([v, label]) => (
                  <button key={v} type="button" onClick={() => { setDir(v); setFrom(""); setTo(""); }} className={cn("rounded px-3 py-1.5 text-sm font-medium transition", dir === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            <div className="grid max-w-lg grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">من محفظة</Label>
                <WalletSelect value={from} onChange={(v) => { setFrom(v); if (v === to) setTo(""); }} options={fromOptions} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">المبلغ اللي خرج {fromCur && <span dir="ltr" className="inline-block">({fromCur})</span>}</Label>
                <Input type="text" inputMode="decimal" autoFocus value={fromAmt} onChange={(e) => setFromAmt(e.target.value)} />
              </div>
            </div>
            <div><Button type="button" disabled={!from || toNum(fromAmt) <= 0} onClick={() => setStep(4)}>التالي ←</Button></div>
          </div>
        </div>
      </div>
    );
  }

  // ----- الخطوة 4: إلى محفظة + كام وصل -----
  return (
    <div className="flex flex-col gap-4">
      <Summary label="من" value={`${fromOpt?.label ?? "—"} — ${fromAmt} ${fromCur}`} onEdit={() => setStep(3)} />
      <div className="flex flex-col gap-2">
        <StepTitle n={4}>إلى أنهي محفظة؟</StepTitle>
        <div className="ps-8">
          <div className="flex flex-col gap-4 rounded-lg border bg-muted/30 p-4">
            <div className="grid max-w-lg grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">إلى محفظة</Label>
                <WalletSelect value={to} onChange={setTo} options={toOptions} allowNew={mode === "invest" ? dir === "in" : true} />
              </div>
              {toIsNew && (
                <>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">اسم الوجهة الجديدة</Label>
                    <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="مثلاً: ثاندر" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">عملة الوجهة</Label>
                    <NativeSelect value={newCur} onChange={(e) => setNewCur(e.target.value)}>
                      {CURRENCIES.map((c) => <NativeSelectOption key={c.code} value={c.code}>{c.label}</NativeSelectOption>)}
                    </NativeSelect>
                  </div>
                </>
              )}
            </div>

            {toOpt && (sameCur ? (
              <p className="text-xs text-muted-foreground">نفس العملة ({toCur}) فالمبلغ اللي وصل هو نفس المبلغ اللي خرج.</p>
            ) : (
              <div className="max-w-xs space-y-1.5">
                <Label className="text-xs text-muted-foreground">المبلغ اللي وصل <span dir="ltr" className="inline-block">({toCur})</span></Label>
                <Input type="text" inputMode="decimal" value={toAmt} onChange={(e) => setToAmt(e.target.value)} />
                <p className="text-xs text-muted-foreground">اكتب المبلغ الفعلي اللي استلمته.</p>
              </div>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-muted-foreground">
                {sameCur ? "نفس العملة" : "سعر التحويل الفعلي: "}
                {!sameCur && (
                  <span dir="ltr" className={cn("inline-block text-base font-bold tabular-nums", tone.text)}>
                    {rate ? rateText(rate, fromCur, toCur) : "—"}
                  </span>
                )}
              </span>
              <Button type="button" onClick={submit} disabled={saving || !ready} className={cn(tone.submit)}>
                {saving ? "جارٍ الحفظ..." : mode === "invest" ? (dir === "in" ? "+ تسجيل الإيداع" : "+ تسجيل السحب") : "+ تسجيل التحويل"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
