import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateNovaMemberConfig1795139000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE nova_member_config (
        app_id uuid NOT NULL REFERENCES app(id) ON DELETE CASCADE,
        member_id uuid NOT NULL REFERENCES member(id) ON DELETE CASCADE,
        scope varchar(10) NOT NULL CHECK (scope IN ('sidebar', 'canvas')),
        revision integer NOT NULL DEFAULT 1,
        instructions varchar(2000) NOT NULL DEFAULT '',
        updated_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (app_id, member_id, scope)
      )
    `)
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE nova_member_config')
  }
}
