import { createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { isAbsolute } from 'node:path'
import { z } from 'zod/v3'
import { ArtifactsRuntimeCapability, type ProjectPipelineOperationContext as Context } from '@xpert-ai/plugin-sdk'
import { githubRepository } from '../git-github'
import { candidateSchema, FileDeliveryError, pathSchema } from '../file-delivery/contracts'
import { bytesHash } from '../file-delivery/files'
import { operationRoot, type FileDeliveryStore } from '../file-delivery/store'
import { inspectPackage, type Channel, type PluginPlan } from './candidate'

// Only an operator-supplied file can grant a destination. Never accept hosts, credentials or
// paths from the model, a package manifest or a Project file. An absent grant is normal.
const grantSchema = z.object({
  tenantId: z.string().uuid(), organizationId: z.string().uuid(), projectId: z.string().uuid(),
  packageName: z.string().min(1), channel: z.enum(['git', 'npm']),
  repository: z.string().optional(), tokenVariable: z.string().regex(/^LOOPFACTORY_RELEASE_[A-Z0-9_]+_TOKEN$/)
}).strict()
type Grant = z.infer<typeof grantSchema>
async function grants(c: Context, channels: Channel[]) {
  const file = process.env.LOOPFACTORY_RELEASE_CONFIG
  if (!channels.length || !file) return []
  try {
    if (!isAbsolute(file)) return []
    const meta = await stat(file)
    if (!meta.isFile() || meta.size > 1024 * 1024 || (meta.mode & 0o022)) return []
    const parsed = z.array(grantSchema).parse(JSON.parse(await readFile(file, 'utf8')))
    return parsed.filter(g => g.tenantId === c.actor.tenantId && g.organizationId === c.actor.organizationId &&
      g.projectId === c.projectId && channels.includes(g.channel))
  } catch { return [] }
}
function grantFor(all: Grant[], channel: Channel, name: string) {
  const rows = all.filter(g => g.packageName === name && g.channel === channel)
  if (rows.length !== 1) return
  const grant = rows[0]
  if (channel === 'npm') return { grant, target: 'https://registry.npmjs.org/' + name }
  if (!grant.repository) return
  try {
    const repo = githubRepository(grant.repository)
    if (!/^[a-z0-9-]+\/[a-z0-9_-][a-z0-9_.-]*$/i.test(repo.fullName)) return
    return { grant, target: 'https://github.com/' + repo.fullName }
  } catch { return }
}
export async function destinations(c: Context, requested: Channel[], name: string) {
  const all = await grants(c, requested)
  return { git: grantFor(all, 'git', name)?.target ?? null, npm: grantFor(all, 'npm', name)?.target ?? null }
}
export async function routeChannel(c: Context, channel: Channel, plan: PluginPlan) {
  if (!plan.options.publishTo.includes(channel)) return 'skip'
  if (plan.options.hostMode === 'local') return 'plugin_host_acceptance_required'
  if (channel === 'npm' && plan.private) return 'plugin_package_private'
  const match = grantFor(await grants(c, [channel]), channel, plan.request.packageName)
  if (!match || !plan[channel]) return `plugin_${channel}_destination_required`
  if (match.target !== plan[channel]) return `plugin_${channel}_destination_changed`
  if (!process.env[match.grant.tokenVariable]) return `plugin_${channel}_authorization_required`
  return 'run'
}

// A failed readback, even a 403, says nothing about a preceding write.
export class UnconfirmedPublication extends Error {
  constructor(readonly code: string) { super(code) }
}

async function send(channel: Channel, request: typeof fetch, url: string, init: RequestInit) {
  const write = init.method === 'POST' || init.method === 'PUT'
  const phase = write ? 'write' : 'readback'
  let res: Response
  try {
    res = await request(url, init)
  } catch (error) {
    const reason = error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'transport_error'
    throw new UnconfirmedPublication(`plugin_${channel}_${phase}_${reason}`)
  }
  if (res.ok) return res
  // Only an explicit rejection of the write permits a fresh, authorized attempt.
  if (write && [400, 401, 403, 404, 405, 409, 410, 412, 413, 415, 422, 429].includes(res.status))
    throw new FileDeliveryError(`plugin_${channel}_rejected_http_${res.status}`)
  throw new UnconfirmedPublication(`plugin_${channel}_${phase}_http_${res.status}`)
}

async function readReceipt<T>(channel: Channel, res: Response, schema: z.ZodType<T>) {
  try {
    return schema.parse(await res.json())
  } catch {
    throw new UnconfirmedPublication(`plugin_${channel}_receipt_mismatch`)
  }
}

const sha = z.object({ sha: z.string().regex(/^[a-f0-9]{40}$/) })
type Source = { path: string; content: Buffer }
export async function publishBranch(target: string, token: string, plan: PluginPlan, sources: Source[],
  authorize: () => Promise<void>, request: typeof fetch = fetch) {
  const repo = githubRepository(target)
  const url = 'https://api.github.com/repos/' + repo.fullName
  const post = async (path: string, body: object) => {
    return send('git', request, url + '/git/' + path, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
      headers: { authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'application/vnd.github+json' },
      body: JSON.stringify(body) })
  }
  // Publish a new source snapshot branch. Never change a default branch, force-update or merge.
  const tree = []
  for (const file of sources) {
    const blob = await readReceipt('git', await post('blobs', { content: file.content.toString('base64'), encoding: 'base64' }), sha)
    tree.push({ path: pathSchema.parse(file.path), mode: '100644', type: 'blob', sha: blob.sha })
  }
  if (!tree.length) throw new FileDeliveryError('plugin_source_required')
  const root = await readReceipt('git', await post('trees', { tree }), sha)
  const commit = await readReceipt('git', await post('commits', { tree: root.sha, parents: [],
    message: `${plan.request.packageName}@${plan.request.packageVersion} (${plan.candidateDigest})` }), sha)
  const ref = 'refs/heads/loopfactory/' + plan.candidateDigest
  await authorize()
  await readReceipt('git', await post('refs', { ref, sha: commit.sha }),
    z.object({ ref: z.literal(ref), object: z.object({ sha: z.literal(commit.sha) }) }))
  return commit.sha
}

