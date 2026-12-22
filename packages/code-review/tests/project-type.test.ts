import 'reflect-metadata'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parse } from 'yaml'
import { z } from 'zod/v3'
import { appContribution, templates } from '../src/templates.js'
import { REVIEW_PROJECT_TYPE, PLUGIN } from '../src/domain.js'
import { ReviewPipelineContribution } from '../src/pipeline/configuration.js'

test('Code Review only registers coding projects and current definitions', () => {
  assert.equal(REVIEW_PROJECT_TYPE.projectTypeKey, 'coding')
  assert.equal(REVIEW_PROJECT_TYPE.applicationKey, `${PLUGIN}:loopfactory`)
  assert.deepEqual(appContribution.projectTypes?.map(type => ({ key: type.key, binding: type.binding })),
    [{ key: 'coding', binding: { kind: 'project' } }])
  const contribution = new ReviewPipelineContribution()
  assert.equal(contribution.configurations.length, 3)
  assert.equal(contribution.forms.length, 3)
  for (const { template, binding } of contribution.configurations) {
    assert.equal(binding.templateRef, template.key + '@' + template.version)
    assert.ok(contribution.forms.some(form => form.templateRef === binding.templateRef))
    assert.equal(template.version, '1.2.0')
    assert.deepEqual(template.projectTypes, [REVIEW_PROJECT_TYPE])
  }
  const dsl = z.object({ team: z.object({ options: z.object({ workspaceScope: z.object({
    mode: z.literal('project-preferred'), projectType: z.object({ applicationKey: z.string(), projectTypeKey: z.string() })
  }) }) }) }).parse(parse(templates[0].dslContent!))
  assert.deepEqual(dsl.team.options.workspaceScope.projectType, REVIEW_PROJECT_TYPE)
})
