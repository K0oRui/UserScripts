import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createCsRinOverlay } from '../src/rinlink/sites/csrin-overlay.js'
import { CFG } from '../src/rinlink/config.js'

CFG.LOG_LEVEL = 'none'

const OPEN_KEY = CFG.BYPASS_KEY
const NOW = 1_760_000_000_000

const el = tag => ({
    tagName: tag.toUpperCase(),
    style: {},
    attributes: {},
    children: [],
    setAttribute(name, value) {
        this.attributes[name] = value
    },
    append(...nodes) {
        this.children.push(...nodes)
    },
    appendChild(node) {
        this.children.push(node)
    },
    remove() {
        this.removed = true
    },
})

const makeDocument = () => ({
    cookie: '',
    head: el('head'),
    documentElement: el('html'),
    body: { outerHTML: '<body></body>' },
    createElement: el,
    getElementById: () => null,
})

const makeStorage = initial => {
    const map = new Map(Object.entries(initial ?? {}))
    return {
        map,
        get: (k, d) => (map.has(k) ? map.get(k) : d),
        set: (k, v) => void map.set(k, v),
        delete: k => void map.delete(k),
    }
}

test('a forum link carrying the old query arms nothing without the stored value', () => {
    globalThis.location = { hostname: 'cs.rin.ru', search: '?rin-bypass=1' }
    const doc = makeDocument()
    globalThis.document = doc

    createCsRinOverlay({ storage: makeStorage() }).run()

    assert.equal(doc.documentElement.children.length, 0, 'the overlay must not mount')
    assert.equal(doc.head.children.length, 0, 'the overlay stylesheet must not mount')
})

test('a plain forum page with no stored value stays inert', () => {
    globalThis.location = { hostname: 'cs.rin.ru', search: '' }
    const doc = makeDocument()
    globalThis.document = doc

    createCsRinOverlay({ storage: makeStorage() }).run()

    assert.equal(doc.documentElement.children.length, 0)
})

test('the value the parent writes before opening the tab mounts the overlay', () => {
    mock.timers.enable({ apis: ['setInterval', 'setTimeout'] })
    try {
        globalThis.location = { hostname: 'cs.rin.ru', search: '' }
        const doc = makeDocument()
        globalThis.document = doc

        createCsRinOverlay({ storage: makeStorage({ [OPEN_KEY]: String(NOW) }), now: () => NOW }).run()

        assert.equal(doc.documentElement.children.length, 1)
        assert.equal(doc.documentElement.children[0].id, 'rin-bypass-overlay')
        assert.equal(doc.head.children.length, 1)
        assert.equal(doc.head.children[0].id, 'rin-bypass-style')
    } finally {
        mock.timers.reset()
    }
})

test('a stored value nobody cleared expires instead of arming a later forum visit', () => {
    globalThis.location = { hostname: 'cs.rin.ru', search: '' }
    const doc = makeDocument()
    globalThis.document = doc
    const storage = makeStorage({ [OPEN_KEY]: String(NOW - 61 * 60_000) })

    createCsRinOverlay({ storage, now: () => NOW }).run()

    assert.equal(doc.documentElement.children.length, 0)
    assert.equal(storage.map.has(OPEN_KEY), false, 'the stale value must be dropped')
})
