import { Column, Entity, Index, PrimaryColumn, CreateDateColumn, Unique, ForeignKey, Check } from 'typeorm'
import { pluginArtifactTableName } from '@xpert-ai/plugin-sdk'
import type { ReviewPipelineEvidenceContent, ReviewPipelineDeliveryReceipt } from './contract.js'

@Entity(pluginArtifactTableName('loopfactory_code_review', 'pipeline_binding'))
@Index(['tenantId', 'organizationId', 'projectId', 'userId'])
@Index('plugin_loopfactory_code_review_pipeline_subject', ['tenantId', 'organizationId', 'projectId', 'sourceKey', 'savedBindingId'], { unique: true })
@Unique('plugin_loopfactory_code_review_pipeline_binding_identity', ['id', 'tenantId', 'organizationId', 'projectId', 'userId'])
export class ReviewPipelineBinding {
  @PrimaryColumn({ type: 'uuid' }) id!: string
  @Column({ type: 'varchar' }) tenantId!: string
  @Column({ type: 'varchar' }) organizationId!: string
  @Column({ type: 'varchar' }) userId!: string
  @Column({ type: 'uuid' }) projectId!: string
  @Column({ type: 'varchar' }) assistantId!: string
  @Column({ type: 'varchar' }) workspaceId!: string
  @Column({ type: 'varchar', nullable: true }) sourceKey!: string | null
  @Column({ type: 'uuid', nullable: true }) savedBindingId!: string | null
  @Column({ type: 'uuid', nullable: true }) currentReviewId!: string | null
  @Column({ type: 'uuid', nullable: true }) instanceId!: string | null
  @CreateDateColumn({ type: 'timestamptz' }) createdAt!: Date
}

@Entity(pluginArtifactTableName('loopfactory_code_review', 'pipeline_evidence'))
@Unique('plugin_loopfactory_code_review_pipeline_evidence_operation', ['tenantId', 'organizationId', 'projectId', 'operationId', 'port'])
@ForeignKey(() => ReviewPipelineBinding, ['reviewId', 'tenantId', 'organizationId', 'projectId', 'userId'],
  ['id', 'tenantId', 'organizationId', 'projectId', 'userId'], { name: 'plugin_loopfactory_code_review_pipeline_evidence_scope' })
export class ReviewPipelineEvidence {
  @PrimaryColumn({ type: 'uuid' }) id!: string
  @Column({ type: 'varchar' }) tenantId!: string
  @Column({ type: 'varchar' }) organizationId!: string
  @Column({ type: 'varchar' }) userId!: string
  @Column({ type: 'uuid' }) projectId!: string
  @Column({ type: 'uuid' }) reviewId!: string
  @Column({ type: 'uuid' }) operationId!: string
  @Column({ type: 'varchar' }) port!: string
  @Column({ type: 'varchar' }) schemaRef!: string
  @Column({ type: 'varchar' }) digest!: string
  @Column({ type: 'jsonb' }) content!: ReviewPipelineEvidenceContent
  @CreateDateColumn({ type: 'timestamptz' }) createdAt!: Date
}

@Entity(pluginArtifactTableName('loopfactory_code_review', 'pipeline_delivery'))
@Unique('plugin_loopfactory_code_review_pipeline_delivery_operation', ['tenantId', 'organizationId', 'projectId', 'operationId'])
@ForeignKey(() => ReviewPipelineBinding, ['reviewId', 'tenantId', 'organizationId', 'projectId', 'userId'],
  ['id', 'tenantId', 'organizationId', 'projectId', 'userId'], { name: 'plugin_loopfactory_code_review_pipeline_delivery_scope' })
@Check('plugin_loopfactory_code_review_pipeline_delivery_status', `"status" IN ('sending', 'unknown', 'confirmed')`)
export class ReviewPipelineDelivery {
  @PrimaryColumn({ type: 'uuid' }) id!: string
  @Column({ type: 'varchar' }) tenantId!: string
  @Column({ type: 'varchar' }) organizationId!: string
  @Column({ type: 'varchar' }) userId!: string
  @Column({ type: 'uuid' }) projectId!: string
  @Column({ type: 'uuid' }) reviewId!: string
  @Column({ type: 'uuid' }) operationId!: string
  @Column({ type: 'varchar' }) headSha!: string
  @Column({ type: 'varchar' }) marker!: string
  @Column({ type: 'varchar' }) authorId!: string
  @Column({ type: 'text' }) body!: string
  @Column({ type: 'varchar' }) status!: 'sending' | 'unknown' | 'confirmed'
  @Column({ type: 'jsonb', nullable: true }) receipt!: ReviewPipelineDeliveryReceipt | null
  @CreateDateColumn({ type: 'timestamptz' }) createdAt!: Date
}
