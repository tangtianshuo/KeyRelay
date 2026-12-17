import type { MigrationInterface, QueryRunner } from 'typeorm'

export class AddNovaPlanContent1795139300000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE sub_plan
        ADD COLUMN nova_image_model varchar(128),
        ADD COLUMN nova_agent_model varchar(128)
    `)
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE sub_plan DROP COLUMN nova_image_model, DROP COLUMN nova_agent_model')
  }
}
