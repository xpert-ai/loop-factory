import { randomUUID } from 'node:crypto'
import { DataSource, EntitySchema, Table } from 'typeorm'
import { DefaultRuntimeCapabilityRegistry, ProjectAccessRuntimeCapability, ProjectFilesRuntimeCapability,
  ProjectPipelinesRuntimeCapability, ProjectPipelineEvidenceRuntimeCapability, ProjectPipelineCommandsRuntimeCapability,
  type ProjectPipelineAssistantContext, type ProjectPipelineOperationContext, type ProjectPipelineContext } from '@xpert-ai/plugin-sdk'
import type { ProjectPipelineGraph, ProjectPipelineJsonValue, ProjectPipelineStartReceipt, ProjectPipelineEvidenceRef } from '@xpert-ai/contracts'
import { FileDeliveryCase, FileDeliveryOperation } from './entities'
import { FileDeliveryFiles, bytesHash } from './files'
import { FileDeliveryStore, caseRoot } from './store'
import { FileDeliveryStages } from './stages'
import { FileImplementation } from './implementation'
import { refs } from './contracts'
import { TYPE, digest } from '../constants'

const common = { id: { type: 'varchar' as const, primary: true }, tenantId: { type: 'varchar' as const },
  organizationId: { type: 'varchar' as const, nullable: true }, projectId: { type: 'varchar' as const }, createdAt: { type: 'datetime' as const, createDate: true } }
const schemas = [new EntitySchema<FileDeliveryCase>({ name: 'FileDeliveryCase', target: FileDeliveryCase, columns: {
  ...common, createdById: { type: 'varchar' }, title: { type: 'varchar' }, revision: { type: 'int' },
  specification: { type: 'simple-json' }, bindingId: { type: 'varchar' }, instanceId: { type: 'varchar', nullable: true }
} }), new EntitySchema<FileDeliveryOperation>({ name: 'FileDeliveryOperation', target: FileDeliveryOperation, columns: {
  ...common, caseId: { type: 'varchar' }, phase: { type: 'varchar' }, context: { type: 'simple-json' },
  runtimeScope: { type: 'simple-json', nullable: true }, runtimeBinding: { type: 'simple-json', nullable: true }, outputs: { type: 'simple-json', nullable: true }
} })]

