/*
 * 作者: Void
 * 创建: 2026-12-18
 *
 * 描述: 询价域迁移：询价单表（买家提交 → 运营跟进状态机）+ 询价成交单表（交付 key 加密落库与毛利回溯）
 * （报价大厅与询价单设计 §3；交付 api_key 复用卡密加密设施 AES-256-GCM）
 */
import { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateInquiryTables1795400000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // ===== 询价单：24h 去重按（member_id, quote_id, 进行中状态）查询走 idx_inquiry_member =====
    await queryRunner.query(`CREATE TABLE "inquiry" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "creator" uuid, "create_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updater" uuid, "update_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "member_id" uuid NOT NULL, "quote_id" uuid NOT NULL, "model_id" uuid NOT NULL, "monthly_cents" integer NOT NULL, "contact_wx" character varying(64) NOT NULL DEFAULT '', "contact_phone" character varying(32) NOT NULL DEFAULT '', "contact_email" character varying(128) NOT NULL DEFAULT '', "company" character varying(128) NOT NULL DEFAULT '', "note" character varying(1000) NOT NULL DEFAULT '', "expect_delivery" character varying(64) NOT NULL DEFAULT '', "status" character varying(16) NOT NULL DEFAULT 'pending', "assigned_to" uuid, "closed_reason" character varying(255), "closed_at" TIMESTAMP WITH TIME ZONE, "admin_note" character varying(500) NOT NULL DEFAULT '', "last_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_inquiry" PRIMARY KEY ("id"))`)
    await queryRunner.query(`CREATE INDEX "idx_inquiry_member" ON "inquiry" ("member_id", "status")`)
    await queryRunner.query(`CREATE INDEX "idx_inquiry_status" ON "inquiry" ("status", "last_at")`)
    await queryRunner.query(`CREATE INDEX "idx_inquiry_quote" ON "inquiry" ("quote_id")`)

    // ===== 询价成交单：api_cipher 密文（v1 格式）+ 指纹；对客 / 成本折扣双落（毛利 P0 回溯，决策 4）=====
    await queryRunner.query(`CREATE TABLE "inquiry_order" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "creator" uuid, "create_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updater" uuid, "update_time" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, "inquiry_id" uuid NOT NULL, "member_id" uuid NOT NULL, "quote_id" uuid NOT NULL, "model_id" uuid NOT NULL, "api_cipher" text NOT NULL, "key_fingerprint" character(64) NOT NULL, "base_url" character varying(255) NOT NULL DEFAULT '', "rate_permille" integer NOT NULL, "cost_rate_permille" integer NOT NULL, "quantity" integer NOT NULL DEFAULT 1, "key_valid_until" TIMESTAMP WITH TIME ZONE, "admin_note" character varying(500) NOT NULL DEFAULT '', "filled_by" uuid NOT NULL, "filled_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_inquiry_order" PRIMARY KEY ("id"))`)
    await queryRunner.query(`CREATE INDEX "idx_inquiry_order_inquiry" ON "inquiry_order" ("inquiry_id")`)
    await queryRunner.query(`CREATE INDEX "idx_inquiry_order_member" ON "inquiry_order" ("member_id")`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "inquiry_order"`)
    await queryRunner.query(`DROP TABLE "inquiry"`)
  }
}
