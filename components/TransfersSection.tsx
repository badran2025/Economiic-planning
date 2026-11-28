import { Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { fmtNumber, toNum } from "@/lib/format";

type Transfer = {
  id: number;
  fromCurrency: string;
  fromAmount: string | number;
  toCurrency: string;
  toAmount: string | number;
  rate: string | number;
};

export function TransfersSection({
  year,
  month,
  items,
  deleteAction,
}: {
  year: number;
  month: number;
  items: Transfer[];
  deleteAction: (fd: FormData) => Promise<void>;
}) {
  if (items.length === 0) return null;
  return (
    <Card className="gap-3 p-5">
      <div>
        <h3 className="text-base font-bold">التحويلات بين العملات</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          نقل رصيد من عملة لعملة — مش دخل ولا مصروف، فمش بتدخل في إجمالي الدخل والمصروفات.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        {items.map((t) => (
          <div key={t.id} className="flex items-center justify-between gap-2 rounded-md bg-muted/50 px-3 py-2">
            <span className="text-sm tabular-nums">
              <b>{fmtNumber(t.fromAmount)}</b> {t.fromCurrency} ← <b>{fmtNumber(t.toAmount)}</b> {t.toCurrency}
              <span className="ms-2 text-xs text-muted-foreground">
                (1 {t.fromCurrency} = {fmtNumber(toNum(t.rate), 4)} {t.toCurrency})
              </span>
            </span>
            <form action={deleteAction}>
              <input type="hidden" name="id" value={t.id} />
              <input type="hidden" name="year" value={year} />
              <input type="hidden" name="month" value={month} />
              <Button type="submit" variant="ghost" size="icon" className="size-8 text-rose-600 hover:text-rose-600" aria-label="حذف">
                <Trash2 className="size-4" />
              </Button>
            </form>
          </div>
        ))}
      </div>
    </Card>
  );
}
