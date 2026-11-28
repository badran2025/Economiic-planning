// جُمل إنشاء الجداول (idempotent) — تُنفّذ عبر مسار /api/setup بعد توصيل قاعدة البيانات.
export const DDL_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS "categories" (
    "id" serial PRIMARY KEY NOT NULL,
    "name" text NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "active" boolean DEFAULT true NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "expense_entries" (
    "id" serial PRIMARY KEY NOT NULL,
    "year" integer NOT NULL,
    "month" integer NOT NULL,
    "category_id" integer,
    "person_id" integer,
    "label" text DEFAULT '' NOT NULL,
    "currency" text DEFAULT 'EGP' NOT NULL,
    "original_amount" numeric(14, 2) DEFAULT '0' NOT NULL,
    "rate" numeric(14, 6) DEFAULT '1' NOT NULL,
    "amount_egp" numeric(14, 2) DEFAULT '0' NOT NULL,
    "occurred_on" date,
    "note" text DEFAULT '',
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "income_entries" (
    "id" serial PRIMARY KEY NOT NULL,
    "year" integer NOT NULL,
    "month" integer NOT NULL,
    "source_id" integer,
    "label" text DEFAULT '' NOT NULL,
    "currency" text DEFAULT 'EGP' NOT NULL,
    "original_amount" numeric(14, 2) DEFAULT '0' NOT NULL,
    "rate" numeric(14, 6) DEFAULT '1' NOT NULL,
    "amount_egp" numeric(14, 2) DEFAULT '0' NOT NULL,
    "occurred_on" date,
    "note" text DEFAULT '',
    "is_adhoc" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "income_sources" (
    "id" serial PRIMARY KEY NOT NULL,
    "name" text NOT NULL,
    "currency" text DEFAULT 'EGP' NOT NULL,
    "default_amount" numeric(14, 2) DEFAULT '0' NOT NULL,
    "default_rate" numeric(14, 6) DEFAULT '1' NOT NULL,
    "active" boolean DEFAULT true NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "investment_destinations" (
    "id" serial PRIMARY KEY NOT NULL,
    "name" text NOT NULL,
    "percentage" numeric(7, 4),
    "currency" text DEFAULT 'EGP' NOT NULL,
    "target_amount" numeric(14, 2),
    "sort_order" integer DEFAULT 0 NOT NULL,
    "active" boolean DEFAULT true NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "investment_entries" (
    "id" serial PRIMARY KEY NOT NULL,
    "year" integer NOT NULL,
    "month" integer NOT NULL,
    "destination_id" integer,
    "label" text DEFAULT '' NOT NULL,
    "currency" text DEFAULT 'EGP' NOT NULL,
    "original_amount" numeric(14, 2) DEFAULT '0' NOT NULL,
    "rate" numeric(14, 6) DEFAULT '1' NOT NULL,
    "amount_egp" numeric(14, 2) DEFAULT '0' NOT NULL,
    "occurred_on" date,
    "note" text DEFAULT '',
    "direction" text DEFAULT 'in' NOT NULL,
    "dest_currency" text,
    "dest_amount" numeric(14, 2),
    "migrated" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "people" (
    "id" serial PRIMARY KEY NOT NULL,
    "name" text NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "active" boolean DEFAULT true NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "planned_expenses" (
    "id" serial PRIMARY KEY NOT NULL,
    "label" text NOT NULL,
    "person_id" integer,
    "category_id" integer,
    "amount_egp" numeric(14, 2) DEFAULT '0' NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "settings" (
    "id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
    "site_title" text DEFAULT 'تخطيط الدخل' NOT NULL,
    "rate_sar" numeric(14, 6) DEFAULT '13.6' NOT NULL,
    "rate_usd" numeric(14, 6) DEFAULT '50' NOT NULL,
    "updated_at" timestamp with time zone DEFAULT now() NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "years" (
    "year" integer PRIMARY KEY NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS "transfers" (
    "id" serial PRIMARY KEY NOT NULL,
    "year" integer NOT NULL,
    "month" integer NOT NULL,
    "from_wallet" text DEFAULT '' NOT NULL,
    "to_wallet" text DEFAULT '' NOT NULL,
    "from_currency" text NOT NULL,
    "from_amount" numeric(14, 2) DEFAULT '0' NOT NULL,
    "to_currency" text NOT NULL,
    "to_amount" numeric(14, 2) DEFAULT '0' NOT NULL,
    "rate" numeric(14, 6) DEFAULT '1' NOT NULL,
    "note" text DEFAULT '',
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
  )`,
];

// هجرة الجداول الموجودة فعلاً (آمنة ومتكررة): بتضيف الأعمدة الجديدة لو مش موجودة
export const MIGRATION_STATEMENTS: string[] = [
  `ALTER TABLE "investment_destinations" ADD COLUMN IF NOT EXISTS "currency" text DEFAULT 'EGP' NOT NULL`,
  `ALTER TABLE "investment_entries" ADD COLUMN IF NOT EXISTS "direction" text DEFAULT 'in' NOT NULL`,
  `ALTER TABLE "investment_entries" ADD COLUMN IF NOT EXISTS "dest_currency" text`,
  `ALTER TABLE "investment_entries" ADD COLUMN IF NOT EXISTS "dest_amount" numeric(14, 2)`,
  // --- محافظ حقيقية للتحويلات + نقل الاستثمارات القديمة لجدول التحويلات (مرة واحدة) ---
  `ALTER TABLE "transfers" ADD COLUMN IF NOT EXISTS "from_wallet" text DEFAULT '' NOT NULL`,
  `ALTER TABLE "transfers" ADD COLUMN IF NOT EXISTS "to_wallet" text DEFAULT '' NOT NULL`,
  `ALTER TABLE "investment_entries" ADD COLUMN IF NOT EXISTS "migrated" boolean DEFAULT false NOT NULL`,
  `UPDATE "transfers" SET "from_wallet" = 'cur:' || "from_currency" WHERE "from_wallet" = ''`,
  `UPDATE "transfers" SET "to_wallet" = 'cur:' || "to_currency" WHERE "to_wallet" = ''`,
  // إيداع الاستثمار القديم = تحويل من محفظة الصرف لمحفظة الوجهة، والسحب العكس.
  // الـ CTE بيعلّم الصف "migrated" وبينقله في نفس اللحظة، فمش ممكن يتنقل مرتين.
  `WITH moved AS (
    UPDATE "investment_entries" SET "migrated" = true WHERE "migrated" = false RETURNING *
  )
  INSERT INTO "transfers"
    ("year", "month", "from_wallet", "to_wallet", "from_currency", "from_amount", "to_currency", "to_amount", "rate", "note", "created_at")
  SELECT m."year", m."month", m.fw, m.tw, m.fc, m.fa, m.tc, m.ta,
         COALESCE(ROUND(m.ta / NULLIF(m.fa, 0), 6), 1), COALESCE(m."note", ''), m."created_at"
  FROM (
    SELECT "year", "month", "note", "created_at",
      CASE WHEN "direction" = 'out' THEN 'inv:' || COALESCE("destination_id"::text, 'none') ELSE 'cur:' || "currency" END AS fw,
      CASE WHEN "direction" = 'out' THEN 'cur:' || "currency" ELSE 'inv:' || COALESCE("destination_id"::text, 'none') END AS tw,
      CASE WHEN "direction" = 'out' THEN COALESCE("dest_currency", "currency") ELSE "currency" END AS fc,
      CASE WHEN "direction" = 'out' THEN COALESCE("dest_amount", "original_amount") ELSE "original_amount" END AS fa,
      CASE WHEN "direction" = 'out' THEN "currency" ELSE COALESCE("dest_currency", "currency") END AS tc,
      CASE WHEN "direction" = 'out' THEN "original_amount" ELSE COALESCE("dest_amount", "original_amount") END AS ta
    FROM moved
  ) m`,
];
