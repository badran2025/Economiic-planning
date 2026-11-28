import { sql } from "drizzle-orm";
import { getDb } from "./index";
import { DDL_STATEMENTS } from "./ddl";

// جدول التحويلات اتضاف بعد النشر الأول، فبنتأكد إنه موجود تلقائياً (مرة لكل instance)
const TRANSFERS_DDL = DDL_STATEMENTS.find((s) => s.includes('"transfers"'))!;
let ready: Promise<void> | null = null;

export function ensureTransfersTable(): Promise<void> {
  if (!ready) {
    ready = getDb()
      .execute(sql.raw(TRANSFERS_DDL))
      .then(() => undefined)
      .catch((e) => {
        ready = null;
        throw e;
      });
  }
  return ready;
}
