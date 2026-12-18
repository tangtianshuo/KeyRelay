/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 供应商端重设计与角色拆分迁移：member 角色列与存量归类、供应商主体 v2（编号 / 简称 /
 * 资质选填组 / 联系方式组 / 售卖能力组 / 状态机重定义）、模型库表、报价表
 * （供应商端重新设计（报价分发模式）§4；角色拆分设计 §3）
 */
import { MigrationInterface, QueryRunner } from 'typeorm'

export class SupplierQuoteRefactor1795300000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // ===== 1. member 角色列：注册定型互斥（buyer / supplier），存量按是否已有供应商主体归类 =====
    await queryRunner.query(`ALTER TABLE "member" ADD COLUMN "role" character varying(16) NOT NULL DEFAULT 'buyer'`)
    await queryRunner.query(`UPDATE "member" SET "role" = 'supplier' WHERE "id" IN (SELECT "member_id" FROM "shop_supplier" WHERE "deleted_at" IS NULL)`)

    // ===== 2. shop_supplier v2：公开编号与简称 =====
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "code" character varying(16) NOT NULL DEFAULT ''`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "short_name" character varying(64) NOT NULL DEFAULT ''`)
    // 存量编号按创建顺序补发 S-001 起；简称默认取旧展示名
    await queryRunner.query(`WITH ranked AS (SELECT "id", ROW_NUMBER() OVER (ORDER BY "create_time") AS rn FROM "shop_supplier") UPDATE "shop_supplier" s SET "code" = 'S-' || LPAD(ranked.rn::text, 3, '0') FROM ranked WHERE s."id" = ranked.id`)
    await queryRunner.query(`UPDATE "shop_supplier" SET "short_name" = "display_name"`)
    await queryRunner.query(`CREATE UNIQUE INDEX "uk_shop_supplier_code" ON "shop_supplier" ("code") WHERE "deleted_at" IS NULL`)
    // 编号序列：注册事务内 nextval 取号，起点衔接存量最大值
    await queryRunner.query(`CREATE SEQUENCE "supplier_code_seq" START 1`)
    await queryRunner.query(`SELECT setval('supplier_code_seq', COALESCE((SELECT MAX(NULLIF(SUBSTRING("code" FROM 3), '')::integer) FROM "shop_supplier" WHERE "deleted_at" IS NULL), 0))`)

    // ===== 3. 主体资质（全部选填：不填不影响任何功能）=====
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "subject_type" character varying(16) NOT NULL DEFAULT ''`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "corp_name" character varying(128) NOT NULL DEFAULT ''`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "credit_code" character varying(64) NOT NULL DEFAULT ''`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "license_url" character varying(512) NOT NULL DEFAULT ''`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "legal_person" character varying(64) NOT NULL DEFAULT ''`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "corp_region" character varying(128) NOT NULL DEFAULT ''`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "person_name" character varying(64) NOT NULL DEFAULT ''`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "person_id_last4" character varying(4) NOT NULL DEFAULT ''`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "license_expires_at" TIMESTAMP WITH TIME ZONE`)

    // ===== 4. 联系方式（后台至少一项必填；管理员可见，公开页绝不下发）=====
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "contact_wx" character varying(64) NOT NULL DEFAULT ''`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "contact_phone" character varying(32) NOT NULL DEFAULT ''`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "contact_email" character varying(128) NOT NULL DEFAULT ''`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "contact_tg" character varying(64) NOT NULL DEFAULT ''`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "contact_backup" character varying(128) NOT NULL DEFAULT ''`)

    // ===== 5. 售卖能力（结构化录入，决定大厅筛选维度）=====
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "key_source_types" jsonb NOT NULL DEFAULT '[]'`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "cloud_vendors" jsonb NOT NULL DEFAULT '[]'`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "versions" character varying(16) NOT NULL DEFAULT 'both'`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "overseas_available" boolean NOT NULL DEFAULT false`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "can_supply_key" boolean NOT NULL DEFAULT false`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "lead_time" character varying(16) NOT NULL DEFAULT 'instant'`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "corp_pay" boolean NOT NULL DEFAULT false`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "invoice_type" character varying(16) NOT NULL DEFAULT 'none'`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "invoice_rate_permille" integer`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "settle_mode" character varying(16) NOT NULL DEFAULT 'cash'`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "prepay_permille" integer`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "prepay_threshold_cents" integer`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "credit_days" integer`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "min_monthly_cents" integer`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ADD COLUMN "admin_note" character varying(500) NOT NULL DEFAULT ''`)

    // ===== 6. 状态机重定义：审核制闸门后移（approved→active / disabled→suspended / 历史未通过直接放开）=====
    await queryRunner.query(`UPDATE "shop_supplier" SET "status" = CASE "status" WHEN 'approved' THEN 'active' WHEN 'disabled' THEN 'suspended' ELSE 'active' END`)
    // 旧审核制列保留可查但不再写入：放开 NOT NULL（display_name 的语义已由 short_name 承接）
    await queryRunner.query(`ALTER TABLE "shop_supplier" ALTER COLUMN "display_name" DROP NOT NULL`)

    // ===== 7. 模型库（平台统一维护的模型字典，不存官方价目——只比折扣不做金额换算）=====
    await queryRunner.query(`CREATE TABLE "model" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "creator" uuid, "create_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updater" uuid, "update_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "vendor" character varying(64) NOT NULL, "name" character varying(128) NOT NULL, "display_name" character varying(128) NOT NULL, "status" character varying(16) NOT NULL DEFAULT 'active', CONSTRAINT "PK_model" PRIMARY KEY ("id"))`)
    await queryRunner.query(`CREATE UNIQUE INDEX "uk_model_vendor_name" ON "model" ("vendor", "name") WHERE "deleted_at" IS NULL`)
    await queryRunner.query(`CREATE INDEX "idx_model_status" ON "model" ("status")`)

    // ===== 8. 报价表（唯一比价单位：供应商×模型×来源×云厂商×版本 五元组唯一；折扣千分比不落浮点）=====
    await queryRunner.query(`CREATE TABLE "quote" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "creator" uuid, "create_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updater" uuid, "update_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "supplier_id" uuid NOT NULL, "model_id" uuid NOT NULL, "source_type" character varying(16) NOT NULL, "cloud_vendor" character varying(32) NOT NULL DEFAULT '', "region" character varying(16) NOT NULL, "discount_permille" integer NOT NULL, "tax_included" boolean NOT NULL DEFAULT false, "valid_until" TIMESTAMP WITH TIME ZONE NOT NULL, "public_note" character varying(255) NOT NULL DEFAULT '', "note" character varying(500) NOT NULL DEFAULT '', "status" character varying(16) NOT NULL DEFAULT 'active', "created_by" uuid NOT NULL, "created_by_type" character varying(16) NOT NULL DEFAULT 'supplier', CONSTRAINT "PK_quote" PRIMARY KEY ("id"))`)
    // cloud_vendor 直采用空串占位：PG 唯一索引含 NULL 即互异，占位保证防重真实生效（merchant_no 同款教训）
    await queryRunner.query(`CREATE UNIQUE INDEX "uk_quote_supplier_model_source" ON "quote" ("supplier_id", "model_id", "source_type", "cloud_vendor", "region") WHERE "deleted_at" IS NULL`)
    await queryRunner.query(`CREATE INDEX "idx_quote_browse" ON "quote" ("model_id", "region", "status")`)
    await queryRunner.query(`CREATE INDEX "idx_quote_supplier" ON "quote" ("supplier_id", "status")`)
    await queryRunner.query(`CREATE INDEX "idx_quote_valid_until" ON "quote" ("valid_until")`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "quote"`)
    await queryRunner.query(`DROP TABLE "model"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "admin_note"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "min_monthly_cents"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "credit_days"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "prepay_threshold_cents"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "prepay_permille"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "settle_mode"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "invoice_rate_permille"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "invoice_type"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "corp_pay"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "lead_time"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "can_supply_key"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "overseas_available"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "versions"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "cloud_vendors"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "key_source_types"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "contact_backup"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "contact_tg"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "contact_email"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "contact_phone"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "contact_wx"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "license_expires_at"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "person_id_last4"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "person_name"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "corp_region"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "legal_person"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "license_url"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "credit_code"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "corp_name"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "subject_type"`)
    await queryRunner.query(`DROP INDEX "uk_shop_supplier_code"`)
    await queryRunner.query(`DROP SEQUENCE "supplier_code_seq"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "short_name"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" DROP COLUMN "code"`)
    await queryRunner.query(`ALTER TABLE "shop_supplier" ALTER COLUMN "display_name" SET NOT NULL`)
    await queryRunner.query(`ALTER TABLE "member" DROP COLUMN "role"`)
  }
}
