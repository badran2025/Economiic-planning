import Link from "next/link";
import {
  getCategories,
  getInvestmentDestinations,
  getInvestmentProgress,
  getPeople,
  getIncomeSources,
  getPlannedExpenses,
  getSettings,
} from "@/lib/queries";
import { SetupNotice } from "@/components/SetupNotice";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import SimpleList from "@/components/SimpleList";
import IncomeSourcesEditor from "@/components/IncomeSourcesEditor";
import InvestmentDestinationsEditor from "@/components/InvestmentDestinationsEditor";
import PlannedExpensesEditor from "@/components/PlannedExpensesEditor";
import {
  addCategory,
  addIncomeSource,
  addInvestmentDestination,
  addPerson,
  addPlannedExpense,
  deleteCategory,
  deleteIncomeSource,
  deleteInvestmentDestination,
  deletePerson,
  deletePlannedExpense,
  loadDefaults,
  updateCategory,
  updateIncomeSource,
  updateInvestmentDestination,
  updatePerson,
  updatePlannedExpense,
  updateSettings,
} from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  let settings, people, categories, sources, planned, dests, progress;
  try {
    [settings, people, categories, sources, planned, dests, progress] = await Promise.all([
      getSettings(),
      getPeople(),
      getCategories(),
      getIncomeSources(),
      getPlannedExpenses(),
      getInvestmentDestinations(),
      getInvestmentProgress(),
    ]);
  } catch (e) {
    return <SetupNotice detail={e instanceof Error ? e.message : String(e)} />;
  }

  const costCenters = people.filter((p) => p.active).map((p) => ({ id: p.id, name: p.name }));
  const expenseItems = categories.filter((c) => c.active).map((c) => ({ id: c.id, name: c.name }));

  return (
    <div className="flex flex-col gap-6">
      <section>
        <Link href="/years" className="text-sm text-muted-foreground hover:text-foreground">← التحليل</Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">الإعدادات</h1>
        <p className="mt-1 text-sm text-muted-foreground">القوائم الثابتة اللي بتستخدمها وقت الإضافة والتحليل.</p>
      </section>

      <Card className="gap-2 p-4 text-sm">
        <p className="font-semibold">إزاي البيانات مرتبطة ببعض؟</p>
        <ul className="list-disc space-y-1 ps-5 text-muted-foreground">
          <li><b className="text-foreground">مصادر الدخل:</b> منين الفلوس بتيجي (راتب، إيجار، معاش).</li>
          <li><b className="text-foreground">بنود المصروفات:</b> طبيعة الصرف — اتصرف على إيه؟ (كهرباء، غاز، دروس، علاج).</li>
          <li><b className="text-foreground">مراكز التكلفة:</b> الجهة اللي بتتحمّل المصروف — اتصرف لمين؟ (البيت، يارا، محمد).</li>
          <li><b className="text-foreground">الميزانية الثابتة:</b> المصروفات المتكررة كل شهر = بند × مركز تكلفة × مبلغ.</li>
        </ul>
      </Card>

      <Tabs defaultValue="expense" dir="rtl" className="gap-4">
        <TabsList className="w-full sm:w-fit">
          <TabsTrigger value="income">الدخل</TabsTrigger>
          <TabsTrigger value="expense">المصروفات</TabsTrigger>
          <TabsTrigger value="investment">الاستثمار</TabsTrigger>
          <TabsTrigger value="general">عام</TabsTrigger>
        </TabsList>

        <TabsContent value="income" className="flex flex-col gap-4">
          <IncomeSourcesEditor
            items={sources.map((s) => ({ id: s.id, name: s.name, currency: s.currency, defaultAmount: s.defaultAmount, defaultRate: s.defaultRate }))}
            addAction={addIncomeSource}
            updateAction={updateIncomeSource}
            deleteAction={deleteIncomeSource}
          />
        </TabsContent>

        <TabsContent value="expense" className="flex flex-col gap-4">
          <div className="grid gap-4 md:grid-cols-2">
            <SimpleList
              title="بنود المصروفات"
              description="طبيعة الصرف — اتصرف على إيه؟ (كهرباء، غاز، مياه، دروس، علاج...)"
              items={expenseItems}
              addAction={addCategory}
              updateAction={updateCategory}
              deleteAction={deleteCategory}
            />
            <SimpleList
              title="مراكز التكلفة"
              description="الجهة اللي بتتحمّل المصروف — اتصرف لمين؟ (البيت، يارا، محمد...)"
              items={costCenters}
              addAction={addPerson}
              updateAction={updatePerson}
              deleteAction={deletePerson}
            />
          </div>
          <PlannedExpensesEditor
            items={planned.map((p) => ({ id: p.id, label: p.label, personId: p.personId, categoryId: p.categoryId, amountEgp: p.amountEgp }))}
            people={costCenters}
            categories={expenseItems}
            addAction={addPlannedExpense}
            updateAction={updatePlannedExpense}
            deleteAction={deletePlannedExpense}
          />
        </TabsContent>

        <TabsContent value="investment" className="flex flex-col gap-4">
          <InvestmentDestinationsEditor
            items={dests.map((d) => ({ id: d.id, name: d.name, currency: d.currency, percentage: d.percentage, targetAmount: d.targetAmount }))}
            progress={progress.map((p) => ({ id: p.id, currency: p.currency, actual: p.actual, target: p.target }))}
            addAction={addInvestmentDestination}
            updateAction={updateInvestmentDestination}
            deleteAction={deleteInvestmentDestination}
          />
        </TabsContent>

        <TabsContent value="general" className="flex flex-col gap-4">
          <Card className="gap-3 p-5">
            <h3 className="text-base font-bold">أسعار العملات الافتراضية</h3>
            <form action={updateSettings} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">اسم الموقع</Label>
                <Input name="siteTitle" defaultValue={settings.siteTitle} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">سعر الريال السعودي</Label>
                <Input type="text" inputMode="decimal" name="rateSar" defaultValue={String(settings.rateSar)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">سعر الدولار</Label>
                <Input type="text" inputMode="decimal" name="rateUsd" defaultValue={String(settings.rateUsd)} />
              </div>
              <Button type="submit">حفظ</Button>
            </form>
            <p className="text-xs text-muted-foreground">للاسترشاد فقط — سعر التحويل الفعلي بيتحدد مع كل عملية.</p>
          </Card>
          <Card className="flex-row flex-wrap items-center justify-between gap-3 p-4">
            <span className="text-sm text-muted-foreground">
              تحميل قوائم جاهزة (بنود مصروفات، مراكز تكلفة، مصادر دخل، وجهات استثمار) — بيتضاف بس للقوائم الفاضية.
            </span>
            <form action={loadDefaults}>
              <Button type="submit" variant="secondary">تحميل القوائم الافتراضية</Button>
            </form>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
