import {
  getCategories,
  getIncomeSources,
  getInvestmentDestinations,
  getPeople,
  getPlannedExpenses,
  getWallets,
} from "@/lib/queries";
import { SetupNotice } from "@/components/SetupNotice";
import QuickAdd from "@/components/QuickAdd";
import { WalletsCard } from "@/components/WalletsCard";
import {
  addExpenseEntry,
  addIncomeEntry,
  addInvestmentEntry,
  addTransfer,
} from "./actions";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let people, categories, destinations, sources, planned, wallets;
  try {
    [people, categories, destinations, sources, planned, wallets] = await Promise.all([
      getPeople(),
      getCategories(),
      getInvestmentDestinations(),
      getIncomeSources(),
      getPlannedExpenses(),
      getWallets(),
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
        wallets={<WalletsCard data={wallets} compact />}
      />
    </div>
  );
}
