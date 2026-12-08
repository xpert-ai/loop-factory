// LoopFactory's transparent icons and role portraits. No runtime asset service.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { createHash } from 'node:crypto'

const root = fileURLToPath(new URL('..', import.meta.url))
const check = process.argv.includes('--check')
const ink = '#142B38', paper = '#F2F7F8', teal = '#087F8C'
// Product mark: the Xpert family terminal frame and an infinity loop whose left
// inward strokes also form the coding prompt, with clear gaps at its three joins.
// Role icons stay separate; only the factory identity uses this composition.
const factoryFrame = '<path d="M154 28H44C35.2 28 28 35.2 28 44V212C28 220.8 35.2 228 44 228H212C220.8 228 228 220.8 228 212V88"/>'
const factoryPrompt = '<path d="M98 104L130 128L98 152"/>'
// Both arcs span y=88..168 (y=81..175 with their 14 px stroke).
// Arc-end tangents follow the prompt's 3:4 diagonals. Across each break,
// endpoints are 20 px apart, leaving 6 px of clear space between round caps.
const factoryLoop = '<path d="M82 164C78 167 74 168 70 168C60.059 168 52 150.091 52 128C52 105.909 60.059 88 70 88C74 88 78 89 82 92M146 140C162 152 168 168 180 168C212 168 212 88 180 88C168 88 162 104 146 116"/>'
const factoryBody = (foreground, loopColor) => `<g fill="none" stroke-linejoin="round"><g stroke="${foreground}" stroke-width="16" stroke-linecap="square">${factoryFrame}</g><g stroke="${loopColor}" stroke-width="14" stroke-linecap="round">${factoryLoop}</g><g stroke="${foreground}" stroke-width="14" stroke-linecap="round">${factoryPrompt}</g></g>`
const factoryMark = (foreground, monochrome = false, gradientId = 'factory-loop') => `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256" fill="none" role="img" aria-label="LoopFactory"><title>LoopFactory</title>${monochrome ? '' : `<defs><linearGradient id="${gradientId}" x1="52" y1="128" x2="204" y2="128" gradientUnits="userSpaceOnUse"><stop stop-color="#2563EB"/><stop offset="0.5" stop-color="#1689D7"/><stop offset="1" stop-color="#08AFA0"/></linearGradient></defs>`}${factoryBody(foreground, monochrome ? foreground : `url(#${gradientId})`)}</svg>\n`
const definitions = {
  factory: { label: 'LoopFactory', color: teal, accent: '#53D8C7' },
  coding: { label: 'Coding projects · 编码项目', color: '#2762BB', accent: '#8DB9FF', glyph: '<path d="m10 9-3 3 3 3m4-6 3 3-3 3"/>' },
  review: { label: 'Code review · 代码审查', color: '#7C4DB3', accent: '#C8A7FF', glyph: '<circle cx="11" cy="11" r="3.5"/><path d="m14 14 3 3"/>' },
  delivery: { label: 'Delivery · 交付', color: '#A86412', accent: '#F4C575', glyph: '<path d="m8 10 4-2 4 2v5l-4 2-4-2zm0 0 4 2 4-2m-4 2v5"/>' },
  coordinator: { label: 'Coordination · 协调', color: teal, accent: '#53D8C7', glyph: '<circle cx="12" cy="9" r="1.5"/><path d="M12 10.5V13m-4 2v-2h8v2"/>' },
  developer: { label: 'Implementation · 实现', color: '#2762BB', accent: '#8DB9FF', glyph: '<path d="m8 9 3 3-3 3m5 0h4"/>' },
  verification: { label: 'Execution verification · 执行验证', color: '#197656', accent: '#80DBAD', glyph: '<path d="m7.5 12 3 3 6-6"/>' },
  correctness: { label: 'Correctness review · 正确性审查', color: '#7C4DB3', accent: '#C8A7FF', glyph: '<path d="M8 9H7v6h1m8-6h1v6h-1m-6-3 1.5 1.5L14 11"/>' },
  security: { label: 'Security review · 安全审查', color: '#A34656', accent: '#FFA7B5', glyph: '<path d="m12 7 4 2v3c0 2.5-4 5-4 5s-4-2.5-4-5V9zm0 3v3"/>' },
  findings: { label: 'Findings verification · 审查复核', color: '#7C4DB3', accent: '#C8A7FF', glyph: '<circle cx="11" cy="11" r="4"/><path d="m9 11 1.5 1.5L13 10m1 4 3 3"/>' },
  accounts: { label: 'Coding Agent accounts · 编程账号', color: teal, accent: '#53D8C7', glyph: '<circle cx="12" cy="9" r="2"/><path d="M8 16v-1a4 4 0 0 1 8 0v1"/>' },
  runtime: { label: 'Coding runtimes · 编程执行器', color: '#2762BB', accent: '#8DB9FF', glyph: '<path d="m10 8 6 4-6 4z"/>' },
  configuration: { label: 'Delivery configuration · 交付配置', color: '#A86412', accent: '#F4C575', glyph: '<path d="M8 8v8m8-8v8m-6-5H6m12 2h-4"/>' }
}
const svg = (body, size) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" fill="none">${body}</svg>\n`
const strokes = (body, color, width = 1.7) => `<g stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${body}</g>`
// Original central symbols are expanded into the 24 px canvas; no loop or backdrop.
const glyph = key => `<g transform="translate(-6 -6) scale(1.5)">${definitions[key].glyph}</g>`
const iconSvg = key => key === 'factory'
  ? factoryMark('currentColor').replace('width="256" height="256"', 'width="24" height="24"')
  : svg(strokes(glyph(key), 'currentColor', 1.35), 24)
const portraits = JSON.parse(await readFile(resolve(root, 'assets/branding/avatar-prompts.json'), 'utf8'))
const avatarImages = new Map(), hashes = new Set()
for (const role of portraits.roles) {
  const bytes = await readFile(resolve(root, `assets/branding/avatars/${role.key}.png`))
  if (bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw Error(`Invalid PNG: ${role.key}`)
  const hash = createHash('sha256').update(bytes).digest('hex')
  if (hashes.has(hash)) throw Error(`Each Assistant needs a distinct portrait: ${role.key}`)
  hashes.add(hash)
  avatarImages.set(role.key, { appearance: { kind: 'image', version: 1 }, url: `data:image/png;base64,${bytes.toString('base64')}` })
}
const avatar = key => {
  if (!avatarImages.has(key)) throw Error(`Unknown portrait: ${key}`)
  return avatarImages.get(key)
}
const outputs = new Map()
for (const key of Object.keys(definitions)) {
  outputs.set(`assets/branding/icons/${key}.svg`, iconSvg(key))
}
outputs.set('assets/branding/mark.svg', factoryMark('#132238'))
outputs.set('assets/branding/mark-dark.svg', factoryMark('#F4F7FC'))
outputs.set('assets/branding/mark-mono.svg', factoryMark('currentColor', true))
const markBody = (foreground, id) => factoryMark(foreground, false, id).replace(/<\/?svg[^>]*>/g, '').trim()
outputs.set('assets/branding/mark-preview.svg', `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="440" viewBox="0 0 960 440" fill="none" role="img" aria-label="LoopFactory brand mark on light and dark backgrounds">
  <rect width="480" height="440" fill="#F4F7FC"/><rect x="480" width="480" height="440" fill="#142B38"/>
  <g transform="translate(112 42)">${markBody('#132238', 'light-loop')}</g>
  <g transform="translate(592 42)">${markBody('#F4F7FC', 'dark-loop')}</g>
  <g font-family="system-ui, -apple-system, Segoe UI, sans-serif" text-anchor="middle" font-size="32" font-weight="650">
    <text x="240" y="354" fill="#132238">LoopFactory</text><text x="720" y="354" fill="#F4F7FC">LoopFactory</text>
  </g>
  <g font-family="system-ui, -apple-system, Segoe UI, sans-serif" text-anchor="middle" font-size="14" letter-spacing="2">
    <text x="240" y="391" fill="#526D7A">CODE · REVIEW · ITERATE</text><text x="720" y="391" fill="#94AFBA">CODE · REVIEW · ITERATE</text>
  </g>
</svg>\n`)


// Static modules travel inside each tarball. No dependency between scenario packages.
const titleCatalog = await readFile(resolve(root, 'tools/templates/assistant-title-catalog.ts'), 'utf8')
const packages = {
  loopfactory: ['factory'],
  'coding-runtimes': ['runtime', 'accounts'],
  'coding-project': ['coding', 'coordinator', 'developer', 'verification', 'delivery'],
  'code-review': ['review', 'correctness', 'security', 'findings'],
  'software-delivery': ['delivery', 'coordinator', 'developer', 'verification', 'configuration']
}
const packagePortraits = {
  loopfactory: ['factory'],
  'coding-runtimes': [],
  'coding-project': ['project-delivery', 'file-coordinator', 'package-entry', 'package-developer', 'package-verifier', 'package-delivery'],
  'code-review': ['review-assistant', 'review-correctness', 'review-security', 'review-verifier', 'review-entry'],
  'software-delivery': ['software-coordinator', 'software-developer', 'software-reviewer']
}
for (const [directory, keys] of Object.entries(packages)) {
  if (directory !== 'coding-runtimes') outputs.set(`packages/${directory}/src/assistant-title-catalog.ts`, `// Generated by tools/brand.mjs from tools/templates/assistant-title-catalog.ts.\n${titleCatalog}`)
  const icons = Object.fromEntries(keys.map(key => [key, { type: 'svg', value: iconSvg(key).trim() }]))
  const avatars = Object.fromEntries(packagePortraits[directory].map(key => [key, avatar(key)]))
  outputs.set(`packages/${directory}/src/brand.ts`, `// Generated by tools/brand.mjs from transparent SVG icons and distinct PNG role portraits.\nimport type { IconDefinition, TAvatar } from '@xpert-ai/contracts'\n\nexport const brandIcons = ${JSON.stringify(icons, null, 2)} satisfies Record<string, IconDefinition>\n\nexport const brandAvatars = ${JSON.stringify(avatars, null, 2)} satisfies Record<string, TAvatar>\n`)
}

// The standalone YAML and its marketplace contribution share the same avatar.
const yamlPath = 'packages/code-review/src/code-review-assistant.yaml'
const yaml = await readFile(resolve(root, yamlPath), 'utf8')
const block = `  # brand:start (generated by tools/brand.mjs)\n  avatar: &loopfactoryReviewAvatar\n    appearance: { kind: image, version: 1 }\n    url: ${avatar('review-assistant').url}\n  # brand:end`
if (!/  # brand:start[^]*?  # brand:end/.test(yaml)) throw Error('Missing Code Review brand marker')
outputs.set(yamlPath, yaml.replace(/  # brand:start[^]*?  # brand:end/, block))

// A compact, self-contained banner readable on both GitHub themes.
const bannerCopy = {
  en: {
    title: 'LoopFactory — Coding SOPs on Xpert',
    description: 'Requirements move through coding, verification and review to delivery. Review feedback loops back to coding after an explicit requirement revision.',
    tagline: 'Coding SOPs. Independent evidence. Deliverable software.',
    stages: ['REQUIREMENT', 'CODE', 'VERIFY', 'REVIEW', 'DELIVER'],
    feedback: 'REVIEW FEEDBACK · EXPLICIT REVISION · NEXT ITERATION',
    footer: 'POWERED BY XPERT PROJECT PIPELINE',
    stageFontSize: 12
  },
  'zh-CN': {
    title: 'LoopFactory — 基于 Xpert 的编程标准流程',
    description: '从需求出发，经过编码、验证与审查后交付软件。审查反馈经明确修订后回到编码，进入下一轮迭代。',
    tagline: '编程标准流程 · 独立证据 · 可交付的软件',
    stages: ['需求定义', '编码实现', '独立验证', '代码审查', '软件交付'],
    feedback: '审查反馈 · 明确修订 · 下一轮迭代',
    footer: '基于 Xpert 项目流水线',
    stageFontSize: 15
  }
}
for (const [locale, copy] of Object.entries(bannerCopy)) {
outputs.set(`assets/branding/readme${locale === 'en' ? '' : '.' + locale}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="416" viewBox="0 0 1200 416" role="img" aria-labelledby="title desc">
  <title id="title">${copy.title}</title><desc id="desc">${copy.description}</desc>
  <rect width="1200" height="416" rx="24" fill="${ink}"/>
  <g transform="translate(48 38) scale(0.25)">${factoryMark('#F4F7FC').replace(/<\/?svg[^>]*>/g, '').trim()}</g>
  <g font-family="system-ui, -apple-system, Segoe UI, sans-serif"><text x="126" y="88" font-size="43" font-weight="700" letter-spacing="-1.6" fill="${paper}">LoopFactory</text><text x="50" y="144" font-size="24" fill="#BFCDD3">${copy.tagline}</text>
  <path d="M132 230H1064m-12-7 12 7-12 7" stroke="#526D7A" stroke-width="2" fill="none"/>
  ${['coordinator','developer','verification','review','delivery'].map((key, i) => `<g transform="translate(${64+i*222} 196)"><rect width="178" height="94" rx="12" fill="#203C49"/><g transform="translate(16 18) scale(1.5)">${strokes(glyph(key), definitions[key].accent, 1.35)}</g><text x="17" y="78" fill="#E3ECEF" font-size="${copy.stageFontSize}" letter-spacing="1.5" font-weight="600">${copy.stages[i]}</text></g>`).join('')}
  <path d="M819 290v26a18 18 0 0 1-18 18H393a18 18 0 0 1-18-18v-26m-6 9 6-9 6 9" stroke="#53D8C7" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <text x="597" y="359" text-anchor="middle" fill="#8CDDD2" font-size="12" letter-spacing="1.3">${copy.feedback}</text>
  <text x="50" y="389" fill="#94AFBA" font-size="13" letter-spacing="1.7">${copy.footer}</text></g></svg>\n`)
}
outputs.set('assets/branding/preview.html', `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LoopFactory brand inventory</title><link rel="icon" href="mark.svg" type="image/svg+xml">
<style>
*{box-sizing:border-box}body{margin:0;padding:40px;font:15px/1.5 system-ui,sans-serif;background:${paper};color:${ink}}main{max-width:1200px;margin:auto}h1{margin-bottom:4px;letter-spacing:-1px}h2{margin-top:40px}p{color:#4E6470}.banner{width:100%;display:block;margin-bottom:28px}.grid{display:grid;grid-template-columns:repeat(5,1fr);gap:16px}.card{padding:16px;background:white;border:1px solid #DCE5E8;border-radius:16px}.avatar{width:100%;aspect-ratio:1;object-fit:contain;display:block}.samples{display:flex;align-items:center;gap:16px;min-height:44px;color:${teal}}.samples svg{width:24px;height:24px}.samples .small svg{width:16px;height:16px}.dark{background:${ink};color:#EDF6F8;padding:8px;display:flex;border-radius:8px}.label{margin:12px 0 0;font-size:13px;font-weight:600}code{font-size:11px;color:#647984;overflow-wrap:anywhere}@media(max-width:800px){.grid{grid-template-columns:repeat(2,1fr)}body{padding:20px}}
</style><main><img class="banner" src="readme.svg" alt="LoopFactory Coding SOPs"><img class="banner" src="mark-preview.svg" alt="LoopFactory terminal and infinity brand mark"><h1>One team. Distinct people.</h1><p>15 individual Assistant portraits in the Software Delivery illustration style. Transparent backgrounds throughout.</p><div class="grid">${portraits.roles.map(role => `<section class="card"><img class="avatar" src="avatars/${role.key}.png" alt="${role.label}"><p class="label">${role.label}</p><code>${role.key}</code></section>`).join('')}</div><h2>Icons</h2><p>Product terminal mark + independent role symbols · transparent backgrounds · 24 / 16 px</p><div class="grid">${Object.entries(definitions).map(([key,d]) => `<section class="card"><div class="samples"><span>${iconSvg(key)}</span><span class="small">${iconSvg(key)}</span><span class="dark">${iconSvg(key)}</span></div><p class="label">${d.label}</p><code>${key}</code></section>`).join('')}</div></main></html>\n`)

for (const [relative, content] of outputs) {
  const path = resolve(root, relative)
  if (check) {
    if (await readFile(path, 'utf8').catch(() => null) !== content) throw Error(`Stale brand asset: ${relative}. Run pnpm brand:generate.`)
  } else {
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, content)
  }
}
console.log(`${check ? 'Checked' : 'Generated'} ${outputs.size} LoopFactory brand files.`)
