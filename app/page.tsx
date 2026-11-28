import {
  getCategories,
  getIncomeSources,
  getInvestmentDestinations,
  getPeople,
  getPlannedExpenses,
  getLedger,
  getSettings,
} from "@/lib/queries";
import { SetupNotice } from "@/components/SetupNotice";
import QuickAdd from "@/components/QuickAdd";
import { WalletBalances } from "@/components/WalletStatements";
import { ALL_END, ALL_START, buildStatement } from "@/lib/wallets";
import {
  addExpenseEntry,
  addIncomeEntry,
  addInvestmentEntry,
  addTransfer,
} from "./actions";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let people, categories, destinations, sources, planned, ledger, settings;
  try {
    [people, categories, destinations, sources, planned, ledger, settings] = await Promise.all([
      getPeople(),
      getCategories(),
      getInvestmentDestinations(),
      getIncomeSources(),
      getPlannedExpenses(),
      getLedger(),
      getSettings(),
    ]);
  } catch (e) {
    return <SetupNotice detail={e instanceof Error ? e.message : String(e)} />;
  }

  const peopleOpts = people.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name }));
  const categoryOpts = categories.filter((c) => c.active).map((c) => ({ id: c.id, name: c.name }));
  const destOpts = destinations.filter((d) => d.active).map((d) => ({ id: d.id, name: d.name }));
  const sourceList = sources.filter((s) => s.active).map((s) => ({
    id: s.id, name: s.name, currency: s.currency, defaultAmount: s.defaultAmount, defaultRate: s.defaultRate,
  }));
  const plannedList = planned.map((p) => ({
    id: p.id, label: p.label, personId: p.personId, categoryId: p.categoryId, amountEgp: p.amountEgp,
  }));

  return (
    <div className="mx-auto max-w-2xl">
      <QuickAdd
        people={peopleOpts}
        categories={categoryOpts}
        destinations={destOpts}
        incomeSources={sourceList}
        plannedExpenses={plannedList}
        addIncome={addIncomeEntry}
        addExpense={addExpenseEntry}
        addInvestment={addInvestmentEntry}
        addTransfer={addTransfer}
        defaultRates={{ SAR: Number(settings.rateSar) || 1, USD: Number(settings.rateUsd) || 1 }}
        wallets={<WalletBalances statement={buildStatement(ledger.rows, ALL_START, ALL_END, ledger.rates)} />}
      />
    </div>
  );
}
