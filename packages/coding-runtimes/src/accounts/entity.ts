import { Column, Entity, Index, PrimaryColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm'
import { pluginArtifactTableName } from '@xpert-ai/plugin-sdk'
import { NAMESPACE } from '../contracts.js'

@Entity(pluginArtifactTableName(NAMESPACE, 'coding_agent_account'))
@Index(['tenantId', 'organizationId', 'userId'])
export class CodingAgentAccount {
  @PrimaryColumn({ type: 'uuid' }) id!: string
  @Column({ type: 'varchar' }) tenantId!: string
  @Column({ type: 'varchar', nullable: true }) organizationId!: string | null
  @Column({ type: 'varchar' }) userId!: string
  @Column({ type: 'varchar' }) agent!: string
  @Column({ type: 'varchar', default: 'Codex' }) label!: string
  /** Durable use pin; changing the default never redirects an existing invocation. */
  @Column({ type: 'uuid', nullable: true, unique: true }) activeInvocationId!: string | null
  @Column({ type: 'varchar' }) method!: 'account' | 'api_key'
  @Column({ type: 'varchar', default: 'signed_out' }) status!: 'signed_out' | 'signing_in' | 'ready' | 'reauthentication_required' | 'stopping'
  @Column({ type: 'varchar', nullable: true }) identity!: string | null
  @Column({ type: 'text', nullable: true, select: false }) protectedState!: string | null
  @Column({ type: 'int', default: 1 }) revision!: number
  @CreateDateColumn({ type: 'timestamptz' }) createdAt!: Date
  @UpdateDateColumn({ type: 'timestamptz' }) updatedAt!: Date
}

@Entity(pluginArtifactTableName(NAMESPACE, 'coding_account_default'))
export class CodingAccountDefault {
  @PrimaryColumn({ type: 'uuid' }) id!: string
  @Column({ type: 'varchar' }) tenantId!: string
  @Column({ type: 'varchar', nullable: true }) organizationId!: string | null
  @Column({ type: 'varchar' }) userId!: string
  @Column({ type: 'varchar' }) agent!: string
  @Column({ type: 'uuid' }) accountId!: string
  @Column({ type: 'int', default: 1 }) revision!: number
}
