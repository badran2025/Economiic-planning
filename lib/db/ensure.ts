import { sql } from "drizzle-orm";
import { getDb } from "./index";
import { DDL_STATEMENTS, MIGRATION_STATEMENTS } from "./ddl";

// جدول التحويلات وأعمدة الاستثمار اتضافوا بعد النشر الأول، فبنتأكد إنهم موجودين تلقائياً
// (مرة واحدة لكل instance، وكل الجمل idempotent).
const TRANSFERS_DDL = DDL_STATEMENTS.find((s) => s.includes('"transfers"'))!;
let ready: Promise<void> | null = null;

export function ensureSchema(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      const db = getDb();
      await db.execute(sql.raw(TRANSFERS_DDL));
      for (const stmt of MIGRATION_STATEMENTS) await db.execute(sql.raw(stmt));
    })().catch((e) => {
      ready = null;
      throw e;
    });
  }
  return ready;
}

// الاسم القديم (متستخدم في أماكن كتير)
export const ensureTransfersTable = ensureSchema;
