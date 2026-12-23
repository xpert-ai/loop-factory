import { randomUUID, createHash } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { create } from 'tar'
import { ArtifactsRuntimeCapability, ArtifactContentRuntimeCapability, ProjectPipelinesRuntimeCapability, projectPipelineContributionSchema } from '@xpert-ai/plugin-sdk'
import { FileDeliveryContribution } from '../file-delivery/pipeline'
import { CodingPipelineContribution } from '../pipeline'
import { freezePackage, inspectPackage, type PluginPlan } from './candidate'
import { publishBranch, publishNpm, routeChannel } from './publication'
import { candidateSchema, refs } from '../file-delivery/contracts'
import { operationRoot } from '../file-delivery/store'
import { digest } from '../constants'
import { PublishGit, PublishNpm } from './adapters'
import * as publication from './publication'
import { projectPipelineOperationReceiptSchema } from '@xpert-ai/contracts'
import { PLUGIN_TEMPLATE, pluginRefs } from './pipeline'
import { fileFixture, postgresFixture } from '../file-delivery/delivery.fixture'

const directory = () => mkdtemp(join(tmpdir(), 'lf-plugin-'))
async function pack(isPrivate: boolean) {
  const cwd = await directory()
  try {
    await writeFile(join(cwd, 'package.json'), JSON.stringify({ name: 'fixture', version: '1.2.3',
      private: isPrivate, peerDependencies: { 'test-peer': '^1.0.0' }, xpert: { plugin: { level: 'system' } } }))
    const stream = create({ cwd, gzip: true, prefix: 'package' }, ['package.json'])
    const chunks: Buffer[] = []
    for await (const b of stream) chunks.push(b)
    return Buffer.concat(chunks)
  } finally { await rm(cwd, { recursive: true }) }
}
async function fixture(isPrivate: boolean) {
  const bytes = await pack(isPrivate)
  const plan: PluginPlan = {
    candidateDigest: 'a'.repeat(64), operationId: randomUUID(), implementation: randomUUID(), private: isPrivate,
    request: { artifactId: randomUUID(), artifactVersionId: randomUUID(), sha256: createHash('sha256').update(bytes).digest('hex'),
      packageName: 'fixture', packageVersion: '1.2.3', fileName: 'fixture-1.2.3.tgz',
      target: 'current-instance', allowReplace: false, allowRestart: false },
    options: { hostMode: 'install', allowRestart: false, publishTo: [] }, git: null, npm: null
  }
  return { bytes, plan }
}

