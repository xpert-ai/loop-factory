import type { TXpertTeamDraft } from '@xpert-ai/contracts'
import { fileDeliveryTemplates } from './templates'
import { fileToolAllowlist } from './middleware'

it('publishes independent role templates with a shared baseline and positive tool boundaries', () => {
  expect(fileDeliveryTemplates).toHaveLength(4)
  for (const template of fileDeliveryTemplates) {
    const graph: TXpertTeamDraft = JSON.parse(String(template.dslContent))
    expect(graph.team).toMatchObject({ name: template.key, title: (typeof template.title === 'object' ? template.title.zh_Hans : undefined), description: template.description })
    expect(graph.team.features?.opener.questions).toEqual(template.startPrompts)
    const middleware = graph.nodes.filter(node => node.type === 'workflow')
    expect(middleware.map(node => 'provider' in node.entity ? node.entity.provider : null)).toEqual(expect.arrayContaining(['ContextCompressionMiddleware', 'todoListMiddleware', 'loopfactory-package-files']))
    for (const node of middleware) expect(graph.connections).toContainEqual(expect.objectContaining({ from: graph.team.agent!.key, to: node.key, required: true }))
    expect(graph.nodes.filter(node => node.type === 'agent')).toHaveLength(1)
    const shell = middleware.some(node => 'provider' in node.entity && node.entity.provider === 'SandboxShell')
    expect(shell).toBe(template.key.endsWith('-verifier'))
    const entry = template.key.endsWith('-entry')
    expect(middleware.some(node => 'provider' in node.entity && node.entity.provider === 'loopfactory-catalog')).toBe(entry)
    const tasks = middleware.find(node => 'provider' in node.entity && node.entity.provider === 'project-tasks')
    if (entry) expect(tasks?.entity).toMatchObject({ options: { tools: [
      'project_get_pipeline', 'project_present_pipeline_results', 'project_list_tasks',
      'project_get_task', 'project_read_task_result', 'project_list_task_runtimes'
    ] } })
    else if (template.key.endsWith('-developer')) expect(tasks?.entity).toHaveProperty('options', {})
    else expect(tasks).toBeUndefined()
    if (entry) expect(middleware.find(node => 'provider' in node.entity && node.entity.provider === 'loopfactory-catalog')?.entity)
      .toMatchObject({ options: { fixedSopKey: 'loopfactory.package-local@1' } })
    const version = entry ? '6' : template.key.endsWith('-verifier') || template.key.endsWith('-developer') ? '3' : '2'
    expect(graph.team.version).toBe(version)
    expect(template.manifest?.version).toBe(`${version}.0.0`)
  }
  expect(fileToolAllowlist.entry).not.toContain('file_delivery_export')
  expect(fileToolAllowlist.developer).not.toContain('file_delivery_submit_verification')
  expect(fileToolAllowlist.delivery).not.toContain('file_delivery_revise')
})

it('keeps package verification focused on execution with the existing tools and graph budget', () => {
  const template = fileDeliveryTemplates.find(t => t.key === 'loopfactory-package-verifier')!
  const graph: TXpertTeamDraft = JSON.parse(String(template.dslContent))
  const verifier = graph.nodes.find(node => node.key === graph.team.agent!.key)
  expect(graph.team.agentConfig?.recursionLimit).toBe(400)
  expect(fileToolAllowlist.verifier).toEqual(['file_delivery_context', 'file_delivery_submit_verification'])
  expect(verifier?.entity).toMatchObject({
    prompt: expect.stringMatching(/local installation[\s\S]*build[\s\S]*acceptance criteria/i)
  })
  expect(verifier?.entity).toHaveProperty('prompt', expect.stringContaining('sandbox_shell'))
  expect(verifier?.entity).toHaveProperty('prompt', expect.stringMatching(/correctness and security review/i))
})
