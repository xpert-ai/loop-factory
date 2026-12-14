import { randomUUID } from 'node:crypto'
import {
  PluginTestAccessCapability,
  ProjectAccessRuntimeCapability,
  ProjectPipelineEvidenceRuntimeCapability,
  RequestContext
} from '@xpert-ai/plugin-sdk'
import { CodingCurrentDevelopmentOperation } from './adapters'
import { CodingDeliveryService } from './delivery.service'
import { evidenceRef } from './evidence'
import { deliveryFixture } from './delivery.fixture'
import { CodingDeploymentService } from './deployment'
import { CodingDeliveryWork } from './entities'

describe('formal acceptance at the Coding Project output boundary', () => {
  let f: Awaited<ReturnType<typeof deliveryFixture>>
  beforeEach(async () => {
    f = await deliveryFixture('current-instance')
    await f.operations.prepare(f.context, 'development')
  })
  afterEach(async () => {
    jest.restoreAllMocks()
    await f.db.destroy()
  })

  const submit = () =>
    f.evidence.submit(f.context, f.context.executor.conversationId, f.context.work.operationId, f.accepted().taskId)
  const unsealed = async () =>
    expect((await f.store.operation(f.context, f.context.work.operationId)).evidence).toBeNull()

  it('does not seal if acceptance is revoked while validating the files', async () => {
    f.readAcceptance.mockResolvedValueOnce(f.accepted()).mockResolvedValue(null)
    await expect(submit()).rejects.toMatchObject({ response: { code: 'CODING_FORMAL_ACCEPTANCE_NOT_SUBMITTED' } })
    await unsealed()
  })

  it('requires a verifiable independent review report before reading files', async () => {
    f.accepted().review!.reportDigest = ''
    await expect(submit()).rejects.toMatchObject({ response: { code: 'CODING_EXECUTION_REVIEW_REQUIRED' } })
    expect(f.artifactApi.readArtifactVersion).not.toHaveBeenCalled()
    await unsealed()
  })

  it('rejects a replacement acceptance between the submit tool lookup and material checks', async () => {
    const a = f.accepted()
    f.readAcceptance.mockResolvedValueOnce({ ...a, decisionId: randomUUID() })
    await expect(
      f.evidence.submitTask(f.context, a.conversationId, a.taskId, f.context.work.operationId)
    ).rejects.toMatchObject({ response: { code: 'CODING_SOURCE_ACCEPTANCE_CHANGED' } })
    await unsealed()
  })

  it.each(['artifact', 'version', 'owner'] as const)(
    'rejects a substituted %s on an artifact response',
    async (key) => {
      const file = f.artifacts.get(f.packageFile.artifactId)!
      if (key === 'artifact') file.artifact.id = randomUUID()
      if (key === 'owner') file.version.artifactId = randomUUID()
      if (key === 'version') {
        const read = jest.mocked(f.artifactApi.readArtifactVersion).getMockImplementation()!
        jest.spyOn(f.artifactApi, 'readArtifactVersion').mockImplementation(async (input) => {
          const stored = await read(input)
          return input.artifactId === file.artifact.id
            ? { ...stored, version: { ...file.version, id: randomUUID() } }
            : stored
        })
      }
      await expect(submit()).rejects.toMatchObject({ response: { code: 'CODING_ARTIFACT_SCOPE_MISMATCH' } })
      await unsealed()
    }
  )

  it.each(['revocation', 'decision', 'revision', 'review', 'report', 'version'] as const)(
    'a changed %s blocks stage completion but preserves immutable receipt replay',
    async (change) => {
      const ref = await submit()
      const a = f.accepted()
      if (change === 'revocation') f.readAcceptance.mockResolvedValue(null)
      if (change === 'decision') a.decisionId = randomUUID()
      if (change === 'revision') a.taskRevision++
      if (change === 'review') a.review!.executionId = randomUUID()
      if (change === 'report') a.review!.reportDigest = 'f'.repeat(64)
      if (change === 'version') a.artifacts[1].versionId = randomUUID()
      const stage = new CodingCurrentDevelopmentOperation(f.operations, f.evidence)
      await expect(stage.collect(f.context)).rejects.toMatchObject({
        response: {
          code: change === 'revocation' ? 'CODING_FORMAL_ACCEPTANCE_NOT_SUBMITTED' : 'CODING_SOURCE_ACCEPTANCE_CHANGED'
        }
      })
      f.readAcceptance.mockRejectedValue(new Error('historical reads must not run acceptance'))
      expect(await submit()).toEqual(ref)
      expect(await f.evidence.read(f.context, ref)).toMatchObject({ taskId: a.taskId })
    }
  )

  it('accepts the same formal decision when artifact order differs', async () => {
    const result = await submit()
    f.accepted().artifacts.reverse()
    await expect(f.operations.collect(f.context, 'development')).resolves.toEqual({ result })
  })

  it.each(['executionId', 'xpertId', 'workspaceId', 'publishedVersion', 'userId'] as const)(
    'a different %s cannot adopt a prepared operation or collect its formal decision',
    async (field) => {
      await submit()
      const c = { ...f.context, executor: { ...f.context.executor, [field]: randomUUID() } }
      await expect(f.operations.collect(c, 'development')).rejects.toThrow()
      await expect(f.operations.prepare(c, 'development')).rejects.toThrow()
    }
  )

  it.each(['instanceId', 'runId', 'nodeInstanceId', 'roundId', 'generation'] as const)(
    'does not collect an earlier operation after changing %s',
    async (field) => {
      await submit()
      const work = { ...f.context.work, [field]: field === 'generation' ? 2 : randomUUID() }
      await expect(f.operations.collect({ ...f.context, work }, 'development')).rejects.toThrow()
    }
  )

  it('binds input to the delivery, run, subject version and port', async () => {
    const value = await submit()
    const input = { kind: 'evidence' as const, value }
    const c = { ...f.context, inputs: { candidate: input, deployment: input } }
    for (const field of ['instanceId', 'runId']) {
      const work = { ...c.work, [field]: randomUUID() }
      await expect(f.evidence.input({ ...c, work }, 'candidate')).rejects.toThrow()
    }
    for (const change of [{ objectKey: randomUUID() }, { version: '2' }, { digest: 'f'.repeat(64) }]) {
      const subjects = [{ ...c.subjects[0], ...change }]
      await expect(f.evidence.input({ ...c, subjects }, 'candidate')).rejects.toThrow()
    }
    await expect(f.evidence.input(c, 'deployment')).rejects.toThrow()
  })

  it('does not mint a new result from another operation grafted onto the sealed row', async () => {
    const value = await f.evidence.read(f.context, await submit())
    const work = { ...value.work, operationId: randomUUID() }
    await f.db.getRepository(CodingDeliveryWork).update(f.context.work.operationId, { evidence: { ...value, work } })
    await expect(f.operations.collect(f.context, 'development')).rejects.toThrow()
  })

  it('keeps the reference of a pre-digest seal through collection and authorized recovery', async () => {
    const value = await f.evidence.read(f.context, await submit())
    delete value.acceptanceDigest
    await f.db.getRepository(CodingDeliveryWork).update(f.context.work.operationId, { evidence: value })
    const result = evidenceRef(value)
    expect(await f.operations.collect(f.context, 'development')).toEqual({ result })
    expect(await f.operations.reconcile(f.context, 'development')).toEqual({ result })
    f.accepted().artifacts.pop()
    await expect(f.operations.collect(f.context, 'development')).rejects.toMatchObject({
      response: { code: 'CODING_SOURCE_ACCEPTANCE_CHANGED' }
    })
  })

  it('rechecks accepted candidate files before restoring them for the next stage', async () => {
    const c = await f.next('deployment', await submit())
    const before = f.projectFiles.size
    f.readAcceptance.mockResolvedValue(null)
    await expect(
      new CodingDeliveryService(f.store, f.evidence).materialize(c, c.work.operationId)
    ).rejects.toMatchObject({ response: { code: 'CODING_FORMAL_ACCEPTANCE_NOT_SUBMITTED' } })
    expect(f.projectFiles.size).toBe(before)
  })

  it('prevents collecting an earlier release under a new target', async () => {
    const value = await f.evidence.read(f.context, await submit())
    if (!('target' in value.releaseScope)) throw new Error('Expected a release')
    value.releaseScope.target.baseUrl = 'https://changed.invalid'
    await f.db.getRepository(CodingDeliveryWork).update(f.context.work.operationId, { evidence: value })
    await expect(f.operations.collect(f.context, 'development')).rejects.toMatchObject({
      response: { code: 'CODING_EVIDENCE_IDENTITY_MISMATCH' }
    })
  })

  it('denies human release to an editor even when a broader manage capability returns access', async () => {
    const ref = await submit()
    const c = { ...f.context, inputs: { candidate: { kind: 'evidence' as const, value: ref } } }
    jest.spyOn(RequestContext, 'currentUserId').mockReturnValue(f.actor.userId)
    jest.spyOn(RequestContext, 'currentApiPrincipal').mockReturnValue(null)
    jest
      .spyOn(f.capabilities.require(ProjectAccessRuntimeCapability), 'assertManage')
      .mockResolvedValue({ ...f.access, role: 'editor' })
    const input = { candidateSelectionKey: 'coding_project.project_managers', outcome: 'approve', evidence: [] }
    expect(await f.policy.authorizeDecision(c, input)).toBe(false)
  })

  it('refuses an installation for the same package under a different approval', async () => {
    const c = await f.next('deployment', await submit(), undefined, true)
    const proof = f.installationReceipt()!
    const prepare = jest.fn()
    f.capabilities.register(PluginTestAccessCapability, { prepare })
    f.capabilities.register(ProjectPipelineEvidenceRuntimeCapability, {
      read: async () => ({ ...proof, approval: { ...proof.approval, objectKey: randomUUID() } })
    })
    const service = new CodingDeploymentService(f.store, f.evidence)
    await expect(
      service.execute(c, c.executor.conversationId, c.work.operationId, 'prepare_tests')
    ).rejects.toMatchObject({ response: { code: 'CODING_DEPLOYMENT_IDENTITY_MISMATCH' } })
    expect(prepare).not.toHaveBeenCalled()
  })
})
