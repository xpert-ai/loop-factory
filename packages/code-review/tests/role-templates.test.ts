import assert from 'node:assert/strict'
import { test } from 'node:test'
import { reviewRoleTemplates } from '../src/role-templates.js'
import { REVIEW_TOOL_NAMES } from '../src/tool-names.js'

test('independent review roles have baseline middleware and bounded tool authority', () => {
  assert.equal(reviewRoleTemplates.length, 4)
  for (const template of reviewRoleTemplates) {
    assert.equal(typeof template.dslContent, 'string')
    if (typeof template.dslContent !== 'string') throw new Error('JSON DSL required')
    const graph = JSON.parse(template.dslContent)
    assert.equal(graph.team.name, template.key)
    assert.equal(graph.team.title, (typeof template.title === 'object' ? template.title.zh_Hans : undefined))
    assert.deepEqual(graph.team.features.opener.questions, template.startPrompts)
    assert.equal(graph.team.copilotModel, undefined)
    assert.equal(graph.team.features.sandbox, undefined)
    for (const key of ['review-context', 'review-todos', 'review-tools']) {
      assert.equal(graph.nodes.find(node => node.key === key).entity.required, true)
      assert(graph.connections.some(edge => edge.from === template.key && edge.to === key && edge.required))
    }
    const tools = graph.nodes.find(node => node.key === 'review-tools').entity.tools
    assert.deepEqual(Object.keys(tools), [...REVIEW_TOOL_NAMES])
    if (template.key !== 'loopfactory-review-entry') {
      assert.equal(tools.code_review_request.enabled, false)
      assert.equal(tools.code_review_workflow_complete.enabled, false)
      assert.equal(tools.code_review_candidates.enabled, template.key === 'loopfactory-review-verifier')
      assert.equal(graph.team.options.workspaceScope.mode, 'project-required')
    }
  }
})
