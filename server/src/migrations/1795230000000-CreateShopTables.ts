import { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateShopTables1795230000000 implements MigrationInterface {
  name = 'CreateShopTables1795230000000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 供应商（商城核心设计 §2.1）
    await queryRunner.query(`CREATE TABLE "shop_supplier" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "creator" uuid, "create_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updater" uuid, "update_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "member_id" uuid NOT NULL, "display_name" character varying(64) NOT NULL, "contact_note" character varying(255), "status" character varying(16) NOT NULL DEFAULT 'pending', "reject_reason" character varying(255), "reviewed_by" uuid, "reviewed_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_shop_supplier" PRIMARY KEY ("id"))`)
    await queryRunner.query(`CREATE UNIQUE INDEX "uk_shop_supplier_member" ON "shop_supplier" ("member_id") WHERE deleted_at IS NULL`)
    await queryRunner.query(`CREATE INDEX "idx_shop_supplier_status" ON "shop_supplier" ("status") `)
    // 商品（§2.2）
    await queryRunner.query(`CREATE TABLE "shop_product" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "creator" uuid, "create_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updater" uuid, "update_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "supplier_id" uuid NOT NULL, "title" character varying(128) NOT NULL, "summary" character varying(500), "category" character varying(32) NOT NULL, "redemption_family" character varying(64) NOT NULL, "spec" character varying(128) NOT NULL, "region" character varying(64), "usage_note" character varying(2000) NOT NULL, "after_sale_note" character varying(500), "retail_price" integer, "supply_price" integer, "status" character varying(16) NOT NULL DEFAULT 'draft', "reject_reason" character varying(255), "reviewed_by" uuid, "reviewed_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_shop_product" PRIMARY KEY ("id"))`)
    await queryRunner.query(`CREATE INDEX "idx_shop_product_supplier" ON "shop_product" ("supplier_id") `)
    await queryRunner.query(`CREATE INDEX "idx_shop_product_status" ON "shop_product" ("status") `)
    await queryRunner.query(`CREATE INDEX "idx_shop_product_category" ON "shop_product" ("category") `)
    // 导入批次（§2.3）
    await queryRunner.query(`CREATE TABLE "shop_import_batch" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "creator" uuid, "create_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updater" uuid, "update_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "product_id" uuid NOT NULL, "supplier_id" uuid NOT NULL, "supply_price" integer NOT NULL, "expires_at" TIMESTAMP WITH TIME ZONE, "request_no" character varying(64) NOT NULL, "total" integer NOT NULL DEFAULT '0', "success" integer NOT NULL DEFAULT '0', "duplicate" integer NOT NULL DEFAULT '0', "invalid" integer NOT NULL DEFAULT '0', "failed_lines" jsonb DEFAULT '[]', "imported_by" uuid NOT NULL, CONSTRAINT "PK_shop_import_batch" PRIMARY KEY ("id"))`)
    await queryRunner.query(`CREATE UNIQUE INDEX "uk_shop_import_batch_request" ON "shop_import_batch" ("supplier_id", "request_no") WHERE deleted_at IS NULL`)
    await queryRunner.query(`CREATE INDEX "idx_shop_import_batch_product" ON "shop_import_batch" ("product_id") `)
    // 卡密（§2.4：密文 + 指纹，同兑换体系跨商品唯一）
    await queryRunner.query(`CREATE TABLE "shop_key" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "creator" uuid, "create_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updater" uuid, "update_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "batch_id" uuid NOT NULL, "product_id" uuid NOT NULL, "redemption_family" character varying(64) NOT NULL, "cipher" text NOT NULL, "fingerprint" character(64) NOT NULL, "supply_price" integer NOT NULL DEFAULT 0, "status" character varying(16) NOT NULL DEFAULT 'available', "expires_at" TIMESTAMP WITH TIME ZONE, "order_id" uuid, CONSTRAINT "PK_shop_key" PRIMARY KEY ("id"))`)
    await queryRunner.query(`CREATE UNIQUE INDEX "uk_shop_key_family_fingerprint" ON "shop_key" ("redemption_family", "fingerprint") `)
    await queryRunner.query(`CREATE INDEX "idx_shop_key_product_status" ON "shop_key" ("product_id", "status") `)
    await queryRunner.query(`CREATE INDEX "idx_shop_key_order" ON "shop_key" ("order_id") `)
    await queryRunner.query(`CREATE INDEX "idx_shop_key_batch" ON "shop_key" ("batch_id") `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."idx_shop_key_batch"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_key_order"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_key_product_status"`)
    await queryRunner.query(`DROP INDEX "public"."uk_shop_key_family_fingerprint"`)
    await queryRunner.query(`DROP TABLE "shop_key"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_import_batch_product"`)
    await queryRunner.query(`DROP INDEX "public"."uk_shop_import_batch_request"`)
    await queryRunner.query(`DROP TABLE "shop_import_batch"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_product_category"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_product_status"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_product_supplier"`)
    await queryRunner.query(`DROP TABLE "shop_product"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_supplier_status"`)
    await queryRunner.query(`DROP INDEX "public"."uk_shop_supplier_member"`)
    await queryRunner.query(`DROP TABLE "shop_supplier"`)
  }
}
