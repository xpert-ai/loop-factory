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
    expect(middleware.map(node => 'provider' in node.entity ? node.entity.provider : null)).toEqual(expect.arrayContaining(['ContextCompressionMiddleware', 'todoListMiddleware', 'loopfactory-file-delivery']))
    for (const node of middleware) expect(graph.connections).toContainEqual(expect.objectContaining({ from: graph.team.agent!.key, to: node.key, required: true }))
    expect(graph.nodes.filter(node => node.type === 'agent')).toHaveLength(1)
    const shell = middleware.some(node => 'provider' in node.entity && node.entity.provider === 'SandboxShell')
    expect(shell).toBe(template.key.endsWith('-verifier'))
    const entry = template.key.endsWith('-entry')
    expect(middleware.some(node => 'provider' in node.entity && node.entity.provider === 'loopfactory-catalog')).toBe(entry)
    if (entry) expect(middleware.some(node => 'provider' in node.entity && node.entity.provider === 'project-tasks')).toBe(true)
    if (entry) expect(middleware.find(node => 'provider' in node.entity && node.entity.provider === 'loopfactory-catalog')?.entity)
      .toMatchObject({ options: { fixedSopKey: 'loopfactory.package-local@1' } })
    expect(graph.team.version).toBe(entry ? '5' : '2')
    expect(template.manifest?.version).toBe(entry ? '5.0.0' : '2.0.0')
  }
  expect(fileToolAllowlist.entry).not.toContain('file_delivery_export')
  expect(fileToolAllowlist.developer).not.toContain('file_delivery_submit_verification')
  expect(fileToolAllowlist.delivery).not.toContain('file_delivery_revise')
})
