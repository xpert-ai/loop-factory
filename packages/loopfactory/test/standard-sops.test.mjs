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
const stages = { 'feature-pr': baseline, bugfix: repair }

test('standard SOP package contains exactly its declared resources', async () => {
  assert.equal(manifest.name, 'loopfactory-standard-sops')
  assert.equal(manifest.version, '1.1.0')
  assert.deepEqual(entries.map(entry => entry.key).sort(), Object.keys(stages).sort())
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
    assert(sops.find(s => s.key === `loopfactory.${entry.key}@1`).refs.includes(binding.templateRef))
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
  test(`${entry.key} requires all evidence before approval and only approved PRs can reach delivery`, async () => {
    const declaration = await json(entry.path)
    const { template, binding } = await json(declaration.pipeline)
    const byKey = key => template.nodes.find(n => n.key === key)
    const chain = [...stages[entry.key], 'review_code', 'human_approval']
    const gate = byKey('human_approval')
    assert.equal(gate.kind, 'human_gate')
    assert.equal(gate.policyRef, 'platform.file-stage-approval@1')
    assert.equal(binding.roleBindings[gate.candidateRoleKey].selectionKey, 'project-approver')
    assert.deepEqual(binding.roleBindings[gate.candidateRoleKey].approval, { projectRoles: ['owner', 'manager'] })
    assert(declaration.stages.review_code.files.includes('approval-request.json'))
    assert.equal(template.roundPolicy.entryNodeKey, chain[0])
    assert.equal(byKey(chain[0]).operationRef, 'platform.file-stage-start@1')
    assert.equal(byKey(chain[0]).inputBindings.previous, undefined)
    assert.equal(byKey('rework').disposition, 'await_new_subject')
    assert.equal(byKey('cancelled').outcome, 'cancelled')
    const expected = chain.slice(1).map((to, i) => ({ from: chain[i], to }))
    expected.push({ from: gate.key, to: 'create_pr', outcome: 'approved' },
      { from: gate.key, to: 'rework', outcome: 'rework' },
      { from: gate.key, to: 'cancelled', outcome: 'cancelled' },
      { from: 'create_pr', to: 'deliver_receipt' }, { from: 'deliver_receipt', to: 'delivered' })
    assert.deepEqual(new Set(template.edges), new Set(expected))
    for (const { from, to } of expected) {
      const node = byKey(to)
      if (node.kind === 'terminal') continue
      if (node.kind === 'work') assert.equal(node.operationRef, 'platform.file-stage@1')
      const nodeKey = from === gate.key ? 'review_code' : from
      assert.deepEqual(node.inputBindings.previous, { from: 'node_output', nodeKey, port: 'result' })
    }
    const roleKeys = (entry.key === 'bugfix' ? ['implement_fix', 'verify_fix'] : ['implement', 'verify']).concat('review_code')
    assert.equal(new Set(roleKeys.map(k => byKey(k).executorSlot)).size, 3)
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
