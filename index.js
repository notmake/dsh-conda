/**
 * Host half of the Conda environment selector bundle.
 *
 * It discovers Conda environments, keeps one selection per session in a small
 * JSON file under the Harness home, exposes that selection to the web client
 * through a small Typert Remote service, and makes it useful to the model:
 * a `/conda` command, a `conda_env` tool, one runtime-context block per turn,
 * and DSH_CONDA_* shell facts. Shell calls use fresh shells, so the model is
 * told to use `conda run -n <name>` or the reported Python path rather than a
 * non-persistent `conda activate`.
 */
import { execFile } from 'node:child_process'
import { existsSync, readdirSync, promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { principalOf, RemoteError, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'

const SERVICE_KEY = 'condaEnv'
const STATE_FILE_NAME = 'conda-env-selector.json'
const TOOL_NAME = 'conda_env'
const PROMPT_CONTEXT_NAME = 'conda-env-selector:session-environment'
const PROMPT_CONTEXT_ORDER = 130
const MAX_INHERIT_HOPS = 8
const REMOTE_METHOD_DESCRIPTOR = '@deepseek-ai/dsh-typert-protocol/remote-methods'

export const inject = ['commands', 'tools', 'shellEnv', 'sessions']

function resolveDshHome(config) {
  if (typeof config?.dshHome === 'string' && config.dshHome.trim() !== '') return config.dshHome.trim()
  const envHome = process.env.DSH_HOME
  if (typeof envHome === 'string' && envHome.trim() !== '') return envHome.trim()
  return path.join(os.homedir(), '.dsh')
}

function resolveConfig(input = {}) {
  const listTtlMs = Number.isFinite(input.listTtlMs) && input.listTtlMs > 0 ? input.listTtlMs : 60_000
  const probeTimeoutMs = Number.isFinite(input.probeTimeoutMs) && input.probeTimeoutMs > 0 ? input.probeTimeoutMs : 10_000
  const condaCommand = typeof input.condaCommand === 'string' && input.condaCommand.trim() !== ''
    ? input.condaCommand.trim()
    : 'conda'
  return { listTtlMs, probeTimeoutMs, condaCommand, dshHome: resolveDshHome(input) }
}

function resolveHostLocale(ctx) {
  try {
    const settings = ctx.get('settings')
    if (settings === undefined || typeof settings.describe !== 'function') return 'en'
    const descriptors = settings.describe()
    if (!Array.isArray(descriptors)) return 'en'
    const row = descriptors.find((descriptor) => descriptor !== null && typeof descriptor === 'object' && descriptor.ns === 'locale')
    const preference = row !== undefined && row.value !== null && typeof row.value === 'object' ? row.value.preference : undefined
    if (typeof preference === 'string' && preference.toLowerCase().startsWith('zh')) return 'zh'
  } catch {
    // A composition without the settings service uses the English copy.
  }
  return 'en'
}

const HOST_COPY = {
  zh: {
    commandDescription: '选择或查看本会话使用的 Conda 环境',
    commandHint: '[list | use <名称或路径> | clear]',
    help: [
      '/conda — 选择本会话使用的 Conda 环境',
      '  /conda                    查看当前选择与可用环境',
      '  /conda list [过滤词]        列出 Conda 环境',
      '  /conda use <名称或路径>     选择环境（也可直接 /conda <名称>）',
      '  /conda clear              清除本会话的选择',
      '选择只影响当前会话；子代理会继承父会话的选择。',
    ].join('\n'),
    noAgent: 'conda：没有可用的会话。',
    none: '未选择 Conda 环境（使用 DSH 默认环境）。',
    current: (selection) => `当前 Conda 环境：${selection.name}\n  前缀：${selection.prefix}${selection.python ? `\n  Python：${selection.python}` : ''}`,
    inherited: (selection) => `继承自父会话的 Conda 环境：${selection.name}\n  前缀：${selection.prefix}`,
    available: '可用 Conda 环境：',
    noneFound: '未找到 Conda 环境（请确认 DSH 进程可以运行 conda）。',
    notFound: (query) => `未找到 Conda 环境：${query}（可先运行 /conda list）`,
    ambiguous: (query, matches) => `环境名 ${JSON.stringify(query)} 不唯一：${matches.map((match) => match.prefix).join('、')}；请改用绝对路径。`,
    noMatch: (filter) => `没有匹配 ${JSON.stringify(filter)} 的 Conda 环境。`,
    selected: (selection) => `已选择 Conda 环境：${selection.name}\n  前缀：${selection.prefix}`,
    cleared: '已清除本会话的 Conda 环境选择。',
    failure: (message) => `conda: ${message}`,
  },
  en: {
    commandDescription: 'Choose or inspect the Conda environment for this session',
    commandHint: '[list | use <name or prefix> | clear]',
    help: [
      '/conda — choose the Conda environment for this session',
      '  /conda                    show the current selection and available environments',
      '  /conda list [filter]      list Conda environments',
      '  /conda use <name|prefix>  select an environment (or use /conda <name> directly)',
      '  /conda clear              clear this session\'s selection',
      'The selection applies to this session; delegated subagents inherit it from the parent session.',
    ].join('\n'),
    noAgent: 'conda: no session is available.',
    none: 'No Conda environment is selected (the default DSH environment is used).',
    current: (selection) => `Current Conda environment: ${selection.name}\n  prefix: ${selection.prefix}${selection.python ? `\n  python: ${selection.python}` : ''}`,
    inherited: (selection) => `Conda environment inherited from the parent session: ${selection.name}\n  prefix: ${selection.prefix}`,
    available: 'Available Conda environments:',
    noneFound: 'No Conda environments were found (make sure the DSH process can run conda).',
    notFound: (query) => `Conda environment not found: ${query} (try /conda list first)`,
    ambiguous: (query, matches) => `Environment name ${JSON.stringify(query)} is ambiguous: ${matches.map((match) => match.prefix).join(', ')}; use an absolute prefix instead.`,
    noMatch: (filter) => `No Conda environment matches ${JSON.stringify(filter)}.`,
    selected: (selection) => `Selected Conda environment: ${selection.name}\n  prefix: ${selection.prefix}`,
    cleared: 'Cleared this session\'s Conda environment selection.',
    failure: (message) => `conda: ${message}`,
  },
}

function renderEnvironmentList(environments, selected) {
  return environments
    .map((environment) => `  ${environment.name === 'base' ? 'base' : environment.name}${selected !== null && selected.prefix === environment.prefix ? ' *' : ''}  (${environment.prefix})`)
    .join('\n')
}

function renderStatus(copy, own, effective, environments) {
  const lines = []
  if (own !== null) lines.push(copy.current(own))
  else if (effective !== null) lines.push(copy.inherited(effective))
  else lines.push(copy.none)
  if (environments.length > 0) {
    lines.push(copy.available)
    lines.push(renderEnvironmentList(environments, own))
  } else {
    lines.push(copy.noneFound)
  }
  return lines.join('\n')
}

function execFileText(file, args, timeout) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { timeout, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        error.stdout = stdout
        error.stderr = stderr
        reject(error)
        return
      }
      resolve(stdout)
    })
  })
}