it('keeps the local package flow, retires legacy starts and reuses the six appointments', () => {
  const contributions = projectPipelineContributionSchema.parse(new FileDeliveryContribution())
  const [local, plugin] = contributions.configurations
  expect(plugin.binding.templateRef).toBe(PLUGIN_TEMPLATE)
  expect(plugin.binding.parameters).toMatchObject({ publishTo: [], allowRestart: false, hostMode: 'install' })
  expect(plugin.binding.executorBindings).toMatchObject(local.binding.executorBindings!)
  for (const ref of [pluginRefs.push, pluginRefs.publish]) {
    expect(contributions.descriptors.find(item => item.ref === ref)).toMatchObject({
      effects: 'external_write', idempotency: 'keyed_receipt', retry: 'after_confirmed_failure'
    })
  }
  expect(new CodingPipelineContribution().configurations.map(c => c.binding.templateRef)).toEqual(['coding_project.delivery@1.0.0'])
  if (plugin.template.executionAuthority !== 'platform') throw Error('platform required')
  expect(plugin.template.edges).toEqual(expect.arrayContaining([
    { from: 'approval', outcome: 'approve', to: 'installation' }, { from: 'installation', to: 'host-test' },
    { from: 'host-test', outcome: 'rework', to: 'rework' }, { from: 'npm-route', outcome: 'skip', to: 'deliver' }
  ]))
})
it('reads the uploaded archive without running it', async () => {
  expect(await inspectPackage(await pack(true))).toMatchObject({ name: 'fixture', private: true })
  await expect(inspectPackage(Buffer.from('not an archive'))).rejects.toThrow('plugin_gzip_required')
})
it('skips unrequested channels and blocks private, unconfigured or local-only publication', async () => {
  const f = await fileFixture()
  try {
    const { plan } = await fixture(true)
    const c = f.context()
    expect(await routeChannel(c, 'git', plan)).toBe('skip')
    expect(await routeChannel(c, 'npm', plan)).toBe('skip')
    plan.options.publishTo = ['git', 'npm']
    expect(await routeChannel(c, 'npm', plan)).toBe('plugin_package_private')
    expect(await routeChannel(c, 'git', plan)).toBe('plugin_git_destination_required')
    plan.options.hostMode = 'local'
    expect(await routeChannel(c, 'git', plan)).toBe('plugin_host_acceptance_required')
  } finally { await f.db.destroy() }
})
it('checks the immutable tarball and read-back integrity at the registry', async () => {
  const { plan, bytes } = await fixture(false)
  const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64')
  const request = jest.fn(async (_url: string | URL | Request, init?: RequestInit) =>
    Response.json(init?.method === 'PUT' ? { ok: true } : { name: 'fixture', version: '1.2.3', dist: { integrity } }))
  await expect(publishNpm('fixture', plan, bytes, request)).resolves.toBe('1.2.3')
  const uploaded = JSON.parse(String(request.mock.calls[0][1]?.body))
  expect(uploaded.versions['1.2.3'].peerDependencies).toEqual({ 'test-peer': '^1.0.0' })
  expect(uploaded._attachments['fixture-1.2.3.tgz'].data).toBe(bytes.toString('base64'))
  await expect(publishNpm('fixture', plan, await pack(true), request)).rejects.toThrow('plugin_npm_candidate_mismatch')
  expect(request).toHaveBeenCalledTimes(2)
})
it('creates only a new snapshot branch and reauthorizes before publishing the ref', async () => {
  const { plan } = await fixture(false)
  const sha = 'b'.repeat(40), ref = 'refs/heads/loopfactory/' + plan.candidateDigest
  const post = jest.fn(async (url: string | URL | Request) =>
    Response.json(String(url).endsWith('/refs') ? { ref, object: { sha } } : { sha }))
  const authorize = jest.fn(async () => {})
  const sources = [{ path: 'index.js', content: Buffer.from('hello') }]
  await expect(publishBranch('https://github.com/owner/repo', 'fixture', plan, sources, authorize, post)).resolves.toBe(sha)
  expect(authorize).toHaveBeenCalledTimes(1)
  expect(post.mock.calls.map(([url]) => String(url).split('/').pop())).toEqual(['blobs', 'trees', 'commits', 'refs'])
})

it('checks project-scoped grants and refuses a different destination after approval', async () => {
  const f = await fileFixture(), dir = await directory()
  const config = join(dir, 'grants.json')
  const env = jest.replaceProperty(process, 'env', { ...process.env, LOOPFACTORY_RELEASE_CONFIG: config })
  const tokenVariable = 'LOOPFACTORY_RELEASE_TEST_FIXTURE_TOKEN'
  delete process.env[tokenVariable]
  try {
    const c = f.context(), { plan } = await fixture(false)
    plan.options.publishTo = ['git', 'npm']
    const grant = { tenantId: f.actor.tenantId, organizationId: f.actor.organizationId, projectId: f.projectId,
      packageName: 'fixture', repository: 'https://github.com/owner/repo', tokenVariable, channel: 'git' }
    await writeFile(config, JSON.stringify([grant, { ...grant, channel: 'npm', projectId: randomUUID() }]), { mode: 0o600 })
    Object.assign(plan, await publication.destinations(c, plan.options.publishTo, 'fixture'))
    expect(plan.npm).toBeNull()
    expect(await routeChannel(c, 'git', plan)).toBe('plugin_git_authorization_required')
    process.env[tokenVariable] = 'fixture'
    expect(await routeChannel(c, 'git', plan)).toBe('run')
    expect(await routeChannel(c, 'npm', plan)).toBe('plugin_npm_destination_required')
    await writeFile(config, JSON.stringify([{ ...grant, repository: 'https://github.com/owner/other' }, { ...grant, channel: 'npm' }]))
    expect(await routeChannel(c, 'git', plan)).toBe('plugin_git_destination_changed')
    expect(await routeChannel(c, 'npm', plan)).toBe('plugin_npm_destination_required')
    Object.assign(plan, await publication.destinations(c, plan.options.publishTo, 'fixture'))
    expect(await routeChannel(c, 'npm', plan)).toBe('run')
  } finally { env.restore(); await f.db.destroy(); await rm(dir, { recursive: true }) }
})

