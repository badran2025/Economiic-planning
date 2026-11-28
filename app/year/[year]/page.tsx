import Link from "next/link";
import { getInvestmentData, getLedger } from "@/lib/queries";
import { InvestmentWallets } from "@/components/InvestmentWallets";
import { WalletStatements, WalletStrip } from "@/components/WalletStatements";
import { SetupNotice } from "@/components/SetupNotice";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { monthName } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { buildInvestmentWallets, buildStatement, isEmptyPeriod, ymOf } from "@/lib/wallets";

export const dynamic = "force-dynamic";

export default async function YearPage({
  params,
}: {
  params: Promise<{ year: string }>;
}) {
  const { year: yearStr } = await params;
  const year = parseInt(yearStr, 10);

  let ledger, inv;
  try {
    [ledger, inv] = await Promise.all([getLedger(), getInvestmentData()]);
  } catch (e) {
    return <SetupNotice detail={e instanceof Error ? e.message : String(e)} />;
  }

  const destNames: Record<number, string> = Object.fromEntries(inv.dests.map((d) => [d.id, d.name]));
  const yearStmt = buildStatement(ledger.rows, ymOf(year, 1), ymOf(year, 12), ledger.rates);
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = i + 1;
    const st = buildStatement(ledger.rows, ymOf(year, m), ymOf(year, m), ledger.rates);
    return { m, st, empty: isEmptyPeriod(st) };
  });

  return (
    <div className="flex flex-col gap-8">
      <section>
        <Link href="/years" className="text-sm text-muted-foreground hover:text-foreground">← التحليل</Link>
        <h1 className="mb-4 mt-1 text-2xl font-bold tracking-tight">
          سنة <span className="tabular-nums">{year}</span>
        </h1>
        <WalletStatements statement={yearStmt} showOpening periodLabel="كشف حساب كل محفظة خلال السنة" destNames={destNames} />
      </section>

      <InvestmentWallets
        destNames={destNames}
        showOpening
        periodLabel="حركة محافظ الاستثمار خلال السنة"
        wallets={buildInvestmentWallets(inv.rows, inv.dests, ymOf(year, 1), ymOf(year, 12))}
      />

      <section>
        <h2 className="mb-3 text-xl font-bold tracking-tight">الشهور</h2>
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
          {months.map(({ m, st, empty }) => (
            <Link key={m} href={`/year/${year}/month/${m}`} className="block">
              <Card className={cn("gap-3 p-4 transition-all hover:border-foreground/20 hover:shadow-md", empty && "opacity-70")}>
                <div className="flex items-center justify-between">
                  <span className="text-lg font-bold">{monthName(m)}</span>
                  <Badge variant="secondary">{empty ? "فاضي" : "تفاصيل ←"}</Badge>
                </div>
                <WalletStrip statement={st} />
              </Card>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
