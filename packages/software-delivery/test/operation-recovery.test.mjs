import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { adapters } from '../dist/adapters.js'
import { branch, digest } from '../dist/domain.js'
import { Forge } from '../dist/forge.js'
import { Runtime } from '../dist/runtime.js'
import { Store } from '../dist/store.js'

const head = 'a'.repeat(40)
const base = 'b'.repeat(40)
const commit = 'c'.repeat(40)
const identity = { number: 8, head, base }
const checks = { kind: 'checks', number: 8, head, commit: head, summary: 'green' }
const passed = { kind: 'review', ...identity, verdict: 'pass', summary: 'reviewed' }
const approval = {
  user: { login: 'reviewer' },
  state: 'APPROVED',
  commit_id: head,
  stale: false,
  dismissed: false,
}
const green = { id: 1, context: 'test', status: 'success', creator: { login: 'ci' } }

function fixture(t) {
  const target = {
    repository: 'demo/app',
    api: 'https://forge.invalid/api/v1',
    base: 'main',
    ciContext: 'test',
    ciUser: 'ci',
    releaseContext: 'ship',
    releaseUser: 'publisher',
    versionUrl: 'https://app.invalid/version',
  }
  const r = { id: randomUUID(), reviewer: randomUUID(), developer: randomUUID(), target }
  const c = {
    projectId: randomUUID(),
    actor: { tenantId: randomUUID(), organizationId: randomUUID() },
    subjects: [{ objectKey: r.id }],
    work: { roundId: randomUUID() },
  }
  const repo = { full_name: target.repository }
  const open = {
    number: 8,
    head: { sha: head, ref: branch(r.id), repo },
    base: { sha: base, ref: 'main', repo },
    user: { login: 'developer' },
    state: 'open',
    merged: false,
  }
  const merged = { ...open, merged: true, state: 'closed', merge_commit_sha: commit }
  const writes = []
  const remote = {
    pr: () => open,
    reviews: () => [approval],
    statuses: () => [green],
    post: () => ({}),
  }
  const forge = new Forge(target, 'test-only', async (url, init) => {
    const u = new URL(url)
    const path = u.pathname.split('/demo/app/').at(-1)
    if (init.method === 'POST') {
      writes.push(path)
      return Response.json(remote.post(path, JSON.parse(init.body)) ?? {})
    }
    if (path === '/api/v1/user') return Response.json(approval.user)
    if (path === 'pulls/8') return Response.json(remote.pr())
    if (path === 'pulls/8/reviews') return Response.json(remote.reviews())
    if (path === 'branch_protections/main')
      return Response.json({
        enable_push: false,
        enable_force_push: false,
        block_admin_merge_override: true,
        required_approvals: 1,
        enable_status_check: true,
        status_check_contexts: ['test'],
      })
    if (path === 'commits/' + head + '/statuses')
      return Response.json(remote.statuses(Number(u.searchParams.get('page'))))
    if (path === 'commits/' + commit + '/statuses')
      return Response.json([{ ...green, context: 'ship', creator: { login: 'publisher' } }])
    if (url === target.versionUrl) return Response.json({ commit, version: '1.2.3' })
    assert.fail('unexpected request ' + path)
  })
  t.mock.method(Forge, 'open', async () => forge)

  const rows = []
  function add(step, result) {
    const row = {
      id: randomUUID(),
      caseId: r.id,
      roundId: c.work.roundId,
      step,
      executor: step.startsWith('review') ? r.reviewer : step.startsWith('develop') ? r.developer : null,
      result,
      hash: result ? digest(result) : null,
    }
    rows.push(row)
    return row
  }
  const candidate = add('develop', {
    kind: 'candidate',
    ...identity,
    summary: 'change',
    testSummary: 'passed',
  })
  const opinion = add('review', passed)
  const store = new Store({
    getRepository: () => ({
      findBy: async ({ step }) => rows.filter((row) => !step || row.step === step),
      findOneBy: async ({ id }) => rows.find((row) => row.id === id),
    }),
  })
  Object.assign(store, {
    get: async () => r,
    target: async () => target,
    current: async () => r,
    begin: async (context) => rows.find((row) => row.id === context.work.operationId),
    seal: async (_, row, result) =>
      store.reference(Object.assign(row, { result, hash: digest(result) })),
  })
  const run = (step, mode = 'inspect') => {
    const Service = adapters.find((a) => a.name === 'Delivery_' + step)
    const attempt = rows.find((row) => row.step === step) ?? add(step, null)
    const work = { ...c.work, operationId: attempt.id }
    return new Service(new Runtime(store))[mode]({ ...c, work })
  }
  return { run, add, remote, open, merged, writes, forge, candidate, opinion, rows }
}

