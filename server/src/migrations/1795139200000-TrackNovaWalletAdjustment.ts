import type { MigrationInterface, QueryRunner } from 'typeorm'

export class TrackNovaWalletAdjustment1795139200000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE nova_wallet_credit ADD COLUMN adjustment_started_at timestamptz')
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE nova_wallet_credit DROP COLUMN adjustment_started_at')
  }
}
