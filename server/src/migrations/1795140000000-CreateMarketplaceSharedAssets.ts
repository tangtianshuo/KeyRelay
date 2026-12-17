import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateMarketplaceSharedAssets1795140000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS marketplace_shared_asset (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        creator uuid,
        create_time timestamptz NOT NULL DEFAULT now(),
        updater uuid,
        update_time timestamptz NOT NULL DEFAULT now(),
        deleted_at timestamptz,
        app_id uuid NOT NULL,
        kind varchar(16) NOT NULL,
        title varchar(120) NOT NULL,
        summary varchar(500) NOT NULL DEFAULT '',
        category varchar(64) NOT NULL DEFAULT '通用',
        tags jsonb NOT NULL DEFAULT '[]'::jsonb,
        payload_storage_key varchar(255) NOT NULL,
        payload_mime_type varchar(64) NOT NULL,
        payload_size bigint NOT NULL DEFAULT 0,
        payload_sha256 varchar(64) NOT NULL,
        cover_storage_key varchar(255),
        cover_mime_type varchar(64),
        meta jsonb NOT NULL DEFAULT '{}'::jsonb,
        author_member_id uuid NOT NULL,
        author_name varchar(64) NOT NULL DEFAULT '',
        status varchar(16) NOT NULL DEFAULT 'published',
        use_count int NOT NULL DEFAULT 0
      )
    `)
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS idx_msa_app_status_kind_created ON marketplace_shared_asset (app_id, status, kind, create_time)',
    )
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS idx_msa_author ON marketplace_shared_asset (app_id, author_member_id, status)',
    )
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS marketplace_shared_asset')
  }
}