const database = process.env.XPERT_PIPELINE_TEST_DATABASE_URL
describe.each(database ? ['sqljs', 'postgres'] : ['sqljs'])('publication operation receipts (%s)', engine => {
  let f: Awaited<ReturnType<typeof fileFixture>>
  let pg: Awaited<ReturnType<typeof postgresFixture>> | undefined
  let dir: string
  const tokenVariable = 'LOOPFACTORY_RELEASE_TEST_FIXTURE_TOKEN'
  beforeAll(async () => { if (engine === 'postgres' && database) pg = await postgresFixture(database) })
  afterAll(async () => { await pg?.close() })
  beforeEach(async () => {
    f = await fileFixture(pg?.db)
    dir = await directory()
    jest.replaceProperty(process, 'env', { ...process.env, LOOPFACTORY_RELEASE_CONFIG: join(dir, 'grants.json'),
      [tokenVariable]: 'fixture-secret' })
  })
  afterEach(async () => {
    jest.restoreAllMocks()
    if (!pg) await f.db.destroy()
    await rm(dir, { recursive: true, force: true })
  })

  async function setup(channel: 'git' | 'npm', withSource = true) {
    await writeFile(join(dir, 'grants.json'), JSON.stringify([{ tenantId: f.actor.tenantId,
      organizationId: f.actor.organizationId, projectId: f.projectId, packageName: 'fixture',
      repository: 'https://github.com/owner/repo', tokenVariable, channel }]), { mode: 0o600 })
    const { bytes, plan } = await fixture(false)
    const producer = f.context(), operationId = producer.work.operationId
    const root = operationRoot(f.row.id, operationId) + '/candidate'
    const pkg = await f.files.put(f.scope, root + '/files/fixture-1.2.3.tgz', bytes)
    const files = [{ ...pkg, kind: 'package' }]
    if (withSource) files.push({ ...await f.files.put(f.scope, root + '/files/index.js', Buffer.from('export {}')), kind: 'source' })
    const candidate = candidateSchema.parse({ schemaVersion: 1, operationId, invocationId: randomUUID(), decision: 'completed',
      summary: 'test', report: await f.files.put(f.scope, root + '/report.md', Buffer.from('report')),
      files, bundle: null, candidateDigest: digest({ files, bundle: null }) })
    await f.store.begin(producer, 'implementation')
    const { candidate: ref } = await f.store.seal(producer, { candidate: { schemaRef: refs.candidateSchema, value: candidate } })
    const verification = f.input({}, refs.verificationSchema, randomUUID()), review = f.input({}, refs.findings, randomUUID())
    const freeze = f.context({ candidate: { kind: 'evidence', value: ref }, verification: { kind: 'evidence', value: verification },
      review: { kind: 'evidence', value: review } })
    Object.assign(freeze.parameters, plan.options, { hostMode: 'replace', publishTo: [channel] })
    await f.store.begin(freeze, 'plugin-freeze')
    const version = { id: randomUUID(), sha256: pkg.sha256 }, artifact = { id: randomUUID(), projectId: f.projectId }
    const read = jest.fn(async () => ({ version, buffer: bytes }))
    f.capabilities.register(ArtifactsRuntimeCapability.id, { findArtifactBySource: async () => artifact,
      ensureArtifactVersion: async () => ({ version }), readArtifactVersion: read })
    f.capabilities.register(ArtifactContentRuntimeCapability.id, { write: async () => 'artifact.bin' })
    read.mockResolvedValueOnce({ version, buffer: Buffer.from('wrong') })
    await expect(freezePackage(f.store, freeze, candidate)).rejects.toThrow('plugin_artifact_digest_mismatch')
    const frozen = await freezePackage(f.store, freeze, candidate)
    expect(frozen.request).toMatchObject({ allowReplace: true, packageVersion: '1.2.3', sha256: pkg.sha256,
      artifactId: artifact.id, artifactVersionId: version.id })
    const sealed = await f.store.seal(freeze, { plan: { schemaRef: pluginRefs.plan, value: {
      ...frozen, ...await publication.destinations(freeze, [channel], 'fixture') } } })
    const gate = randomUUID()
    const approval = { ...f.input({ kind: 'human', policyRef: pluginRefs.approval, actorId: f.actor.userId,
      outcome: 'approve', nodeInstanceId: gate, roundId: freeze.work.roundId, inputDigest: freeze.work.inputDigest,
      generation: freeze.work.generation, evidence: [sealed.plan] }, 'platform.human-decision@1', randomUUID()), resolverRef: 'platform.pipeline-decision@1' }
    const c = f.context({ plan: { kind: 'evidence', value: sealed.plan }, approval: { kind: 'evidence', value: approval } })
    for (const [name, value] of Object.entries({ implementation: ref, verify: verification, 'review-verify': review,
      freeze: sealed.plan, 'host-test': approval, [channel + '-approval']: approval })) f.completed.set(name, value)
    const api = f.capabilities.require(ProjectPipelinesRuntimeCapability)
    const graph = await api.graph(c, c.work.instanceId)
    graph.nodes.find(n => n.id === c.work.nodeInstanceId)!.projection.nodeKey = channel
    const gateNode = graph.nodes.find(n => n.projection.nodeKey === channel + '-approval')!
    gateNode.id = gate
    jest.spyOn(api, 'graph').mockResolvedValue(graph)
    const operation = channel === 'git' ? new PublishGit(f.store) : new PublishNpm(f.store)
    const http = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('unexpected request'))
    return { c, gateNode, operation, http, read, bytes }
  }

  it('pins the exact artifact and accepts only one submission from the right gate', async () => {
    const { c, operation, gateNode, http } = await setup('git')
    const id = gateNode.id
    gateNode.id = randomUUID()
    await expect(operation.execute(c)).rejects.toThrow('plugin_approval_mismatch')
    expect(http).not.toHaveBeenCalled()
    gateNode.id = id
    http.mockRejectedValueOnce(new Error('lost response with fixture-secret'))
    const attempts = await Promise.all([operation.execute(c), operation.execute(c)])
    expect(attempts.map(r => r.status)).toEqual(['unknown', 'unknown'])
    const expected = { status: 'unknown', code: 'plugin_git_write_transport_error', receiptKey: c.work.operationId }
    expect(await operation.inspect(c)).toEqual(expected)
    expect(await operation.execute(c)).toEqual(expected)
    expect(http).toHaveBeenCalledTimes(1)
  })

  it('records an empty source set as a local failure without sending a request', async () => {
    const { c, operation, http } = await setup('git', false)
    const expected = { status: 'failed', code: 'plugin_source_required', receiptKey: c.work.operationId }
    expect(await operation.execute(c)).toEqual(expected)
    expect(await operation.inspect(c)).toEqual(expected)
    expect(http).not.toHaveBeenCalled()
  })

  it('retains the grant error even if the grant becomes available later', async () => {
    const { c, operation, http } = await setup('npm')
    delete process.env[tokenVariable]
    const result = await operation.execute(c)
    expect(result).toMatchObject({ status: 'failed', code: 'plugin_npm_authorization_required' })
    process.env[tokenVariable] = 'fixture'
    expect(await operation.execute(c)).toEqual(result)
    expect(http).not.toHaveBeenCalled()
  })

  it('distinguishes a local artifact read failure from an indeterminate npm upload', async () => {
    const { c, operation, http, read } = await setup('npm')
    read.mockRejectedValueOnce(new Error('artifact unavailable: fixture-secret'))
    const result = await operation.execute(c)
    expect(result).toMatchObject({ status: 'failed', code: 'plugin_npm_artifact_unavailable' })
    expect(await operation.inspect(c)).toEqual(result)
    expect(await operation.execute(c)).toEqual(result)
    expect(http).not.toHaveBeenCalled()
  })

  it('maps an unexpected preparation error to a bounded failure before transport', async () => {
    const { c, operation, http } = await setup('git')
    jest.spyOn(f.files, 'verifyCandidate').mockRejectedValueOnce(new Error('storage: fixture-secret'))
    const result = await operation.execute(c)
    expect(result).toMatchObject({ status: 'failed', code: 'plugin_publication_preparation_failed' })
    expect(await operation.inspect(c)).toEqual(result)
    expect(http).not.toHaveBeenCalled()
  })

  it.each(['git', 'npm'] as const)('records an explicit %s refusal and never replays that operation', async channel => {
    const { c, operation, http } = await setup(channel)
    http.mockResolvedValueOnce(Response.json({ message: 'fixture-secret' }, { status: 403 }))
    const expected = { status: 'failed', code: `plugin_${channel}_rejected_http_403`, receiptKey: c.work.operationId }
    const result = await operation.execute(c)
    expect(projectPipelineOperationReceiptSchema.parse(result)).toEqual(expected)
    expect(await operation.inspect(c)).toEqual(expected)
    expect(await operation.execute(c)).toEqual(expected)
    expect(http).toHaveBeenCalledTimes(1)
    const row = await f.store.operation(c, c.work.operationId)
    expect(JSON.stringify(row.runtimeBinding)).not.toContain('fixture-secret')
  })

  it('allows a fresh host attempt after refusal and preserves the original receipt', async () => {
    const { c, operation, http, bytes } = await setup('npm')
    http.mockResolvedValueOnce(new Response('', { status: 403 }))
    const refused = await operation.execute(c)
    expect(refused.status).toBe('failed')
    const retry = { ...c, idempotencyKey: randomUUID(), work: { ...c.work, operationId: randomUUID() } }
    const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64')
    http.mockResolvedValueOnce(Response.json({ ok: true })).mockResolvedValueOnce(
      Response.json({ name: 'fixture', version: '1.2.3', dist: { integrity } }))
    expect((await operation.execute(retry)).status).toBe('succeeded')
    expect(await operation.inspect(c)).toEqual(refused)
    expect(http.mock.calls.map(([, init]) => init?.method)).toEqual(['PUT', 'PUT', 'GET'])
  })

  it.each([408, 500, 503])('preserves uncertainty after HTTP %i on write', async status => {
    const { c, operation, http } = await setup('npm')
    http.mockResolvedValueOnce(new Response('', { status }))
    const result = await operation.execute(c)
    expect(result).toMatchObject({ status: 'unknown', code: `plugin_npm_write_http_${status}` })
    expect(await operation.inspect(c)).toEqual(result)
    expect(await operation.execute(c)).toEqual(result)
    expect(http).toHaveBeenCalledTimes(1)
  })

  it('keeps a timeout while creating the branch unknown', async () => {
    const { c, operation, http } = await setup('git')
    for (let i = 0; i < 3; ++i) http.mockResolvedValueOnce(Response.json({ sha: 'a'.repeat(40) }))
    http.mockRejectedValueOnce(Object.assign(new Error('timed out'), { name: 'TimeoutError' }))
    const result = await operation.execute(c)
    expect(result).toMatchObject({ status: 'unknown', code: 'plugin_git_write_timeout' })
    expect(await operation.execute(c)).toEqual(result)
    expect(http).toHaveBeenCalledTimes(4)
  })

  it('does not retry a branch write when the returned ref cannot be verified', async () => {
    const { c, operation, http } = await setup('git')
    for (let i = 0; i < 3; ++i) http.mockResolvedValueOnce(Response.json({ sha: 'a'.repeat(40) }))
    http.mockResolvedValueOnce(Response.json({ ref: 'wrong', object: { sha: 'b'.repeat(40) } }))
    const result = await operation.execute(c)
    expect(result).toMatchObject({ status: 'unknown', code: 'plugin_git_receipt_mismatch' })
    expect(await operation.inspect(c)).toEqual(result)
    expect(await operation.execute(c)).toEqual(result)
    expect(http).toHaveBeenCalledTimes(4)
  })

  it.each([
    [403, 'plugin_npm_readback_http_403'],
    [200, 'plugin_npm_receipt_mismatch']
  ] as const)('never retries a successful upload after an unverifiable readback (%i)', async (status, code) => {
    const { c, operation, http } = await setup('npm')
    http.mockResolvedValueOnce(Response.json({ ok: true })).mockResolvedValueOnce(Response.json({}, { status }))
    const result = await operation.execute(c)
    expect(result).toMatchObject({ status: 'unknown', code })
    expect(await operation.inspect(c)).toEqual(result)
    expect(await operation.execute(c)).toEqual(result)
    expect(http.mock.calls.map(([, init]) => init?.method)).toEqual(['PUT', 'GET'])
  })

  it('returns the sealed success on subsequent inspection without another upload', async () => {
    const { c, operation, http, bytes } = await setup('npm')
    const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64')
    http.mockResolvedValueOnce(Response.json({ ok: true })).mockResolvedValueOnce(
      Response.json({ name: 'fixture', version: '1.2.3', dist: { integrity } }))
    const result = await operation.execute(c)
    expect(result.status).toBe('succeeded')
    expect(await operation.inspect(c)).toEqual(result)
    expect(await operation.execute(c)).toEqual(result)
    expect(http).toHaveBeenCalledTimes(2)
  })
})