test('merge inspection consumes a merged observation without re-entering the write path', async (t) => {
  const f = fixture(t)
  f.add('checks', checks)
  f.add('merge', null)
  let reads = 0
  f.remote.pr = () => (++reads === 1 ? f.merged : f.open)
  f.remote.post = () => {
    f.remote.pr = () => f.merged
  }
  assert.equal((await f.run('merge')).status, 'succeeded')
  assert.deepEqual(f.writes, [])
  assert.equal(reads, 1)
})

test('unconfirmed approval and open merge stay unknown on inspection', async (t) => {
  const f = fixture(t)
  f.remote.reviews = () => []
  assert.equal((await f.run('checks')).status, 'unknown')
  assert.deepEqual(f.writes, [])
  assert.equal((await f.run('checks', 'execute')).status, 'unknown')
  assert.equal((await f.run('checks')).status, 'unknown')
  f.remote.reviews = () => [approval]
  assert.equal((await f.run('checks')).status, 'succeeded')
  assert.equal((await f.run('merge')).status, 'unknown')
  assert.deepEqual(f.writes, ['pulls/8/reviews'])
})

test('lost approval and merge responses recover the original receipts with one POST each', async (t) => {
  const f = fixture(t)
  f.remote.reviews = () => []
  f.remote.post = (path, body) => {
    if (path === 'pulls/8/reviews') {
      assert.equal(body.commit_id, head)
      f.remote.reviews = () => [approval]
    } else {
      assert.equal(body.head_commit_id, head)
      f.remote.pr = () => f.merged
    }
    throw Error('connection lost')
  }
  for (const step of ['checks', 'merge', 'release', 'verify']) {
    if (['checks', 'merge'].includes(step))
      await assert.rejects(f.run(step, 'execute'), /connection lost/)
    const receipt = await f.run(step)
    assert.equal(receipt.status, 'succeeded')
    const row = f.rows.find((r) => r.step === step)
    assert.equal(receipt.receiptKey, row.id)
    assert.equal(receipt.outputs.result.digest, digest(row.result))
    assert.equal(row.result.commit, step === 'checks' ? head : commit)
    assert.deepEqual(await f.run(step), receipt)
  }
  assert.deepEqual(f.writes, ['pulls/8/reviews', 'pulls/8/merge'])
})

test('approval and merge stop if the reviewed base moves during the final checks', async (t) => {
  const f = fixture(t)
  const move = () => {
    f.remote.pr = () => ({ ...f.open, base: { ...f.open.base, sha: commit } })
  }
  f.remote.reviews = () => {
    move()
    return []
  }
  await assert.rejects(f.run('checks', 'execute'), /changed/)
  f.remote.pr = () => f.open
  f.remote.reviews = () => [approval]
  f.remote.statuses = () => {
    move()
    return [green]
  }
  await assert.rejects(f.run('checks', 'execute'), /changed/)
  f.remote.pr = () => f.open
  Object.assign(
    f.rows.find((row) => row.step === 'checks'),
    { result: checks, hash: digest(checks) }
  )
  await assert.rejects(f.run('merge', 'execute'), /changed/)
  assert.deepEqual(f.writes, [])
})

test('a dismissed, stale or different-commit approval cannot authorize merge', async (t) => {
  const f = fixture(t)
  f.add('checks', checks)
  for (const change of [
    { dismissed: true },
    { stale: true },
    { commit_id: base },
    { user: f.open.user },
  ]) {
    f.remote.reviews = () => [{ ...approval, ...change }]
    await assert.rejects(f.run('merge', 'execute'), /approval/)
  }
  assert.deepEqual(f.writes, [])
})

