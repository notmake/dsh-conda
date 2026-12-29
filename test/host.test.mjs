import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { remoteMethods } from '@deepseek-ai/dsh-typert-protocol'
import {
  buildEnvironments,
  CondaEnvService,
  createCommandHandler,
  createStore,
  HOST_COPY,
  lookupEnvironment,
  resolveHostLocale,
  selectionContext,
} from '../index.js'

function tempDir(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'dsh-conda-selector-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

/** Create a fake Conda root with the given env names and a python stub in each prefix. */
function makeCondaRoot(root, envNames) {
  for (const prefix of [root, ...envNames.map((name) => path.join(root, 'envs', name))]) {
    mkdirSync(path.join(prefix, 'conda-meta'), { recursive: true })
    mkdirSync(path.join(prefix, 'bin'), { recursive: true })
    writeFileSync(path.join(prefix, 'bin', 'python'), '#!/bin/sh\n')
  }
}

test('buildEnvironments names, sorts, deduplicates, and filters prefixes', (t) => {
  const dir = tempDir(t)
  const root = path.join(dir, 'miniconda3')
  makeCondaRoot(root, ['beta', 'alpha'])
  const missing = path.join(dir, 'missing')
  const environments = buildEnvironments([
    path.join(root, 'envs', 'beta'),
    root,
    path.join(root, 'envs', 'alpha'),
    missing,
    path.join(root, 'envs', 'alpha'),
  ])
  assert.deepEqual(environments.map((environment) => environment.name), ['base', 'alpha', 'beta'])
  assert.equal(environments[0].prefix, path.resolve(root))
  assert.ok(environments.every((environment) => environment.python.endsWith(path.join('bin', 'python'))))
  assert.ok(environments.every((environment) => existsSync(environment.python)))
  assert.ok(!environments.some((environment) => environment.prefix === missing))
})

test('lookupEnvironment resolves names and prefixes and reports ambiguity', (t) => {
  const dir = tempDir(t)
  const root = path.join(dir, 'anaconda3')
  makeCondaRoot(root, ['shared'])
  const otherRoot = path.join(dir, 'other-root')
  makeCondaRoot(otherRoot, ['shared'])
  const environments = buildEnvironments([
    path.join(root, 'envs', 'shared'),
    path.join(otherRoot, 'envs', 'shared'),
  ])
  assert.equal(environments.length, 2)
  assert.deepEqual(environments.map((environment) => environment.name), ['shared', 'shared'])
  const ambiguous = lookupEnvironment(environments, 'shared')
  assert.equal(ambiguous.error, 'ambiguous')
  assert.equal(ambiguous.matches.length, 2)
  const byPrefix = lookupEnvironment(environments, environments[1].prefix)
  assert.equal(byPrefix.environment.prefix, environments[1].prefix)
  assert.equal(lookupEnvironment(environments, '').error, 'empty')
  assert.equal(lookupEnvironment(environments, '/does/not/exist').error, 'not-found')
})

test('selectionContext recommends the absolute prefix and reports no selection as empty', () => {
  const selection = {
    name: 'pytorch',
    prefix: '/opt/conda/envs/pytorch',
    python: '/opt/conda/envs/pytorch/bin/python',
  }
  const text = selectionContext(selection)
  assert.match(text, /pytorch/)
  assert.match(text, /- prefix: \/opt\/conda\/envs\/pytorch/)
  assert.match(text, /conda run -p "\/opt\/conda\/envs\/pytorch" <command>/)
  assert.match(text, /DSH_CONDA|conda_env/)
  assert.equal(selectionContext(null), '')
})

test('resolveHostLocale reads the persisted locale preference from settings.describe()', () => {
  const settings = (descriptor) => ({ get: (key) => key === 'settings' ? descriptor : undefined })
  assert.equal(resolveHostLocale({ get: () => undefined }), 'en')
  assert.equal(resolveHostLocale(settings({ describe: () => [{ ns: 'locale', value: { preference: 'zh' } }] })), 'zh')
  assert.equal(resolveHostLocale(settings({ describe: () => [{ ns: 'locale', value: { preference: 'en' } }] })), 'en')
  assert.equal(resolveHostLocale(settings({ describe: () => [{ ns: 'other', value: { preference: 'zh' } }] })), 'en')
  assert.equal(resolveHostLocale(settings({ describe: () => { throw new Error('boom') } })), 'en')
  assert.equal(resolveHostLocale(settings({ get: () => ({ preference: 'zh' }) })), 'en')
})

test('selection store persists per session and removes the file when empty', async (t) => {
  const dir = tempDir(t)
  const selection = { name: 'llm', prefix: '/opt/conda/envs/llm', python: '/opt/conda/envs/llm/bin/python' }
  const store = createStore({ dshHome: dir })
  await store.load()
  assert.equal(store.own('s1'), null)
  await store.set('s1', selection)
  assert.ok(existsSync(store.file))
  const saved = JSON.parse(readFileSync(store.file, 'utf8'))
  assert.deepEqual(saved, { version: 1, sessions: { s1: selection } })

  const reloaded = createStore({ dshHome: dir })
  await reloaded.load()
  assert.deepEqual(reloaded.own('s1'), selection)
  await reloaded.clear('s1')
  assert.equal(existsSync(store.file), false)
})

test('CondaEnvService exposes direct Remote markers and serves list/select/clear', async (t) => {
  const dir = tempDir(t)
  const root = path.join(dir, 'anaconda3')
  makeCondaRoot(root, ['alpha'])
  const environments = buildEnvironments([root, path.join(root, 'envs', 'alpha')])
  const alpha = environments.find((environment) => environment.name === 'alpha')

  const markers = remoteMethods(Object.create(CondaEnvService.prototype))
  assert.deepEqual(markers.map((marker) => marker.method), ['list', 'select', 'clear'])
  assert.ok(markers.every((marker) => marker.invocation.kind === 'direct'))

  const map = new Map()
  const store = {
    own: (sessionId) => map.get(sessionId) ?? null,
    set: async (sessionId, selection) => { map.set(sessionId, selection) },
    clear: async (sessionId) => { map.delete(sessionId) },
  }
  const catalog = { get: async () => ({ environments, warnings: [] }) }
  const service = Object.create(CondaEnvService.prototype)
  service.deps = { catalog, store, selectionOfSession: (sessionId) => map.get(sessionId) ?? null }

  const initial = await service.list({ sessionId: 's1' })
  assert.equal(initial.selected, null)
  assert.equal(initial.effective, null)
  assert.equal(initial.environments.length, 2)

  const selected = await service.select({ sessionId: 's1', prefix: alpha.prefix })
  assert.equal(selected.ok, true)
  assert.equal(selected.selected.name, 'alpha')
  const listed = await service.list({ sessionId: 's1' })
  assert.equal(listed.selected.prefix, alpha.prefix)
  assert.equal(listed.effective.prefix, alpha.prefix)

  const missing = await service.select({ sessionId: 's1', prefix: path.join(dir, 'missing') })
  assert.equal(missing.ok, false)
  assert.equal(missing.error, 'not-found')

  const cleared = await service.clear({ sessionId: 's1' })
  assert.equal(cleared.ok, true)
  assert.equal(map.has('s1'), false)

  const emptySession = await service.list({})
  assert.deepEqual(emptySession.warnings, ['sessionId is required'])
})

test('CondaEnvService warns about a stale selected environment', async (t) => {
  const dir = tempDir(t)
  const root = path.join(dir, 'anaconda3')
  makeCondaRoot(root, [])
  const environments = buildEnvironments([root])
  const stale = { name: 'gone', prefix: path.join(dir, 'missing-env'), python: null }
  const service = Object.create(CondaEnvService.prototype)
  service.deps = {
    catalog: { get: async () => ({ environments, warnings: [] }) },
    store: { own: () => stale },
    selectionOfSession: () => null,
  }
  const listed = await service.list({ sessionId: 's2' })
  assert.equal(listed.selected.prefix, stale.prefix)
  assert.equal(listed.effective, null)
  assert.ok(listed.warnings.some((warning) => warning.includes('no longer exists')))
})

test('createCommandHandler handles status, list, use, shorthand, clear, help, and errors', async (t) => {
  const dir = tempDir(t)
  const root = path.join(dir, 'anaconda3')
  makeCondaRoot(root, ['alpha'])
  const environments = buildEnvironments([root, path.join(root, 'envs', 'alpha')])
  const map = new Map()
  const store = {
    own: (sessionId) => map.get(sessionId) ?? null,
    set: async (sessionId, selection) => { map.set(sessionId, selection) },
    clear: async (sessionId) => { map.delete(sessionId) },
  }
  const catalog = { get: async () => ({ environments, warnings: [] }) }
  const makeHandler = (copy) => createCommandHandler({
    copy,
    catalog,
    store,
    selectionOfSession: (sessionId) => map.get(sessionId) ?? null,
    resolveEnvironment: async (query) => lookupEnvironment(environments, query),
  })
  const handler = makeHandler(() => HOST_COPY.en)
  const invocation = (rawInput, withAgent = true) => ({
    rawInput,
    agent: withAgent ? { session: { header: { id: 's1' } } } : undefined,
  })

  const noAgent = await handler(invocation('', false))
  assert.equal(noAgent.kind, 'error')
  assert.equal(noAgent.text, HOST_COPY.en.noAgent)

  const status = await handler(invocation(''))
  assert.equal(status.kind, 'success')
  assert.match(status.text, /Available Conda environments/)
  assert.match(status.text, /base/)

  const filtered = await handler(invocation('list alpha'))
  assert.equal(filtered.kind, 'success')
  assert.match(filtered.text, /alpha/)
  assert.doesNotMatch(filtered.text, /base/)

  const use = await handler(invocation('use alpha'))
  assert.equal(use.kind, 'success')
  assert.match(use.text, /Selected Conda environment: alpha/)
  assert.equal(map.get('s1').name, 'alpha')

  const clear = await handler(invocation('clear'))
  assert.equal(clear.kind, 'success')
  assert.equal(clear.text, HOST_COPY.en.cleared)
  assert.equal(map.has('s1'), false)

  const shorthand = await handler(invocation('alpha'))
  assert.equal(shorthand.kind, 'success')
  assert.equal(map.get('s1').name, 'alpha')
  await handler(invocation('clear'))

  const notFound = await handler(invocation('bogus'))
  assert.equal(notFound.kind, 'error')
  assert.match(notFound.text, /bogus/)

  const noMatch = await handler(invocation('list zzz'))
  assert.equal(noMatch.kind, 'success')
  assert.match(noMatch.text, /No Conda environment matches/)

  const help = await handler(invocation('help'))
  assert.equal(help.kind, 'success')
  assert.match(help.text, /\/conda/)

  const zh = makeHandler(() => HOST_COPY.zh)
  const zhUse = await zh(invocation('use alpha'))
  assert.equal(zhUse.kind, 'success')
  assert.match(zhUse.text, /已选择 Conda 环境：alpha/)
  const zhStatus = await zh(invocation(''))
  assert.match(zhStatus.text, /当前 Conda 环境：alpha/)
})
