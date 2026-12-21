import 'reflect-metadata'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  agentPipelineTemplateSchema, projectPipelineConfigurationDeclarationSchema,
  projectPipelineConfigurationFormSchema, resolveI18nText, validateProjectPipelineConfigurationForm,
  validateProjectPipelineDefinition
} from '@xpert-ai/contracts'
import { sops } from '../dist/catalog.js'

const root = fileURLToPath(new URL('../sops/', import.meta.url))
const files = new Set((await readdir(root, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile()).map(entry => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/')))
const used = new Set()
async function read(path) {
  assert(files.has(path), `Missing package-relative path: ${path}`)
  used.add(path)
  return readFile(join(root, path), 'utf8')
}
const json = async path => JSON.parse(await read(path))
const locales = { en: 'en_US', 'zh-Hans': 'zh_Hans', 'zh-Hant': 'zh_Hant' }
function localized(value) {
  assert.deepEqual(Object.keys(value).sort(), Object.values(locales))
  for (const [lang, key] of Object.entries(locales)) {
    assert(value[key].trim())
    assert.equal(resolveI18nText(value, lang), value[key])
  }
  assert.equal(resolveI18nText(value, 'fr-FR'), value.en_US)
}

const manifest = await json('plugin.json')
const entries = manifest.extensions.xpertai.pipelineTemplates
const baseline = ['define_requirements', 'implement', 'verify']
const repair = ['reproduce_failure', 'diagnose_root_cause', 'implement_fix', 'verify_fix', 'regression_check']
const prDelivery = ['create_pr', 'deliver_receipt']
const workflows = {
  'feature-pr': { before: [...baseline, 'review_code'], after: prDelivery, independent: ['implement', 'verify', 'review_code'] },
  bugfix: { before: [...repair, 'review_code'], after: prDelivery, independent: ['implement_fix', 'verify_fix', 'review_code'] },
  frontend: {
    before: ['define_pages', 'implement_ui', 'build_preview', 'verify_browser', 'check_accessibility', 'review_code'],
    after: prDelivery, independent: ['implement_ui', 'build_preview', 'verify_browser', 'review_code']
  },
  release: {
    before: ['verify_candidate', 'plan_release'], after: ['apply_release', 'verify_target', 'deliver_receipt'],
    independent: ['plan_release', 'apply_release', 'verify_target']
  },
  design: {
    terminal: 'frozen', before: ['clarify_requirements', 'produce_design', 'review_design'], after: ['freeze_design'],
    independent: ['clarify_requirements', 'produce_design', 'review_design']
  }
}

test('standard SOP package contains exactly its declared resources', async () => {
  assert.equal(manifest.name, 'loopfactory-standard-sops')
  assert.equal(manifest.version, '1.4.1')
  assert.deepEqual(entries.map(entry => entry.key).sort(), Object.keys(workflows).sort())
  for (const entry of entries) {
    const declaration = agentPipelineTemplateSchema.parse(await json(entry.path))
    assert.equal(entry.key, declaration.key)
    const configuration = projectPipelineConfigurationDeclarationSchema.parse(await json(declaration.pipeline))
    const form = projectPipelineConfigurationFormSchema.parse(await json(declaration.form))
    validateProjectPipelineConfigurationForm(configuration, form)
    const { template, binding } = configuration
    assert.deepEqual(validateProjectPipelineDefinition(template), [])
    assert.equal(template.key, `agent-plugin:${manifest.name}:${entry.key}`)
    assert.equal(template.version, declaration.version)
    assert.equal(binding.templateRef, `${template.key}@${template.version}`)
    assert.equal(form.templateRef, binding.templateRef)
    assert.deepEqual(sops.find(s => s.key === `loopfactory.${entry.key}@1`).refs, [binding.templateRef])
    for (const { slot } of form.assistantSlots) {
      const executor = binding.executorBindings[slot]
      assert.equal(executor.kind, 'assistant')
      assert.equal(executor.selectionKey, null)
      assert.equal(executor.appointmentId, null)
    }
    assert.deepEqual(template.projectTypes, declaration.projectTypes)
    assert.equal(template.executionAuthority, 'platform')
    assert.equal(template.subjectResolverRef, 'platform.document-subject@1')
    for (const text of [declaration.title, declaration.description, template.title, form.description]) localized(text)
    const nodes = template.nodes.filter(n => n.kind !== 'terminal')
    for (const item of [...template.lanes, ...template.stages, ...nodes, ...form.assistantSlots]) localized(item.label)
    for (const slot of form.assistantSlots) localized(slot.description)
    for (const label of Object.values(nodes.find(n => n.kind === 'human_gate').outcomeLabels)) localized(label)
    const work = nodes.filter(node => node.kind === 'work')
    assert.deepEqual(Object.keys(declaration.stages).sort(), work.map(n => n.key).sort())
    assert.deepEqual(new Set(work.map(n => n.executorSlot)), new Set(form.assistantSlots.map(s => s.slot)))
    const paths = new Set()
    for (const node of work) {
      const stage = declaration.stages[node.key]
      assert.equal(node.completionRef, 'platform.file-stage-completion@1')
      assert.deepEqual(node.inputBindings.requirement, { from: 'subject' })
      assert.equal(node.outputPorts.result, 'platform.file-stage-evidence-schema@1')
      assert(stage.files.length > 0)
      localized(stage.instructions)
      for (const path of Object.values(stage.instructions)) {
        assert(!paths.has(path), `Unexpected reuse of stage translation ${path}`)
        paths.add(path)
        const instructions = await read(path)
        for (const file of stage.files) {
          assert(!file.includes('/'), 'Delivery files must be filenames')
          assert(instructions.includes(file), `Missing delivery instructions for ${file} in ${path}`)
        }
      }
    }
    for (const resource of declaration.resources) assert((await read(resource)).length)
  }
  assert.deepEqual(used, files)
})

for (const entry of entries) {
  test(`${entry.key} requires independent review and approval before delivery`, async () => {
    const declaration = await json(entry.path)
    const { template, binding } = await json(declaration.pipeline)
    const byKey = key => template.nodes.find(n => n.key === key)
    const { before, after, independent, terminal = 'delivered' } = workflows[entry.key]
    const review = before.at(-1)
    const chain = [...before, 'human_approval']
    const gate = byKey('human_approval')
    assert.equal(gate.kind, 'human_gate')
    assert.equal(gate.policyRef, 'platform.file-stage-approval@1')
    assert.equal(binding.roleBindings[gate.candidateRoleKey].selectionKey, 'project-approver')
    assert.deepEqual(binding.roleBindings[gate.candidateRoleKey].approval, { projectRoles: ['owner', 'manager'] })
    assert(declaration.stages[review].files.includes('approval-request.json'))
    assert.deepEqual(gate.outputPorts, { decision: 'platform.human-decision@1' })
    assert.deepEqual(template.nodes.map(n => n.key).sort(), [...chain, ...after, terminal, 'rework', 'cancelled'].sort())
    assert.equal(template.roundPolicy.onRework, 'await_new_subject_then_next_round')
    assert.equal(byKey(terminal).outcome, terminal)
    assert.equal(byKey('rework').outcome, 'rework')
    assert.equal(template.roundPolicy.entryNodeKey, chain[0])
    assert.equal(byKey(chain[0]).operationRef, 'platform.file-stage-start@1')
    assert.equal(byKey(chain[0]).inputBindings.previous, undefined)
    assert.equal(byKey('rework').disposition, 'await_new_subject')
    assert.equal(byKey('cancelled').outcome, 'cancelled')
    const expected = chain.slice(1).map((to, i) => ({ from: chain[i], to }))
    expected.push({ from: gate.key, to: after[0], outcome: 'approved' },
      { from: gate.key, to: 'rework', outcome: 'rework' },
      { from: gate.key, to: 'cancelled', outcome: 'cancelled' },
      ...after.map((from, index) => ({ from, to: after[index + 1] ?? terminal })))
    assert.equal(template.edges.length, expected.length)
    assert.deepEqual(new Set(template.edges), new Set(expected))
    for (const { from, to } of expected) {
      const node = byKey(to)
      if (node.kind === 'terminal') continue
      if (node.kind === 'work') assert.equal(node.operationRef, 'platform.file-stage@1')
      const nodeKey = from === gate.key ? review : from
      assert.deepEqual(node.inputBindings.previous, { from: 'node_output', nodeKey, port: 'result' })
    }
    assert.equal(new Set(independent.map(k => byKey(k).executorSlot)).size, independent.length)
  })
}

test('bugfix instructions preserve the failed case, independent replay and regression evidence in every locale', async () => {
  const { stages } = await json('bugfix/sop.json')
  const feature = await json('sop.json')
  for (const key of ['create_pr', 'deliver_receipt']) assert.deepEqual(stages[key], feature.stages[key])
  for (const [key, log] of [['reproduce_failure', 'reproduction-output.log'], ['verify_fix', 'verification-output.log'],
    ['regression_check', 'regression-output.log']]) {
    assert(stages[key].files.includes(log))
  }
  for (const lang of Object.values(locales)) {
    const instruction = key => read(stages[key].instructions[lang])
    for (const key of [...repair, 'review_code']) {
      const text = await instruction(key)
      for (const id of ['baseSha', 'caseId', 'testSha256']) assert(text.includes(id), `${key}: missing ${id} for ${lang}`)
    }
    const first = await instruction('reproduce_failure')
    assert(first.includes('needs_information') && first.includes('reproduced'))
    assert(!first.includes('await_new_subject'))
    for (const key of ['verify_fix', 'regression_check']) {
      const text = await instruction(key)
      for (const value of ['before=fail', 'after=pass', 'status=pass', 'headSha', 'archiveSha256']) assert(text.includes(value))
    }
    const review = await instruction('review_code')
    assert(review.includes('regression.json') && review.includes('verification.json'))
    assert(review.includes('approval-request.json') && review.includes('requiredChecks'))
  }
})

test('design freezes the reviewed documents and ends without starting development', async () => {
  const { stages, pipeline } = await json('design/sop.json')
  const { template, binding } = await json(pipeline)
  const work = template.nodes.filter(n => n.kind === 'work')
  assert.deepEqual(Object.fromEntries(work.map(n => [n.key, n.executorSlot])), {
    clarify_requirements: 'coordinator', produce_design: 'designer', review_design: 'reviewer', freeze_design: 'coordinator'
  })
  assert.deepEqual(Object.keys(binding.executorBindings).sort(), ['coordinator', 'designer', 'reviewer'])
  assert.equal(template.nodes.find(n => n.key === 'frozen').kind, 'terminal')
  assert.deepEqual(stages.clarify_requirements.files, ['requirements.md', 'open-questions.json'])
  assert.deepEqual(stages.produce_design.files, ['proposal.md', 'interfaces.md', 'acceptance-plan.md', 'revision.json'])
  assert.deepEqual(stages.review_design.files, ['review.md', 'approval-request.json'])
  assert.deepEqual(stages.freeze_design.files, ['freeze-receipt.json'])
  for (const locale of Object.values(locales)) {
    const instruction = key => read(stages[key].instructions[locale])
    const clarify = await instruction('clarify_requirements')
    assert(clarify.includes('needs_information'))
    for (const key of ['produce_design', 'review_design', 'freeze_design']) {
      const text = await instruction(key)
      for (const field of ['revisionId', 'sha256', 'size']) assert(text.includes(field), `${key} missing ${field} for ${locale}`)
    }
    const freeze = await instruction('freeze_design')
    for (const field of ['approval-request.json', 'project_get_pipeline', 'human_approval', 'approved',
      'runId', 'roundId', 'currentRoundId', 'generation', 'outputKey']) {
      assert(freeze.includes(field), `Missing approval check for ${field} in ${locale}`)
    }
  }
})

test('frontend binds approval and PR work to the same verified preview in every locale', async () => {
  const { stages, pipeline } = await json('frontend/sop.json')
  const { template } = await json(pipeline)
  const node = key => template.nodes.find(n => n.key === key)
  const gate = node('human_approval')
  assert.equal(node('verify_browser').executorSlot, node('check_accessibility').executorSlot)
  assert.equal(node('create_pr').executorSlot, 'pr_executor')
  const feature = await json('sop.json')
  assert.deepEqual(stages.deliver_receipt, feature.stages.deliver_receipt)
  assert.deepEqual(stages.create_pr.files, feature.stages.create_pr.files)
  assert.deepEqual(stages.build_preview.files, ['preview.json', 'build.log'])
  assert.deepEqual(stages.verify_browser.files, ['browser.json', 'screenshots.zip', 'network.log'])
  assert.deepEqual(stages.check_accessibility.files, ['accessibility.json', 'regression.log'])
  for (const [locale, preview] of [['en_US', 'preview'], ['zh_Hans', '预览'], ['zh_Hant', '預覽']]) {
    const approval = gate.outcomeLabels.approved[locale]
    assert(approval.includes(preview) && approval.includes('PR'))
    const instruction = key => read(stages[key].instructions[locale])
    const browser = await instruction('verify_browser')
    assert(browser.includes('caseId') && browser.includes('status=pass'))
    const accessibility = await instruction('check_accessibility')
    const review = await instruction('review_code')
    for (const file of stages.verify_browser.files) assert(accessibility.includes(file))
    for (const file of stages.check_accessibility.files) assert(review.includes(file))
    for (const key of ['build_preview', 'verify_browser', 'check_accessibility', 'review_code', 'create_pr']) {
      const text = await instruction(key)
      for (const field of ['previewId', 'headSha', 'archiveSha256', 'buildSha256']) {
        assert(text.includes(field), `${key} missing ${field} for ${locale}`)
      }
    }
    const pr = await instruction('create_pr')
    for (const field of ['expiresAt', 'approval-request.json', 'requiredChecks', 'runId', 'roundId']) {
      assert(review.includes(field) && pr.includes(field), `Missing frontend authorization field ${field} in ${locale}`)
    }
    assert(pr.includes('human_approval') && pr.includes('approved') && pr.includes('completed/success'))
  }
})

test('release restricts attempts and preserves the approved package, target and evidence in every locale', async () => {
  const { stages, pipeline } = await json('release/sop.json')
  const { template, binding } = await json(pipeline)
  const work = template.nodes.filter(n => n.kind === 'work')
  assert.deepEqual(Object.fromEntries(work.map(n => [n.key, n.executorSlot])), {
    verify_candidate: 'coordinator', plan_release: 'planner', apply_release: 'operator',
    verify_target: 'verifier', deliver_receipt: 'coordinator'
  })
  const slots = ['coordinator', 'operator', 'planner', 'verifier']
  assert.deepEqual(Object.keys(binding.executorBindings).sort(), slots)
  for (const slot of slots) {
    assert.equal(binding.executorBindings[slot].kind, 'assistant')
    assert.deepEqual(template.roles.find(r => r.key === slot).allowedKinds, ['assistant'])
  }
  assert.deepEqual(binding.limits, { maxConcurrentExecutions: 1, maxTechnicalAttemptsPerNode: 1 })
  assert.equal(template.failurePolicy.requiredNodeFailure, 'block_and_attention')
  assert.equal(template.failurePolicy.unknownExecution, 'inspect_without_replay')
  const outputs = {
    verify_candidate: ['candidate.json', 'acceptance.md'],
    plan_release: ['impact.md', 'approval-request.json'],
    apply_release: ['operation.json', 'operation.log'],
    verify_target: ['verification.json', 'verification.log'],
    deliver_receipt: ['release-receipt.json', 'release-report.md']
  }
  for (const [key, files] of Object.entries(outputs)) assert.deepEqual(stages[key].files, files)
  const approval = template.nodes.find(n => n.key === 'human_approval').outcomeLabels.approved
  for (const [locale, target] of [['en_US', 'target'], ['zh_Hans', '目标'], ['zh_Hant', '目標']]) {
    assert(approval[locale].includes(target))
    const identity = ['packageName', 'packageVersion', 'artifactId', 'versionId', 'sha256', 'size']
    const scope = ['runId', 'roundId', 'targetId', 'allowReplace', 'allowRestart', 'allowedActions',
      'expiresAt', 'baseline', 'recoveryPlan', 'current-instance']
    const required = {
      verify_candidate: identity,
      plan_release: [...identity, ...scope, ...outputs.verify_candidate, 'requiredChecks'],
      apply_release: [...identity, ...scope, ...outputs.plan_release, 'human_approval', 'approved',
        'project_get_pipeline', 'currentRoundId', 'generation', 'outputKey', 'operationId'],
      verify_target: [...outputs.apply_release, 'targetId', 'sha256', 'operationId', 'requiredChecks', 'status=pass', 'recoveryPlan'],
      deliver_receipt: [...identity, ...outputs.verify_target, 'targetId', 'operationId', 'human_approval', 'status=pass']
    }
    for (const [key, fields] of Object.entries(required)) {
      const path = stages[key].instructions[locale]
      assert(path.startsWith(`release/stages/${locale}/`))
      const instruction = await read(path)
      for (const field of fields) assert(instruction.includes(field), `${path} missing ${field}`)
    }
  }
})
