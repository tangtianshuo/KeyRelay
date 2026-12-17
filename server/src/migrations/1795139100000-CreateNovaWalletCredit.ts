import type { MigrationInterface, QueryRunner } from 'typeorm'

export class CreateNovaWalletCredit1795139100000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE nova_wallet_credit (
        order_id uuid PRIMARY KEY REFERENCES "order"(id),
        app_id uuid NOT NULL,
        member_id uuid NOT NULL,
        quota bigint NOT NULL CHECK (quota > 0),
        credited_at timestamptz
      )
    `)
    await queryRunner.query('CREATE INDEX idx_nova_wallet_credit_pending ON nova_wallet_credit (app_id, member_id) WHERE credited_at IS NULL')
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE nova_wallet_credit')
  }
}
