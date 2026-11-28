import { computeEgp } from "./format";
import type { Rates } from "./wallets";

export type InvestmentInput = {
  direction: "in" | "out";            // in = إيداع في الوجهة، out = سحب منها
  walletCurrency: string;             // عملة محفظة الصرف (الريال مثلاً)
  walletAmount: number;               // المبلغ على جهة محفظة الصرف
  walletRate: number;                 // سعر عملة المحفظة بالجنيه
  destCurrency: string | null;        // عملة الوجهة (null = من غير وجهة)
  destAmountGiven: number;            // المبلغ على جهة الوجهة لو المستخدم كتبه (0 = ما كتبهوش)
  rates: Rates;                       // الأسعار الافتراضية للتقدير لو المبلغ المستلم ما اتكتبش
};

export type InvestmentDerived = {
  direction: "in" | "out";
  destCurrency: string | null;
  destAmount: number | null;          // null = نفس مبلغ وعملة الحركة
  amountEgp: number;                  // موجب للإيداع وسالب للسحب (عشان إجمالي الاستثمار يبقى صافي)
};

const r2 = (n: number) => Math.round(n * 100) / 100;

export function deriveInvestment(i: InvestmentInput): InvestmentDerived {
  const sign = i.direction === "out" ? -1 : 1;
  const amountEgp = sign * computeEgp(i.walletAmount, i.walletRate);

  if (!i.destCurrency) return { direction: i.direction, destCurrency: null, destAmount: null, amountEgp };
  // نفس العملة: المبلغين زي بعض
  if (i.destCurrency === i.walletCurrency) {
    return { direction: i.direction, destCurrency: i.destCurrency, destAmount: null, amountEgp };
  }
  // عملتين مختلفتين: المبلغ المستلم اللي كتبه المستخدم هو الأدق، وإلا نقدّره من الأسعار الافتراضية
  let destAmount = i.destAmountGiven;
  if (!(destAmount > 0)) {
    const destRate = i.rates[i.destCurrency as keyof Rates] || 1;
    destAmount = r2((i.walletAmount * i.walletRate) / destRate);
  }
  return { direction: i.direction, destCurrency: i.destCurrency, destAmount, amountEgp };
}