// npm's registry protocol uploads the fixed tarball directly. No npm lifecycle or user .npmrc.
export async function publishNpm(token: string, plan: PluginPlan, bytes: Buffer, request: typeof fetch = fetch) {
  const pkg = await inspectPackage(bytes)
  if (pkg.private || plan.private || pkg.name !== plan.request.packageName || pkg.version !== plan.request.packageVersion ||
    bytesHash(bytes) !== plan.request.sha256) throw new FileDeliveryError('plugin_npm_candidate_mismatch')
  const name = pkg.name, version = pkg.version, file = name.split('/').pop() + '-' + version + '.tgz'
  const endpoint = 'https://registry.npmjs.org/' + name.replace('/', '%2f')
  const integrity = 'sha512-' + createHash('sha512').update(bytes).digest('base64')
  const dist = { integrity, shasum: createHash('sha1').update(bytes).digest('hex'),
    tarball: 'https://registry.npmjs.org/' + name + '/-/' + file }
  const headers = { authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Accept: 'application/json' }
  const body = { _id: name, name, 'dist-tags': { latest: version }, access: 'public',
    versions: { [version]: { ...pkg, _id: name + '@' + version, dist } },
    _attachments: { [file]: { content_type: 'application/octet-stream', data: bytes.toString('base64'), length: bytes.length } } }
  await send('npm', request, endpoint, { method: 'PUT', headers, redirect: 'error', body: JSON.stringify(body), signal: AbortSignal.timeout(60000) })
  const read = await send('npm', request, endpoint + '/' + encodeURIComponent(version),
    { method: 'GET', headers, redirect: 'error', signal: AbortSignal.timeout(30000) })
  await readReceipt('npm', read, z.object({ name: z.literal(name), version: z.literal(version),
    dist: z.object({ integrity: z.literal(integrity) }) }))
  return version
}

export async function publish(store: FileDeliveryStore, c: Context, channel: Channel, plan: PluginPlan, value: unknown,
  request: typeof fetch) {
  const candidate = candidateSchema.parse(value)
  if (candidate.operationId !== plan.implementation || candidate.candidateDigest !== plan.candidateDigest)
    throw new FileDeliveryError('plugin_candidate_superseded')
  const root = operationRoot(c.subjects[0].objectKey, candidate.operationId)
  await store.files.verifyCandidate(c, root, candidate)
  const authorize = async () => {
    await store.active(c, await store.operation(c, c.work.operationId))
    const allowed = await routeChannel(c, channel, plan)
    if (allowed !== 'run') throw new FileDeliveryError(allowed === 'skip' ? 'plugin_publication_unavailable' : allowed)
  }
  const profile = grantFor(await grants(c, [channel]), channel, plan.request.packageName)
  const token = profile && process.env[profile.grant.tokenVariable]
  if (!profile || !token || profile.target !== plan[channel]) throw new FileDeliveryError('plugin_release_grant_required')
  let revision: string
  if (channel === 'git') {
    const files = []
    for (const file of candidate.files.filter(f => f.kind === 'source' || f.kind === 'test')) {
      const path = pathSchema.parse(file.path.slice((root + '/candidate/files/').length))
      files.push({ path, content: await store.files.verified(c, file) })
    }
    await authorize()
    revision = await publishBranch(profile.target, token, plan, files, authorize, request)
  } else {
    const archive = await store.capabilities.require(ArtifactsRuntimeCapability).readArtifactVersion({
      artifactId: plan.request.artifactId, artifactVersionId: plan.request.artifactVersionId, purpose: 'copy'
    }).catch(() => { throw new FileDeliveryError('plugin_npm_artifact_unavailable') })
    await authorize()
    revision = await publishNpm(token, plan, archive.buffer, request)
  }
  return { target: profile.target, channel, revision, candidateDigest: plan.candidateDigest }
}