export async function postgresFixture(url: string) {
  if (!/^\/xpert_pipeline_test_[a-z0-9_]+$/.test(new URL(url).pathname)) throw Error('Dedicated test database required')
  const schema = 'file_cases_' + randomUUID().replaceAll('-', '')
  const entities = [FileDeliveryCase, FileDeliveryOperation]
  const db = await new DataSource({ type: 'postgres', url, schema, entities, extra: { max: 6,
    application_name: schema, options: `-c search_path=${schema},public -c statement_timeout=5000` } }).initialize()
  const close = async () => {
    try { await db.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`) }
    finally { await db.destroy() }
  }
  try {
    await db.query(`CREATE SCHEMA "${schema}"`)
    const runner = db.createQueryRunner()
    try { for (const entity of entities) await runner.createTable(Table.create(db.getMetadata(entity), db.driver)) }
    finally { await runner.release() }
    return { db, close }
  } catch (error) { await close(); throw error }
}

export async function fileFixture(database?: DataSource) {
  const db = database ?? await new DataSource({ type: 'sqljs', entities: schemas, synchronize: true }).initialize()
  const actor = { tenantId: randomUUID(), organizationId: randomUUID(), userId: randomUUID() }, projectId = randomUUID()
  const capabilities = new DefaultRuntimeCapabilityRegistry(), memory = new Map<string, Buffer>()
  const scope = { actor, projectId }
  let permitted = true
  const access = async (c: ProjectPipelineContext) => {
    if (!permitted || c.actor.tenantId !== actor.tenantId || c.actor.organizationId !== actor.organizationId || c.projectId !== projectId)
      throw Error('project_denied')
    return { projectId, role: 'owner' as const, canManage: true, archived: false, ...TYPE }
  }
  capabilities.register(ProjectAccessRuntimeCapability, { assertEdit: access, assertManage: access,
    assertAssistant: access, listReadable: async c => {
      if (!c.projectIds?.includes(projectId)) return []
      return [await access({ actor: c.actor, projectId })]
    } })
  capabilities.register(ProjectFilesRuntimeCapability, {
    list: async c => { await access(c); return [...memory].map(([path, buffer]) => ({ path, size: buffer.length, kind: 'file', updatedAt: '' })) },
    read: async c => { await access(c); const buffer = memory.get(c.path); if (!buffer) throw Object.assign(Error('file_missing'), { code: 'ENOENT' }); return { buffer, sha256: bytesHash(buffer) } },
    mkdir: async c => { await access(c) }, move: async () => { throw Error('unused') },
    write: async c => { await access(c); const previous = memory.get(c.path)
      if ((previous ? bytesHash(previous) : null) !== c.expectedHash) throw Error('write_conflict')
      memory.set(c.path, Buffer.from(c.buffer)); return { sha256: bytesHash(c.buffer) }
    }
  })
  const files = new FileDeliveryFiles(capabilities), store = new FileDeliveryStore(db.getRepository(FileDeliveryCase),
    db.getRepository(FileDeliveryOperation), capabilities, files)
  const id = randomUUID(), instanceId = randomUUID()
  const row = await store.cases.save({ ...actor, id, projectId, createdById: actor.userId, title: 'Fixture package',
    revision: 1, specification: await files.put(scope, `${caseRoot(id)}/specification-v1.md`, Buffer.from('Produce a tested local package.')),
    bindingId: randomUUID(), instanceId })
  const base: ProjectPipelineAssistantContext = { ...scope,
    work: { instanceId, runId: randomUUID(), roundId: randomUUID(), nodeInstanceId: randomUUID(), operationId: randomUUID(), inputDigest: digest([store.version(row)]), generation: 1 },
    idempotencyKey: randomUUID(), subjects: [store.version(row)], inputs: {}, context: id, parameters: { blockingPriorities: ['P0', 'P1'] },
    executor: { xpertId: randomUUID(), workspaceId: randomUUID(), publishedVersion: '1', executionId: randomUUID(), conversationId: randomUUID() } }
  const contexts: ProjectPipelineOperationContext[] = [base]
  const failedNodes = new Set<string>()
  const completed = new Map<string, ProjectPipelineEvidenceRef>()
  let runState = 'active', roundState = 'active', roundId = base.work.roundId
  let inputDigest = base.work.inputDigest, sequence = 1
  capabilities.register(ProjectPipelinesRuntimeCapability, {
    graph: async (_c, id) => Object.assign({} as ProjectPipelineGraph, { projectId, instance: { id, revision: sequence },
      runId: base.work.runId, runState, roundId, round: { sequence, state: roundState, generation: sequence, inputDigest },
      nodes: [...contexts.map(c => ({ id: c.work.nodeInstanceId, projection: { state: { freshness: 'current', lifecycle: failedNodes.has(c.work.nodeInstanceId) ? 'failed' : 'active' } } })),
        ...Array.from(completed, ([nodeKey, ref]) => ({ projection: { nodeKey, evidence: [ref], state: { freshness: 'current', lifecycle: 'completed' } } }))] }),
    list: async () => ({ items: [], next: null }), rounds: async () => ({ items: [], next: null }), refresh: async () => ({ status: 'queued' }), synchronize: async () => null
  })
  const evidence = new Map<string, ProjectPipelineJsonValue>()
  capabilities.register(ProjectPipelineEvidenceRuntimeCapability, { read: async (c, ref) => {
    await access(c)
    if (ref.resolverRef === refs.evidence) return store.read(c, ref)
    const value = evidence.get(ref.objectKey)
    if (!value || digest(value) !== ref.digest) throw Error('evidence_missing')
    return value
  } })
  const nextRound = jest.fn(async (): Promise<ProjectPipelineStartReceipt> => ({ instanceId, runId: base.work.runId, roundId: randomUUID(), revision: 2 }))
  capabilities.register(ProjectPipelineCommandsRuntimeCapability, { nextRound,
    configure: async () => { throw Error('unused') }, start: async () => { throw Error('unused') }, decide: async () => { throw Error('unused') },
    cancel: async () => { throw Error('unused') }, retry: async () => { throw Error('unused') } })
  const input = (value: ProjectPipelineJsonValue, schemaRef: string, producerOperationId: string): ProjectPipelineEvidenceRef => {
    const id = randomUUID(), hash = digest(value); evidence.set(id, value)
    return { resolverRef: 'fixture.evidence@1', objectKey: id, schemaRef, version: hash, digest: hash, producerOperationId }
  }
  const context = (inputs: ProjectPipelineOperationContext['inputs'] = {}): ProjectPipelineAssistantContext => {
    const c = { ...base, inputs, work: { ...base.work, operationId: randomUUID(), nodeInstanceId: randomUUID() },
      executor: { ...base.executor, xpertId: randomUUID(), executionId: randomUUID(), conversationId: randomUUID() }, idempotencyKey: randomUUID() }
    contexts.push(c); return c
  }
  return { db, actor, projectId, row, base, scope, files, memory, store, capabilities, input, context, nextRound, completed, failedNodes,
    stages: new FileDeliveryStages(store), implementation: new FileImplementation(store),
    revoke: () => { permitted = false }, setState: (state: string, round = roundState) => { runState = state; roundState = round },
    advance: async () => {
      inputDigest = digest([store.version(await store.get(scope, id))])
      sequence++
      roundId = randomUUID()
      roundState = runState = 'active'
      return { instanceId, runId: base.work.runId, roundId, revision: sequence }
    },
    supersede: () => { roundId = randomUUID() } }
}
