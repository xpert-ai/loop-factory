import { Column, CreateDateColumn, Entity, Index, PrimaryColumn } from 'typeorm'
import { pluginArtifactTableName } from '@xpert-ai/plugin-sdk'
import { NAMESPACE } from '../constants'
import type { FileRef } from './contracts'

@Entity(pluginArtifactTableName('loopfactory_coding_project', 'file_case'))
@Index(['tenantId', 'organizationId', 'projectId'])
export class FileDeliveryCase {
  @PrimaryColumn('uuid') id: string
  @Column('uuid') tenantId: string
  @Column({ type: 'uuid', nullable: true }) organizationId: string | null
  @Column('uuid') projectId: string
  @Column('uuid') createdById: string
  @Column('varchar') title: string
  @Column('int') revision: number
  @Column('jsonb') specification: FileRef
  @Column('uuid') bindingId: string
  @Column({ type: 'uuid', nullable: true }) instanceId: string | null
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date
}

// Pipeline owns lifecycle and scheduling. This record fences each producer and
// retains only exact file references; it is not another node-status table.
@Entity(pluginArtifactTableName('loopfactory_coding_project', 'file_operation'))
@Index(['tenantId', 'organizationId', 'projectId', 'caseId'])
export class FileDeliveryOperation {
  @PrimaryColumn('uuid') id: string
  @Column('uuid') tenantId: string
  @Column({ type: 'uuid', nullable: true }) organizationId: string | null
  @Column('uuid') projectId: string
  @Column('uuid') caseId: string
  @Column('varchar') phase: string
  @Column('jsonb') context: object
  @Column({ type: 'jsonb', nullable: true }) runtimeScope: object | null
  @Column({ type: 'jsonb', nullable: true }) runtimeBinding: object | null
  @Column({ type: 'jsonb', nullable: true }) outputs: object | null
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date
}
