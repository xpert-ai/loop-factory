// Portable metadata shared by the app manifest and the public SOP picker. No installation identity here.
export const projectType = { applicationKey: '@xpert-ai/plugin-loopfactory:loopfactory', projectTypeKey: 'coding' }
export const packageTarget = { contributionKey: 'loopfactory-files', templateRef: 'loopfactory.package-local@1.1.0' }
export const packageSop = 'loopfactory.package-local@1'
export const codingSop = 'loopfactory.coding-project@1'
export const codingTargets = ['coding_project.delivery@1.0.0', 'coding_project.delivery@1.1.0', 'coding_project.local@1.0.0']
  .map(templateRef => ({ contributionKey: 'coding_project', templateRef }))
export const reviewPr = {
  sopKey: 'loopfactory.review-pr@1', title: { en_US: 'Pull request review', zh_Hans: 'PR 代码审查' },
  launchAssistant: { memberKey: 'review-entry' },
  targets: ['code-review.pull-request@1.2.0', 'code-review.pull-request-light@1.2.0']
    .map(templateRef => ({ contributionKey: 'code-review', templateRef }))
}
export const reviewLocal = {
  sopKey: 'loopfactory.review-local@1', title: { en_US: 'Local Git review', zh_Hans: '本地 Git 审查' },
  launchAssistant: { memberKey: 'review-entry' },
  targets: [{ contributionKey: 'code-review', templateRef: 'code-review.local-git@1.2.0' }]
}
export const software = {
  sopKey: 'loopfactory.delivery@1', title: { en_US: 'Software delivery', zh_Hans: '软件交付' },
  launchAssistant: { memberKey: 'software-coordinator' },
  targets: [{ contributionKey: 'software_delivery', templateRef: 'software_delivery.delivery@1.3.0' }]
}
export const creationScenarios = [
  { sopKey: packageSop, title: { en_US: 'Local package delivery', zh_Hans: '本地软件包交付' },
    launchAssistant: { memberKey: 'package-entry' }, targets: [packageTarget] },
  { sopKey: codingSop, title: { en_US: 'Coding project delivery', zh_Hans: '编码项目交付' },
    launchAssistant: { memberKey: 'coding-delivery' }, targets: codingTargets },
  reviewPr, reviewLocal, software
]
