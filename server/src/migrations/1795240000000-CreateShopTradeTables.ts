import { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateShopTradeTables1795240000000 implements MigrationInterface {
  name = 'CreateShopTradeTables1795240000000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 订单（商城核心设计 §2.5）
    await queryRunner.query(`CREATE TABLE "shop_order" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "creator" uuid, "create_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updater" uuid, "update_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "order_no" character varying(32) NOT NULL, "member_id" uuid NOT NULL, "request_no" character varying(64) NOT NULL, "supplier_id" uuid NOT NULL, "product_id" uuid NOT NULL, "product_title" character varying(128) NOT NULL, "spec" character varying(128) NOT NULL, "usage_note" character varying(2000) NOT NULL, "redemption_family" character varying(64) NOT NULL, "unit_price" integer NOT NULL, "supply_price" integer NOT NULL, "status" character varying(16) NOT NULL DEFAULT 'pending_pay', "pay_deadline" TIMESTAMP WITH TIME ZONE NOT NULL, "key_id" uuid NOT NULL, "paid_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_shop_order" PRIMARY KEY ("id"))`)
    await queryRunner.query(`CREATE UNIQUE INDEX "uk_shop_order_no" ON "shop_order" ("order_no") `)
    await queryRunner.query(`CREATE UNIQUE INDEX "uk_shop_order_request" ON "shop_order" ("member_id", "request_no") WHERE deleted_at IS NULL`)
    await queryRunner.query(`CREATE INDEX "idx_shop_order_member" ON "shop_order" ("member_id") `)
    await queryRunner.query(`CREATE INDEX "idx_shop_order_status" ON "shop_order" ("status") `)
    await queryRunner.query(`CREATE INDEX "idx_shop_order_pay_deadline" ON "shop_order" ("pay_deadline") `)
    await queryRunner.query(`CREATE INDEX "idx_shop_order_product" ON "shop_order" ("product_id") `)
    // 支付单（§2.6）
    await queryRunner.query(`CREATE TABLE "shop_payment" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "creator" uuid, "create_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updater" uuid, "update_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "order_id" uuid NOT NULL, "channel" character varying(16) NOT NULL, "merchant_no" character varying(32) NOT NULL DEFAULT '', "channel_order_no" character varying(64), "channel_trade_no" character varying(64), "payable" integer NOT NULL, "received" integer, "verify_status" character varying(16) NOT NULL DEFAULT 'pending', "verify_note" character varying(255), "next_check_at" TIMESTAMP WITH TIME ZONE, "paid_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_shop_payment" PRIMARY KEY ("id"))`)
    await queryRunner.query(`CREATE UNIQUE INDEX "uk_shop_payment_order" ON "shop_payment" ("order_id") WHERE deleted_at IS NULL`)
    await queryRunner.query(`CREATE UNIQUE INDEX "uk_shop_payment_channel_trade" ON "shop_payment" ("channel", "merchant_no", "channel_trade_no") WHERE channel_trade_no IS NOT NULL AND deleted_at IS NULL`)
    await queryRunner.query(`CREATE INDEX "idx_shop_payment_next_check" ON "shop_payment" ("next_check_at") `)
    await queryRunner.query(`CREATE INDEX "idx_shop_payment_verify" ON "shop_payment" ("verify_status") `)
    // 事件留痕（§2.8）
    await queryRunner.query(`CREATE TABLE "shop_event" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "biz_type" character varying(16) NOT NULL, "biz_id" uuid, "actor_type" character varying(16) NOT NULL, "actor_id" uuid, "action" character varying(32) NOT NULL, "detail" jsonb, "create_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_shop_event" PRIMARY KEY ("id"))`)
    await queryRunner.query(`CREATE INDEX "idx_shop_event_biz" ON "shop_event" ("biz_type", "biz_id") `)
    await queryRunner.query(`CREATE INDEX "idx_shop_event_time" ON "shop_event" ("create_time") `)
    // 售后工单（§2.7）
    await queryRunner.query(`CREATE TABLE "shop_case" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "creator" uuid, "create_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updater" uuid, "update_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "order_id" uuid NOT NULL, "opened_by" uuid NOT NULL, "issue_type" character varying(16) NOT NULL, "description" character varying(1000) NOT NULL, "status" character varying(24) NOT NULL DEFAULT 'open', "decision_note" character varying(500), "refund_channel_no" character varying(64), "handled_by" uuid, "handled_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_shop_case" PRIMARY KEY ("id"))`)
    await queryRunner.query(`CREATE INDEX "idx_shop_case_order" ON "shop_case" ("order_id") `)
    await queryRunner.query(`CREATE INDEX "idx_shop_case_status" ON "shop_case" ("status") `)
    await queryRunner.query(`CREATE INDEX "idx_shop_case_opener" ON "shop_case" ("opened_by") `)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."idx_shop_case_opener"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_case_status"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_case_order"`)
    await queryRunner.query(`DROP TABLE "shop_case"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_event_time"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_event_biz"`)
    await queryRunner.query(`DROP TABLE "shop_event"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_payment_verify"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_payment_next_check"`)
    await queryRunner.query(`DROP INDEX "public"."uk_shop_payment_channel_trade"`)
    await queryRunner.query(`DROP INDEX "public"."uk_shop_payment_order"`)
    await queryRunner.query(`DROP TABLE "shop_payment"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_order_product"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_order_pay_deadline"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_order_status"`)
    await queryRunner.query(`DROP INDEX "public"."idx_shop_order_member"`)
    await queryRunner.query(`DROP INDEX "public"."uk_shop_order_request"`)
    await queryRunner.query(`DROP INDEX "public"."uk_shop_order_no"`)
    await queryRunner.query(`DROP TABLE "shop_order"`)
  }
}
