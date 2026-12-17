import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateMarketplaceTables1795139600000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE marketplace_prompt (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        creator uuid,
        create_time timestamptz NOT NULL DEFAULT now(),
        updater uuid,
        update_time timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        app_id uuid NOT NULL,
        title varchar(120) NOT NULL,
        summary varchar(500) NOT NULL DEFAULT '',
        category varchar(64) NOT NULL DEFAULT '通用',
        tags jsonb NOT NULL DEFAULT '[]'::jsonb,
        content text NOT NULL,
        recommended_target varchar(32) NOT NULL DEFAULT 'both',
        status varchar(16) NOT NULL DEFAULT 'draft',
        sort_order int NOT NULL DEFAULT 0,
        use_count int NOT NULL DEFAULT 0,
        author_type varchar(16) NOT NULL DEFAULT 'official',
        author_member_id uuid,
        audit_status varchar(16) NOT NULL DEFAULT 'approved',
        pricing_type varchar(16) NOT NULL DEFAULT 'free',
        price int NOT NULL DEFAULT 0
      )
    `)
    await queryRunner.query(`CREATE INDEX idx_marketplace_prompt_app_status_sort ON marketplace_prompt (app_id, status, sort_order)`)
    await queryRunner.query(`CREATE INDEX idx_marketplace_prompt_category ON marketplace_prompt (category)`)

    await queryRunner.query(`
      CREATE TABLE marketplace_canvas (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        creator uuid,
        create_time timestamptz NOT NULL DEFAULT now(),
        updater uuid,
        update_time timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        app_id uuid NOT NULL,
        title varchar(120) NOT NULL,
        summary varchar(500) NOT NULL DEFAULT '',
        category varchar(64) NOT NULL DEFAULT '通用流程',
        tags jsonb NOT NULL DEFAULT '[]'::jsonb,
        zip_storage_key varchar(255) NOT NULL,
        zip_file_name varchar(255) NOT NULL,
        zip_file_size bigint NOT NULL DEFAULT 0,
        zip_sha256 varchar(64) NOT NULL,
        cover_storage_key varchar(255),
        project_count int NOT NULL DEFAULT 1,
        node_count int NOT NULL DEFAULT 0,
        status varchar(16) NOT NULL DEFAULT 'draft',
        sort_order int NOT NULL DEFAULT 0,
        use_count int NOT NULL DEFAULT 0,
        author_type varchar(16) NOT NULL DEFAULT 'official',
        author_member_id uuid,
        audit_status varchar(16) NOT NULL DEFAULT 'approved',
        pricing_type varchar(16) NOT NULL DEFAULT 'free',
        price int NOT NULL DEFAULT 0
      )
    `)
    await queryRunner.query(`CREATE INDEX idx_marketplace_canvas_app_status_sort ON marketplace_canvas (app_id, status, sort_order)`)
    await queryRunner.query(`CREATE INDEX idx_marketplace_canvas_category ON marketplace_canvas (category)`)
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS marketplace_canvas')
    await queryRunner.query('DROP TABLE IF EXISTS marketplace_prompt')
  }
}
