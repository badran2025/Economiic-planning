import Link from "next/link";
import { getInvestmentData, getLedger, getYearsWithTotals } from "@/lib/queries";
import { InvestmentWallets } from "@/components/InvestmentWallets";
import { WalletStatements, WalletStrip } from "@/components/WalletStatements";
import { SetupNotice } from "@/components/SetupNotice";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ALL_END, ALL_START, buildInvestmentWallets, buildStatement, ymOf } from "@/lib/wallets";
import { addYear, loadDefaults } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function YearsPage() {
  let years, ledger, inv;
  try {
    [years, ledger, inv] = await Promise.all([getYearsWithTotals(), getLedger(), getInvestmentData()]);
  } catch (e) {
    return <SetupNotice detail={e instanceof Error ? e.message : String(e)} />;
  }

  const nextYear = new Date().getFullYear();
  const all = buildStatement(ledger.rows, ALL_START, ALL_END, ledger.rates);

  return (
    <div className="flex flex-col gap-8">
      <section>
        <h1 className="text-2xl font-bold tracking-tight">التحليل الإجمالي</h1>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">
          كل محفظة (عملة) ليها كشف حسابها لوحدها: بيدخلها دخل ووارد من تحويل، وبيطلع منها مصروفات واستثمار وتحويل.
        </p>
        <WalletStatements statement={all} periodLabel="من أول حركة لحد دلوقتي" />
      </section>

      <InvestmentWallets wallets={buildInvestmentWallets(inv.rows, inv.dests, ALL_START, ALL_END)} />

      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold tracking-tight">السنوات</h2>
          <form action={addYear} className="flex gap-2">
            <Input type="text" inputMode="numeric" name="year" defaultValue={nextYear} aria-label="السنة" className="w-28" />
            <Button type="submit">+ إضافة سنة</Button>
          </form>
        </div>

        {years.length === 0 ? (
          <Card className="items-center gap-3 p-8 text-center">
            <p className="text-muted-foreground">مفيش سنين لسه. أضف سنة من فوق، أو ابدأ الإضافة من تبويب «إضافة».</p>
            <form action={loadDefaults}>
              <Button type="submit" variant="secondary">تحميل التصنيفات الافتراضية</Button>
            </form>
            <p className="text-xs text-muted-foreground">اختياري — تقدر تعدّلها أو تحذفها بعدين من الإعدادات.</p>
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {years.map((y) => (
              <Link key={y.year} href={`/year/${y.year}`} className="block">
                <Card className="gap-3 p-5 transition-all hover:border-foreground/20 hover:shadow-md">
                  <div className="flex items-baseline justify-between">
                    <span className="text-2xl font-extrabold tabular-nums">{y.year}</span>
                    <span className="text-xs text-muted-foreground">عرض الشهور ←</span>
                  </div>
                  <WalletStrip statement={buildStatement(ledger.rows, ymOf(y.year, 1), ymOf(y.year, 12), ledger.rates)} />
                </Card>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
