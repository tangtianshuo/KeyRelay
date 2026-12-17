import type { MigrationInterface, QueryRunner } from 'typeorm'

export class AddNovaPlanGroups1795139500000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE sub_plan
        ADD COLUMN nova_image_group varchar(64),
        ADD COLUMN nova_llm_group varchar(64)
    `)
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE sub_plan
        DROP COLUMN nova_llm_group,
        DROP COLUMN nova_image_group
    `)
  }
}
