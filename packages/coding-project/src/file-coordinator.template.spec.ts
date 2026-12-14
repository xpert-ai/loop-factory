import { fileCoordinatorGraph as graph, fileCoordinatorTemplate as template } from './file-coordinator.template'

it('keeps portable identity and opener aligned across contribution and graph', () => {
  expect(typeof template.dslContent).toBe('string')
  if (typeof template.dslContent !== 'string') throw new Error('Expected portable JSON DSL')
  expect(JSON.parse(template.dslContent)).toEqual(graph)
  expect(graph.team).toMatchObject({ name: template.key, title: (typeof template.title === 'object' ? template.title.zh_Hans : undefined), description: template.description })
  expect(graph.team.features?.opener.questions).toEqual(template.startPrompts)
  expect(graph.team).not.toHaveProperty('copilotModel')
})

it('requires the baseline and scoped Project Tasks without a Pro Computer dependency', () => {
  const primary = graph.team.agent!.key
  const capabilities = graph.nodes.filter(node => node.type === 'workflow')
  expect(capabilities.map(node => node.entity.provider)).toEqual(['ContextCompressionMiddleware', 'todoListMiddleware', 'SandboxFile', 'project-tasks'])
  for (const node of capabilities) {
    expect(node.entity.required).toBe(true)
    expect(graph.connections).toContainEqual(expect.objectContaining({ from: primary, to: node.key, type: 'workflow', required: true }))
  }
  expect(graph.team.features?.sandbox).toEqual({ enabled: true, provider: 'nsjail' })
  expect(graph.team.options?.workspaceScope?.mode).toBe('project-required')
  expect(template.dependencies?.plugins).toContain('@xpert-ai/plugin-loopfactory')
})

it('respects the selected file runtime without changing the requested provider', () => {
  expect(template.manifest?.version).toBe('7.0.0')
  const prompt = graph.nodes.find(node => node.type === 'agent')?.entity.prompt
  expect(prompt).toContain('loopfactory-claude')
  expect(prompt).toContain('loopfactory-codex')
  expect(prompt).toContain('Never substitute another runtime')
})
