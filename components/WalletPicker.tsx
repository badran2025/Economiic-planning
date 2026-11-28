"use client";

import { cn } from "@/lib/utils";
import { CURRENCIES, walletName } from "@/lib/constants";

// اختيار محفظة الصرف (محفظة لكل عملة) بأزرار واضحة — العملة بتتحدد من المحفظة
export default function WalletPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (currency: string) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="المحفظة">
      {CURRENCIES.map((c) => {
        const active = value === c.code;
        return (
          <button
            key={c.code}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(c.code)}
            className={cn(
              "flex flex-col items-center gap-0.5 rounded-lg border px-2 py-2.5 text-sm transition",
              active ? "border-primary bg-primary text-primary-foreground shadow-sm" : "bg-background hover:bg-muted"
            )}
          >
            <span className="font-semibold">{walletName(c.code)}</span>
            <span dir="ltr" className={cn("text-xs tabular-nums", active ? "opacity-80" : "text-muted-foreground")}>{c.code}</span>
          </button>
        );
      })}
    </div>
  );
}
