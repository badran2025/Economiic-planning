import Link from "next/link";
import {
  getCategories,
  getIncomeSources,
  getMonthExpenses,
  getMonthIncome,
  getInvestmentData,
  getLedger,
  getMonthTotals,
  getMonthTransfers,
  getPeople,
  getPlannedExpenses,
  getPlanSummary,
} from "@/lib/queries";
import { WalletStatements } from "@/components/WalletStatements";
import { buildInvestmentWallets, buildStatement, ymOf } from "@/lib/wallets";
import { InvestmentWallets } from "@/components/InvestmentWallets";
import { SetupNotice } from "@/components/SetupNotice";
import MonthSection, { type AnyEntry } from "@/components/MonthSection";
import { type GItem } from "@/components/GenerateRecurring";
import { PlanComparison } from "@/components/PlanComparison";
import { TransfersSection } from "@/components/TransfersSection";
import { monthName } from "@/lib/constants";
import { toNum } from "@/lib/format";
import {
  addExpenseEntry,
  addIncomeEntry,
  commitExpenseBatch,
  commitIncomeBatch,
  deleteExpenseEntry,
  deleteIncomeEntry,
  deleteTransfer,
  updateExpenseEntry,
  updateIncomeEntry,
} from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function MonthPage({
  params,
}: {
  params: Promise<{ year: string; month: string }>;
}) {
  const { year: yearStr, month: monthStr } = await params;
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);

  let totals, income, expenses, people, categories, plan, sources, planned, transfers, ledger, inv;
  try {
    [totals, income, expenses, people, categories, plan, sources, planned, transfers, ledger, inv] =
      await Promise.all([
        getMonthTotals(year, month),
        getMonthIncome(year, month),
        getMonthExpenses(year, month),
        getPeople(),
        getCategories(),
        getPlanSummary(),
        getIncomeSources(),
        getPlannedExpenses(),
        getMonthTransfers(year, month),
        getLedger(),
        getInvestmentData(),
      ]);
  } catch (e) {
    return <SetupNotice detail={e instanceof Error ? e.message : String(e)} />;
  }

  const peopleOpts = people.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name }));
  const categoryOpts = categories.filter((c) => c.active).map((c) => ({ id: c.id, name: c.name }));
  // أسماء المحافظ (للعرض: «وارد من ثاندر» بدل رقم الوجهة)
  const destNames: Record<number, string> = Object.fromEntries(inv.dests.map((d) => [d.id, d.name]));

  const incomeItems: GItem[] = sources
    .filter((s) => s.active)
    .map((s) => ({
      key: "i" + s.id,
      label: s.name,
      currency: s.currency,
      original: String(toNum(s.defaultAmount)),
      rate: String(toNum(s.defaultRate) || 1),
      personId: null,
      categoryId: null,
      sourceId: s.id,
    }));
  const expenseItems: GItem[] = planned.map((p) => ({
    key: "e" + p.id,
    label: p.label,
    currency: "EGP",
    original: String(toNum(p.amountEgp)),
    rate: "1",
    personId: p.personId,
    categoryId: p.categoryId,
    sourceId: null,
  }));

  return (
    <div className="flex flex-col gap-6">
      <section>
        <div className="mb-3 flex gap-1.5 text-sm text-muted-foreground">
          <Link href="/years" className="hover:text-foreground">التحليل</Link>
          <span>/</span>
          <Link href={`/year/${year}`} className="hover:text-foreground">
            سنة {year}
          </Link>
        </div>
        <h1 className="mb-4 text-2xl font-bold tracking-tight">
          {monthName(month)} <span className="tabular-nums">{year}</span>
        </h1>
        <WalletStatements
          statement={buildStatement(ledger.rows, ymOf(year, month), ymOf(year, month), ledger.rates)}
          showOpening
          periodLabel="كشف حساب كل محفظة خلال الشهر (رصيد أول المدة = اللي اترحّل من الشهور اللي قبله)"
          destNames={destNames}
        />
      </section>

      <InvestmentWallets
        destNames={destNames}
        showOpening
        periodLabel="حركة محافظ الاستثمار خلال الشهر"
        wallets={buildInvestmentWallets(inv.rows, inv.dests, ymOf(year, month), ymOf(year, month)).filter((w) => w.deposits !== 0 || w.withdrawals !== 0 || w.opening !== 0)}
      />

      <MonthSection
        type="income"
        title="الدخل"
        year={year}
        month={month}
        entries={income as unknown as AnyEntry[]}
        incomeSources={sources.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name }))}
        addAction={addIncomeEntry}
        updateAction={updateIncomeEntry}
        deleteAction={deleteIncomeEntry}
        genItems={incomeItems}
        commitIncome={commitIncomeBatch}
      />

      <MonthSection
        type="expense"
        title="المصروفات"
        year={year}
        month={month}
        entries={expenses as unknown as AnyEntry[]}
        people={peopleOpts}
        categories={categoryOpts}
        addAction={addExpenseEntry}
        updateAction={updateExpenseEntry}
        deleteAction={deleteExpenseEntry}
        genItems={expenseItems}
        commitExpense={commitExpenseBatch}
      />

      <TransfersSection year={year} month={month} items={transfers} destNames={destNames} deleteAction={deleteTransfer} />

      <PlanComparison plan={plan} actual={totals} />
    </div>
  );
}
