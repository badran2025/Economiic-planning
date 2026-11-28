export const MONTH_NAMES: string[] = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

export function monthName(m: number): string {
  return MONTH_NAMES[m - 1] ?? String(m);
}

export type CurrencyCode = "EGP" | "SAR" | "USD";

export const CURRENCIES: { code: CurrencyCode; label: string; symbol: string }[] = [
  { code: "EGP", label: "EGP", symbol: "EGP" },
  { code: "SAR", label: "SAR", symbol: "SAR" },
  { code: "USD", label: "USD", symbol: "USD" },
];

// محفظة الصرف = محفظة لكل عملة. الاسم اللي بيظهر للمستخدم:
export const WALLET_NAMES: Record<string, string> = { EGP: "محفظة الجنيه", SAR: "محفظة الريال", USD: "محفظة الدولار" };
export function walletName(code: string): string {
  return WALLET_NAMES[code] ?? code;
}
// «محفظة الجنيه (EGP)» — للقوائم المنسدلة
export function walletOptionLabel(code: string): string {
  return `${walletName(code)} (${code})`;
}

export function currencyLabel(code: string): string {
  return CURRENCIES.find((c) => c.code === code)?.label ?? code;
}
export function currencySymbol(code: string): string {
  return CURRENCIES.find((c) => c.code === code)?.symbol ?? code;
}

// تصنيفات افتراضية اختيارية (زر "تحميل التصنيفات الافتراضية")
export const DEFAULT_PEOPLE = [
  "البيت",
  "يارا",
  "محمد",
  "عبدالله",
  "أحمد",
  "علياء",
];

// بنود المصروفات = طبيعة الصرف (اتصرف على إيه؟)
export const DEFAULT_CATEGORIES = [
  "كهرباء",
  "غاز",
  "مياه",
  "إنترنت",
  "مصاريف المعيشة",
  "دروس خصوصية",
  "مصاريف دراسية",
  "مصاريف الكلية",
  "علاج",
  "مصروف شخصي",
  "مناسبات",
  "أخرى",
];

export const DEFAULT_INCOME_SOURCES: {
  name: string;
  currency: CurrencyCode;
  defaultAmount: number;
  defaultRate: number;
}[] = [
  { name: "راتب أحمد (السعودية)", currency: "SAR", defaultAmount: 5500, defaultRate: 13.6 },
  { name: "إيجار الشقة الأولى", currency: "EGP", defaultAmount: 9000, defaultRate: 1 },
  { name: "إيجار شقة الوالدة", currency: "EGP", defaultAmount: 5500, defaultRate: 1 },
  { name: "إيجار المحل", currency: "EGP", defaultAmount: 2500, defaultRate: 1 },
  { name: "المعاش", currency: "EGP", defaultAmount: 4500, defaultRate: 1 },
  { name: "شهادة يارا", currency: "EGP", defaultAmount: 2300, defaultRate: 1 },
];

export const DEFAULT_INVESTMENT_DESTINATIONS: {
  name: string;
  percentage: number | null;
  targetAmount: number | null;
}[] = [
  { name: "صندوق طوارئ الأسرة", percentage: 0.4, targetAmount: 148800 },
  { name: "أدوات منخفضة المخاطر", percentage: 0.3, targetAmount: null },
  { name: "استثمار طويل الأجل متنوع", percentage: 0.2, targetAmount: null },
  { name: "سيولة للأهداف والفرص", percentage: 0.1, targetAmount: null },
];