test('later status pages can supersede a green result and must be bounded', async (t) => {
  const f = fixture(t)
  const full = Array.from({ length: 50 }, (_, id) => ({ ...green, id: id + 1 }))
  f.remote.statuses = (page) => (page === 1 ? full : [{ ...green, id: 51, status: 'failure' }])
  await assert.rejects(f.forge.check(head, 'test', 'ci'), /required_check_failed/)
  f.remote.statuses = () => full
  await assert.rejects(f.forge.check(head, 'test', 'ci'), /status_history_limit/)
})

test('a bad digest in any duplicate review or CI receipt blocks recovery', async (t) => {
  const f = fixture(t)
  f.add('checks', checks)
  for (const [step, result] of [
    ['review', passed],
    ['checks', checks],
  ]) {
    const duplicate = f.add(step, result)
    duplicate.result = { ...result, summary: 'edited' }
    await assert.rejects(f.run('merge'), /incomplete_evidence/)
    duplicate.result = null
    await assert.rejects(f.run('merge'), /incomplete_evidence/)
    duplicate.result = result
  }
  assert.deepEqual(f.writes, [])
})

test('review must belong to the developer candidate and the assigned reviewer', async (t) => {
  const f = fixture(t)
  f.candidate.result.number++
  f.candidate.hash = digest(f.candidate.result)
  await assert.rejects(f.run('checks'), /candidate_changed/)
  f.candidate.result.number--
  f.candidate.hash = digest(f.candidate.result)
  f.opinion.executor = f.candidate.executor
  await assert.rejects(f.run('checks'), /recorded_executor_changed/)
  assert.deepEqual(f.writes, [])
})

test('stage receipts cannot cross PRs, commits or operation kinds', async (t) => {
  const f = fixture(t)
  f.remote.pr = () => f.merged
  for (const [step, prior] of [
    ['merge', 'checks'],
    ['release', 'merge'],
    ['verify', 'release'],
  ]) {
    const valid = { ...checks, kind: prior, commit: prior === 'checks' ? head : commit }
    const row = f.rows.find((row) => row.step === prior) ?? f.add(prior, valid)
    for (const change of [{ number: 9 }, { head: base }, { commit: base }, { kind: 'verified' }]) {
      row.result = { ...valid, ...change }
      row.hash = digest(row.result)
      await assert.rejects(f.run(step), /changed/)
    }
    f.rows.splice(f.rows.indexOf(row), 1)
  }
  assert.deepEqual(f.writes, [])
})

test('legacy numbered reviews follow the approved attempt after a prior rejection', async (t) => {
  const f = fixture(t)
  f.candidate.step = 'develop2'
  f.opinion.step = 'review2'
  f.add('review1', { ...passed, head: base, verdict: 'revise' })
  f.add('review2', passed)
  f.add('develop2', null)
  f.remote.statuses = () => [{ ...green, status: 'pending' }]
  assert.equal((await f.run('checks')).status, 'pending')
  f.remote.statuses = () => [green]
  assert.equal((await f.run('checks')).status, 'succeeded')
  assert.deepEqual(f.writes, [])
})

test('conflicting reviews in a single slot and altered summaries fail before remote writes', async (t) => {
  const f = fixture(t)
  const duplicate = f.add('review', { ...passed, verdict: 'revise' })
  await assert.rejects(f.run('checks', 'execute'), /ambiguous_review/)
  duplicate.result = passed
  duplicate.hash = digest(passed)
  f.candidate.result.summary = 'altered'
  await assert.rejects(f.run('checks', 'execute'), /incomplete_evidence/)
  assert.deepEqual(f.writes, [])
})

test('a merge completed by another worker during preflight needs no additional POST', async (t) => {
  const f = fixture(t)
  f.add('checks', checks)
  f.remote.reviews = () => {
    f.remote.pr = () => f.merged
    return [approval]
  }
  const receipt = await f.run('merge', 'execute')
  assert.equal(receipt.status, 'succeeded')
  assert.equal(f.rows.find((row) => row.id === receipt.receiptKey).result.commit, commit)
  assert.deepEqual(f.writes, [])
})

test('a sealed service receipt cannot be reused as another kind of operation', async (t) => {
  const f = fixture(t)
  f.add('release', checks)
  await assert.rejects(f.run('release'), /operation_result_changed/)
  assert.deepEqual(f.writes, [])
})
