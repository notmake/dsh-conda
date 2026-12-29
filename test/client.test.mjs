import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const here = path.dirname(fileURLToPath(import.meta.url))
const SOURCE = readFileSync(path.join(here, '..', 'client.js'), 'utf8')

function loadPlugin() {
  let spec
  globalThis.window = { __ModuleLoader__: { load(value) { spec = value } } }
  vm.runInThisContext(SOURCE, { filename: 'client.js' })
  assert.equal(spec.id, '@notmake/dsh-conda-env-selector')
  const fakeReactDOM = { createPortal: (node) => node }
  return spec.factory((name) => {
    if (name === 'react') return React
    if (name === 'react-dom') return fakeReactDOM
    throw new Error(`unexpected require: ${name}`)
  })
}

function applyPlugin(plugin) {
  const dictionaries = {}
  const contributions = []
  const registered = []
  const fakeFace = {
    list: async () => ({ ok: true, value: { environments: [], selected: null, effective: null, warnings: [] } }),
    select: async () => ({ ok: true, value: { ok: true, selected: null } }),
    clear: async () => ({ ok: true, value: { ok: true, selected: null } }),
  }
  const ctx = {
    effect(fn) { return fn() },
    locale: {
      register(ns, dicts) { dictionaries[ns] = dicts; return () => {} },
      bind() { return (key) => key },
    },
    inject(deps, callback) {
      if (deps.length === 1 && deps[0] === 'remote') {
        callback({
          remote: { $mount: async (contribution) => { contributions.push(contribution); return () => {} } },
          effect(fn) { return fn() },
        })
        return
      }
      if (deps[0] === 'remote') {
        callback({ remote: { condaEnv: fakeFace }, effect(fn) { return fn() } })
      }
    },
    slots: {
      inject(key, callback) { callback() },
      register(options, component) { registered.push({ options, component }); return () => {} },
    },
  }
  plugin.apply(ctx)
  return { dictionaries, contributions, registered }
}

test('registers bilingual dictionaries, the remote contribution, and the header slot', () => {
  const plugin = loadPlugin()
  assert.deepEqual(plugin.inject, ['slots', 'locale'])
  const { dictionaries, contributions, registered } = applyPlugin(plugin)

  const dict = dictionaries['conda-env-selector']
  assert.ok(dict)
  assert.deepEqual(Object.keys(dict.zh).sort(), Object.keys(dict.en).sort())

  assert.equal(contributions.length, 1)
  const contribution = contributions[0]
  assert.equal(contribution.package, '@notmake/dsh-conda-env-selector')
  assert.deepEqual(contribution.descriptors.map((descriptor) => descriptor.method), ['list', 'select', 'clear'])
  for (const descriptor of contribution.descriptors) {
    assert.equal(descriptor.namespace, 'condaEnv')
    assert.equal(descriptor.service, 'condaEnv')
    assert.equal(descriptor.invocation.kind, 'direct')
    assert.equal(descriptor.parameters.length, 1)
    const parameter = descriptor.parameters[0]
    assert.equal(parameter.name, 'request')
    assert.equal(parameter.wire, 'request')
    assert.equal(parameter.source, 'json')
    assert.equal(parameter.codec.mode, 'strict')
    assert.equal(typeof parameter.codec.create().parse, 'function')
    assert.equal(descriptor.result.mode, 'strict')
    assert.equal(typeof descriptor.result.create, 'function')
  }

  assert.equal(registered.length, 1)
  const { options } = registered[0]
  assert.equal(options.name, 'conversation.session.header.utilities')
  assert.equal(options.id, 'conda-env-selector')
  assert.equal(options.locale, 'conda-env-selector')
  assert.equal(options.label(), 'button.title')
})

test('renders the closed header trigger on first paint', () => {
  const plugin = loadPlugin()
  const { dictionaries, registered } = applyPlugin(plugin)
  const dict = dictionaries['conda-env-selector']
  const t = (key, params) => {
    const text = dict.en[key.replace(/^conda-env-selector:/, '')]
    assert.ok(text, `missing dictionary key: ${key}`)
    return params ? text.replace(/\{(\w+)\}/g, (_, name) => String(params[name])) : text
  }
  const markup = renderToStaticMarkup(React.createElement(registered[0].component, {
    t,
    sessionId: 'session-abc',
  }))
  assert.match(markup, /dsc-trigger/)
  assert.match(markup, /dsc-trigger-label/)
  assert.match(markup, /Conda/)
  assert.match(markup, /aria-haspopup="menu"/)
  assert.doesNotMatch(markup, /role="menu"/)
})
