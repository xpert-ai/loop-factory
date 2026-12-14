import assert from 'node:assert/strict'

// Single-process Managed Queue fixture. Only the lease owner may renew or release a key.
export function fixtureQueue(jobs) {
  const leases = new Map()
  return {
    async enqueue(job) {
      jobs.push(job)
      return { jobId: job.jobId }
    },
    async getRedis() {
      return {
        async set(key, token) {
          if (leases.has(key)) return null
          leases.set(key, token)
          return 'OK'
        },
        async eval(script, _count, key, token) {
          if (leases.get(key) !== token) return 0
          if (script.includes("redis.call('del'")) leases.delete(key)
          return 1
        }
      }
    }
  }
}

// The next scan recovers delayed observations from persisted state.
export async function runScan(automation, id, context, jobs, onStepError) {
  const from = jobs.length
  await automation.process(id, context, 'fixture-scan')
  for (let i = from; i < jobs.length; i++) {
    assert(i - from < 1000, 'queue stages must yield rather than loop while waiting')
    const job = jobs[i]
    if (job.delayMs) continue
    if (job.jobName === 'supervise') {
      await automation.process(job.payload.repositoryId, context, job.jobId, job.payload.after)
    } else {
      assert.equal(job.jobName, 'step')
      try {
        await automation.processStep(job.payload, { ...context, jobName: 'step' }, job.jobId)
      } catch (error) {
        if (!onStepError) throw error
        onStepError(error)
      }
    }
  }
}
