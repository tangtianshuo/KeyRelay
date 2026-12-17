import type { MigrationInterface, QueryRunner } from 'typeorm'

export class ManageNovaPlanModels1795139400000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE sub_plan ADD COLUMN nova_models_configured boolean NOT NULL DEFAULT false')
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE sub_plan DROP COLUMN nova_models_configured')
  }
}