function condaCandidates(config) {
  const home = os.homedir()
  const candidates = [
    config.condaCommand,
    process.env.CONDA_EXE,
    path.join(home, 'anaconda3', 'bin', 'conda'),
    path.join(home, 'miniconda3', 'bin', 'conda'),
    path.join(home, 'miniforge3', 'bin', 'conda'),
    '/opt/conda/bin/conda',
  ]
  if (process.platform === 'win32') {
    candidates.push(
      path.join(home, 'anaconda3', 'Scripts', 'conda.exe'),
      path.join(home, 'miniconda3', 'Scripts', 'conda.exe'),
    )
  }
  const seen = new Set()
  return candidates.filter((candidate) => {
    if (typeof candidate !== 'string' || candidate.trim() === '') return false
    const key = candidate.trim()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function environmentName(prefix, allPrefixes) {
  const normalized = path.resolve(prefix)
  for (const other of allPrefixes) {
    if (path.resolve(other).startsWith(`${normalized}${path.sep}envs${path.sep}`)) return 'base'
  }
  const base = path.basename(normalized)
  if (/^(?:anaconda\d*|miniconda\d*|miniforge\d*|mambaforge|conda)$/iu.test(base)
    && existsSync(path.join(normalized, 'conda-meta'))) return 'base'
  return base
}

function pythonForPrefix(prefix) {
  const executable = process.platform === 'win32'
    ? path.join(prefix, 'python.exe')
    : path.join(prefix, 'bin', 'python')
  return existsSync(executable) ? executable : null
}

/** Build the sorted, de-duplicated environment entries from prefixes. */
function buildEnvironments(prefixes) {
  const resolved = []
  const seen = new Set()
  for (const raw of prefixes) {
    if (typeof raw !== 'string') continue
    const trimmed = raw.trim()
    if (trimmed === '') continue
    let prefix
    try {
      prefix = path.resolve(trimmed)
    } catch {
      continue
    }
    if (seen.has(prefix) || !existsSync(prefix)) continue
    seen.add(prefix)
    resolved.push(prefix)
  }
  const environments = resolved.map((prefix) => ({
    name: environmentName(prefix, resolved),
    prefix,
    python: pythonForPrefix(prefix),
  }))
  environments.sort((left, right) => {
    if (left.name === right.name) return left.prefix.localeCompare(right.prefix)
    if (left.name === 'base') return -1
    if (right.name === 'base') return 1
    return left.name.localeCompare(right.name, undefined, { sensitivity: 'base' })
  })
  return environments
}

async function readEnvironmentFiles() {
  const home = os.homedir()
  const files = [
    path.join(home, '.conda', 'environments.txt'),
    path.join(home, '.anaconda', 'environments.txt'),
  ]
  const prefixes = []
  for (const file of files) {
    try {
      const text = await fs.readFile(file, 'utf8')
      for (const line of text.split(/\r?\n/u)) {
        const trimmed = line.trim()
        if (trimmed !== '' && !trimmed.startsWith('#')) prefixes.push(trimmed)
      }
    } catch {
      // The file is optional; another discovery path may still succeed.
    }
  }
  return prefixes
}

function scanCommonRoots() {
  const home = os.homedir()
  const roots = [
    path.join(home, 'anaconda3'),
    path.join(home, 'miniconda3'),
    path.join(home, 'miniforge3'),
    '/opt/conda',
    process.env.CONDA_PREFIX,
  ].filter((root) => typeof root === 'string' && root !== '' && existsSync(root))
  const prefixes = []
  for (const root of roots) {
    prefixes.push(root)
    try {
      for (const entry of readdirSync(path.join(root, 'envs'), { withFileTypes: true })) {
        if (entry.isDirectory()) prefixes.push(path.join(root, 'envs', entry.name))
      }
    } catch {
      // A root without an envs directory still contributes itself.
    }
  }
  return prefixes
}

function createCatalog(config) {
  let cache = null
  let inflight = null

  async function probe() {
    const fromFiles = await readEnvironmentFiles()
    const fileEnvironments = buildEnvironments(fromFiles)
    if (fileEnvironments.length > 0) return { environments: fileEnvironments, warnings: [] }
    const deadline = Date.now() + config.probeTimeoutMs
    for (const executable of condaCandidates(config)) {
      const remaining = deadline - Date.now()
      if (remaining <= 0) break
      try {
        const stdout = await execFileText(executable, ['env', 'list', '--json'], remaining)
        const parsed = JSON.parse(stdout)
        if (parsed !== null && typeof parsed === 'object' && Array.isArray(parsed.envs)) {
          const environments = buildEnvironments(parsed.envs)
          if (environments.length > 0) return { environments, warnings: [] }
        }
      } catch {
        // Try the next candidate command.
      }
    }
    const scanned = buildEnvironments(scanCommonRoots())
    if (scanned.length > 0) return { environments: scanned, warnings: [] }
    return {
      environments: [],
      warnings: ['No Conda installation was found. Check that the DSH process can run conda.'],
    }
  }

  async function get(refresh) {
    if (!refresh && cache !== null && Date.now() - cache.at < config.listTtlMs) return cache.value
    if (inflight === null) {
      inflight = probe()
        .then((value) => {
          cache = { at: Date.now(), value }
          return value
        })
        .finally(() => {
          inflight = null
        })
    }
    return inflight
  }

  return { get }
}

function isSelection(value) {
  return value !== null
    && typeof value === 'object'
    && typeof value.name === 'string' && value.name !== ''
    && typeof value.prefix === 'string' && value.prefix !== ''
    && (value.python === null || typeof value.python === 'string')
}

function createStore(config) {
  const file = path.join(config.dshHome, STATE_FILE_NAME)
  const selections = new Map()
  let writeChain = Promise.resolve()

  async function load() {
    try {
      const parsed = JSON.parse(await fs.readFile(file, 'utf8'))
      if (parsed !== null && typeof parsed === 'object' && parsed.sessions !== null && typeof parsed.sessions === 'object') {
        for (const [sessionId, selection] of Object.entries(parsed.sessions)) {
          if (isSelection(selection)) {
            selections.set(String(sessionId), {
              name: selection.name,
              prefix: selection.prefix,
              python: selection.python ?? null,
            })
          }
        }
      }
    } catch (error) {
      if (error?.code !== 'ENOENT') {
        // A corrupt or unreadable state file starts from an empty selection set.
      }
    }
  }

  function persist() {
    const sessions = {}
    for (const [sessionId, selection] of [...selections.entries()].sort(([left], [right]) => left.localeCompare(right))) {
      sessions[sessionId] = selection
    }
    const body = JSON.stringify({ version: 1, sessions }, null, 2)
    writeChain = writeChain.catch(() => {}).then(async () => {
      await fs.mkdir(path.dirname(file), { recursive: true })
      if (Object.keys(sessions).length === 0) {
        await fs.rm(file, { force: true })
        return
      }
      const temp = `${file}.${process.pid}.${Date.now()}.tmp`
      try {
        await fs.writeFile(temp, body, 'utf8')
        await fs.rename(temp, file)
      } catch (error) {
        await fs.rm(temp, { force: true }).catch(() => {})
        throw error
      }
    })
    return writeChain
  }

  return {
    file,
    load,
    own(sessionId) {
      return selections.get(String(sessionId)) ?? null
    },
    async set(sessionId, selection) {
      selections.set(String(sessionId), selection)
      await persist()
    },
    async clear(sessionId) {
      selections.delete(String(sessionId))
      await persist()
    },
  }
}

function lookupEnvironment(environments, query) {
  const trimmed = String(query ?? '').trim()
  if (trimmed === '') return { error: 'empty' }
  const normalizedQuery = path.isAbsolute(trimmed) ? path.resolve(trimmed).replace(/[\\/]+$/u, '') : null
  const byPrefix = environments.find((environment) => {
    if (environment.prefix === trimmed) return true
    return normalizedQuery !== null && environment.prefix.replace(/[\\/]+$/u, '') === normalizedQuery
  })
  if (byPrefix !== undefined) return { environment: byPrefix }
  const matches = environments.filter((environment) => environment.name === trimmed)
  if (matches.length === 1) return { environment: matches[0] }
  if (matches.length > 1) return { error: 'ambiguous', matches }
  return { error: 'not-found' }
}

function selectionContext(selection) {
  if (selection === null) return ''
  const lines = [
    `Selected Conda environment for this session (user-selected): ${selection.name}.`,
    `- prefix: ${selection.prefix}`,
  ]
  if (typeof selection.python === 'string' && selection.python !== '') {
    lines.push(`- python: ${selection.python}`)
  }
  lines.push(
    `Use this Conda environment for Python and CLI work in this session. Prefer \`conda run -p "${selection.prefix}" <command>\` or the absolute Python path above; every shell call uses a fresh shell, so \`conda activate\` does not persist between commands.`,
  )
  lines.push(
    'The user can change the environment from the Conda control in the conversation header, with `/conda use <name>`, or the `conda_env` tool can list, set, or clear it.',
  )
  return lines.join('\n')
}

function createCommandHandler({ copy: copySource, catalog, store, selectionOfSession, resolveEnvironment }) {
  return async (invocation) => {
    const copy = typeof copySource === 'function' ? copySource() : copySource
    try {
      if (invocation.agent === undefined) return { kind: 'error', text: copy.noAgent }
      const sessionId = invocation.agent.session.header.id
      const raw = typeof invocation.rawInput === 'string' ? invocation.rawInput.trim() : ''
      const tokens = raw.split(/\s+/u).filter((token) => token !== '')
      const first = tokens[0]?.toLowerCase()
      if (first === 'help' || first === '-h' || first === '--help') {
        return { kind: 'success', text: copy.help }
      }
      if (first === 'list' || first === 'ls') {
        const filter = tokens.slice(1).join(' ').toLowerCase()
        const result = await catalog.get(false)
        const filtered = filter === ''
          ? result.environments
          : result.environments.filter((environment) => (
            environment.name.toLowerCase().includes(filter)
            || environment.prefix.toLowerCase().includes(filter)
          ))
        if (filtered.length === 0) {
          return {
            kind: 'success',
            text: result.environments.length === 0 ? copy.noneFound : copy.noMatch(filter),
          }
        }
        return {
          kind: 'success',
          text: `${copy.available}\n${renderEnvironmentList(filtered, store.own(sessionId))}`,
        }
      }
      if (first === 'clear' || first === 'off' || first === 'none') {
        await store.clear(sessionId)
        return { kind: 'success', text: copy.cleared }
      }
      let query = raw
      if (first === 'use' || first === 'set' || first === 'select' || first === 'switch') {
        query = tokens.slice(1).join(' ')
      }
      if (query === '') {
        const result = await catalog.get(false)
        return {
          kind: 'success',
          text: renderStatus(copy, store.own(sessionId), selectionOfSession(sessionId), result.environments),
        }
      }
      const result = await resolveEnvironment(query)
      if (result.error === 'ambiguous') return { kind: 'error', text: copy.ambiguous(query, result.matches) }
      if (result.error !== undefined) return { kind: 'error', text: copy.notFound(query) }
      await store.set(sessionId, result.environment)
      return { kind: 'success', text: copy.selected(result.environment) }
    } catch (error) {
      return {
        kind: 'error',
        text: copy.failure(error instanceof Error ? error.message : String(error)),
      }
    }
  }
}

class CondaEnvService extends TypertRemoteService {
  constructor(ctx, deps) {
    super(ctx, SERVICE_KEY)
    this.deps = deps
  }

  assertCaller(sessionId) {
    const invocation = this.ctx !== undefined ? this.ctx.invocation : undefined
    if (sessionId === undefined || principalOf(invocation) === undefined) return
    throw new RemoteError(
      'conda-env-selector/session-not-bound',
      'sessionId is not bound to a non-owner caller',
      { sessionId },
    )
  }

  async list(request) {
    const sessionId = typeof request?.sessionId === 'string' ? request.sessionId : ''
    if (sessionId === '') return { environments: [], selected: null, warnings: ['sessionId is required'] }
    this.assertCaller(sessionId)
    const catalog = await this.deps.catalog.get(request?.refresh === true)
    const selected = this.deps.store.own(sessionId)
    const effective = this.deps.selectionOfSession(sessionId)
    const warnings = [...catalog.warnings]
    if (selected !== null && !existsSync(selected.prefix)) {
      warnings.push(`The selected Conda environment no longer exists: ${selected.prefix}`)
    }
    return {
      environments: catalog.environments,
      selected,
      effective,
      warnings,
    }
  }

  async select(request) {
    const sessionId = typeof request?.sessionId === 'string' ? request.sessionId : ''
    const prefix = typeof request?.prefix === 'string' ? request.prefix.trim() : ''
    if (sessionId === '') return { ok: false, error: 'missing-session', message: 'sessionId is required' }
    this.assertCaller(sessionId)
    if (prefix === '') return { ok: false, error: 'missing-environment', message: 'prefix is required' }
    let catalog = await this.deps.catalog.get(false)
    let environment = catalog.environments.find((candidate) => candidate.prefix === prefix) ?? null
    if (environment === null) {
      catalog = await this.deps.catalog.get(true)
      environment = catalog.environments.find((candidate) => candidate.prefix === prefix) ?? null
    }
    if (environment === null) {
      return { ok: false, error: 'not-found', message: `Conda environment not found: ${prefix}` }
    }
    await this.deps.store.set(sessionId, environment)
    return { ok: true, selected: environment }
  }

  async clear(request) {
    const sessionId = typeof request?.sessionId === 'string' ? request.sessionId : ''
    if (sessionId === '') return { ok: false, error: 'missing-session', message: 'sessionId is required' }
    this.assertCaller(sessionId)
    await this.deps.store.clear(sessionId)
    return { ok: true, selected: null }
  }
}

// The direct Remote markers a class decorator would have attached. Keeping the
// descriptor explicit avoids a build step for this local bundle while matching
// the shape the Gateway's source-mode discovery reads from `remoteMethods()`.
Object.defineProperty(CondaEnvService.prototype, REMOTE_METHOD_DESCRIPTOR, {
  configurable: true,
  value: {
    version: 1,
    methods: [
      { method: 'list', invocation: { kind: 'direct' } },
      { method: 'select', invocation: { kind: 'direct' } },
      { method: 'clear', invocation: { kind: 'direct' } },
    ],
  },
})

/**
 * Mount the Conda environment service, model tool, command, runtime context,
 * and shell facts. State loads before any contributor is registered so the
 * synchronous shell-fact resolver never observes a half-loaded map.
 */
export async function apply(ctx, config = {}) {
  const resolved = resolveConfig(config)
  const store = createStore(resolved)
  await store.load()
  const catalog = createCatalog(resolved)

  function parentOfSession(sessionId) {
    try {
      return ctx.sessions.get(sessionId)?.header?.parentSession
    } catch {
      return undefined
    }
  }

  function selectionOfSession(sessionId) {
    const own = store.own(sessionId)
    if (own !== null) return existsSync(own.prefix) ? own : null
    let cursor = parentOfSession(sessionId)
    for (let hops = 0; cursor !== undefined && cursor !== null && hops < MAX_INHERIT_HOPS; hops += 1) {
      const inherited = store.own(cursor)
      if (inherited !== null && existsSync(inherited.prefix)) return inherited
      cursor = parentOfSession(cursor)
    }
    return null
  }

  async function resolveEnvironment(query) {
    let catalogValue = await catalog.get(false)
    let result = lookupEnvironment(catalogValue.environments, query)
    if (result.error === 'not-found' || result.error === 'empty') {
      catalogValue = await catalog.get(true)
      result = lookupEnvironment(catalogValue.environments, query)
    }
    return result
  }

  new CondaEnvService(ctx, { catalog, store, selectionOfSession })

  ctx.effect(() => ctx.shellEnv.register({
    name: 'conda-env-selector',
    variables: {
      DSH_CONDA_ENV: { description: 'Name of the Conda environment selected for this session.' },
      DSH_CONDA_PREFIX: { description: 'Install prefix of the Conda environment selected for this session.' },
      DSH_CONDA_PYTHON: { description: 'Absolute Python interpreter path in the selected Conda environment.' },
    },
    resolve(execution) {
      const agent = execution?.agent
      if (agent === undefined) return {}
      const selection = selectionOfSession(agent.session.header.id)
      if (selection === null) return {}
      const values = {
        DSH_CONDA_ENV: selection.name,
        DSH_CONDA_PREFIX: selection.prefix,
      }
      if (typeof selection.python === 'string' && selection.python !== '') values.DSH_CONDA_PYTHON = selection.python
      return values
    },
  }), 'conda-env-selector: shell facts')

  ctx.inject(['systemPrompt'], (promptCtx) => {
    const service = promptCtx.systemPrompt
    if (service === undefined || typeof service.context !== 'function') return
    promptCtx.effect(() => service.context({
      name: PROMPT_CONTEXT_NAME,
      order: PROMPT_CONTEXT_ORDER,
      text: (context) => {
        const agent = context?.agent
        if (agent === undefined) return ''
        return selectionContext(selectionOfSession(agent.session.header.id))
      },
    }), 'conda-env-selector: runtime context')
  })

  const locale = resolveHostLocale(ctx)
  const copy = HOST_COPY[locale]

  ctx.tools.register(defineTool({
    name: TOOL_NAME,
    description: 'Manage the Conda environment selected for this session. action=list lists the host\'s Conda environments; action=get returns this session\'s own selection and the effective selection (which may be inherited from a parent session); action=set selects an environment by name or absolute prefix; action=clear removes this session\'s own selection. The selected environment is restated in this session\'s runtime context and exposed through DSH_CONDA_ENV, DSH_CONDA_PREFIX, and DSH_CONDA_PYTHON in every shell call. Shell calls use fresh shells, so prefer `conda run -p <prefix> <command>` or the reported Python path over `conda activate`.',
    parameters: {
      action: {
        type: 'string',
        required: true,
        enum: ['list', 'get', 'set', 'clear'],
        description: 'Operation to perform.',
      },
      name: {
        type: 'string',
        description: 'Conda environment name or absolute prefix for action=set.',
      },
    },
    output: {
      schema: { type: 'json' },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    async execute(args, exec) {
      if (args.action === 'list') {
        const result = await catalog.get(false)
        return { environments: result.environments, warnings: result.warnings }
      }
      if (exec.agent === undefined) throw new Error('conda_env requires an owning session')
      const sessionId = exec.agent.session.header.id
      if (args.action === 'get') {
        return { selected: store.own(sessionId), effective: selectionOfSession(sessionId) }
      }
      if (args.action === 'set') {
        const target = typeof args.name === 'string' ? args.name : ''
        const result = await resolveEnvironment(target)
        if (result.error === 'ambiguous') {
          throw new Error(`conda_env: environment name ${JSON.stringify(target)} matches multiple prefixes (${result.matches.map((match) => match.prefix).join(', ')}); pass an absolute prefix instead`)
        }
        if (result.error !== undefined) {
          throw new Error(`conda_env: Conda environment not found: ${JSON.stringify(target)}`)
        }
        await store.set(sessionId, result.environment)
        return { selected: result.environment }
      }
      if (args.action === 'clear') {
        await store.clear(sessionId)
        return { selected: null }
      }
      throw new Error(`conda_env: unknown action ${JSON.stringify(args.action)}`)
    },
    presentCall: (args) => ({
      card: 'generic',
      title: 'Conda environment',
      kind: 'other',
      rawInput: args.action === 'set' ? `set ${String(args.name ?? '')}`.trim() : String(args.action),
    }),
  }))

  ctx.effect(() => ctx.commands.register({
    name: 'conda',
    description: copy.commandDescription,
    input: { hint: copy.commandHint },
    handler: createCommandHandler({
      copy: () => HOST_COPY[resolveHostLocale(ctx)],
      catalog,
      store,
      selectionOfSession,
      resolveEnvironment,
    }),
  }), 'conda-env-selector: /conda command')
}

export {
  buildEnvironments, CondaEnvService, createCatalog, createCommandHandler, createStore,
  HOST_COPY, lookupEnvironment, resolveHostLocale, selectionContext,
}
