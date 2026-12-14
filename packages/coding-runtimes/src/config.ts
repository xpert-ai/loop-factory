import { z } from 'zod/v3'
import type { JsonSchemaObjectType } from '@xpert-ai/contracts'
export const CONFIG = 'loopfactory_runtimes.config'
export const configSchema = z.object({
  enabled: z.boolean().default(false),
  claudeEnabled: z.boolean().default(false),
  claudeExecutable: z.string().startsWith('/').refine(value => !/[\0\r\n]/.test(value))
    .default('/opt/loopfactory-claude/2.1.223/claude'),
  claudeModel: z.string().max(128).regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/).optional(),
  sandboxProvider: z.string().min(1).max(100).default('nsjail'),
  executable: z.string().min(1).default('/usr/local/bin/codex'),
  model: z.string().min(1).optional(),
  baseUrl: z.string().url().optional(),
  proxyUrl: z.string().url().refine(value => {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password &&
      !url.search && !url.hash && url.pathname === '/'
  }, 'Use an HTTP(S) proxy origin without embedded credentials.').optional(),
  timeoutSeconds: z.number().int().min(30).max(3600).default(600)
}).strict()
export type Config = z.output<typeof configSchema>

export const configForm: JsonSchemaObjectType = { type: 'object', properties: {
  enabled: { type: 'boolean', title: { en_US: 'Enable sandbox runtime', zh_Hans: '启用沙箱执行器', zh_Hant: '啟用沙箱執行器' } },
  claudeEnabled: { type: 'boolean', title: { en_US: 'Enable Claude Code in the sandbox', zh_Hans: '在沙箱中启用 Claude Code', zh_Hant: '在沙箱中啟用 Claude Code' } },
  claudeExecutable: { type: 'string', title: { en_US: 'Claude Code path inside sandbox', zh_Hans: '沙箱内 Claude Code 路径', zh_Hant: '沙箱內 Claude Code 路徑' } },
  claudeModel: { type: 'string', title: { en_US: 'Claude Code model', zh_Hans: 'Claude Code 模型', zh_Hant: 'Claude Code 模型' } },
  sandboxProvider: { type: 'string', title: { en_US: 'Login sandbox provider', zh_Hans: '登录沙箱 Provider', zh_Hant: '登入沙箱提供者' } },
  executable: { type: 'string', title: { en_US: 'Codex path inside sandbox', zh_Hans: '沙箱内 Codex 路径', zh_Hant: '沙箱內 Codex 路徑' } },
  model: { type: 'string', title: { en_US: 'Codex model', zh_Hans: 'Codex 模型', zh_Hant: 'Codex 模型' } },
  baseUrl: { type: 'string', title: { en_US: 'Codex API base URL', zh_Hans: 'Codex API 基础地址', zh_Hant: 'Codex API 基底網址' } },
  proxyUrl: { type: 'string', title: { en_US: 'Sandbox outbound proxy', zh_Hans: '沙箱出站代理', zh_Hant: '沙箱對外連線代理' },
    description: { en_US: 'HTTP(S) proxy reachable inside the sandbox. No embedded credentials.',
      zh_Hans: '填写沙箱内可达的 HTTP(S) 代理地址，不包含账号密码。', zh_Hant: '輸入沙箱可連線的 HTTP(S) 代理伺服器網址，請勿包含帳號密碼。' } },
  timeoutSeconds: { type: 'number', minimum: 30, maximum: 3600,
    title: { en_US: 'Execution timeout in seconds', zh_Hans: '执行超时（秒）', zh_Hant: '執行逾時（秒）' } }
} }

// Inputs are file paths passed as argv, never interpolated into the shell program.
const privateHome = (argument: string) => [
  'set -eu',
  'umask 077',
  // Keep helper aliases outside the CLI temp directory; /run's 4 MiB cannot hold its state DB.
  'private_home=$(mktemp -d /tmp/loopfactory-home.XXXXXX)',
  `export HOME="$private_home" CODEX_HOME="${argument}/codex" TMPDIR="$private_home/tmp"`,
  'mkdir -p "$CODEX_HOME" "$TMPDIR"',
  'printf \'cli_auth_credentials_store = "file"\\n\' > "$CODEX_HOME/config.toml"'
]
export const loginScript = [...privateHome('$2'), 'exec "$1" login --device-auth'].join('\n')
export const codexScript = [...privateHome('$5'),
  'if [ -s "$5/api-key" ]; then export CODEX_API_KEY="$(cat "$5/api-key")"; else test -s "$CODEX_HOME/auth.json"; fi',
  'model=(); if [ -n "$2" ]; then model=(--model "$2"); fi',
  'exec "$1" exec "${model[@]}" --json --dangerously-bypass-approvals-and-sandbox --skip-git-repo-check --output-last-message "$4/last-message.md" "$(cat "$3")"'
].join('\n')

export function proxyEnvironment(config: Config): Record<string, string> {
  return config.proxyUrl ? { HTTP_PROXY: config.proxyUrl, HTTPS_PROXY: config.proxyUrl,
    http_proxy: config.proxyUrl, https_proxy: config.proxyUrl } : {}
}
