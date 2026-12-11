import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRouter } from '../src/rinlink/sites/router.js'
import { CFG } from '../src/rinlink/config.js'

CFG.LOG_LEVEL = 'none'

const handler = (id, runs, matches = true) => ({
    id,
    match: () => matches,
    run: () => runs.push(id),
})

function makeWindow({ path = '/app/620/', hasMount = true } = {}) {
    const listeners = {}
    const win = {
        location: { hostname: 'store.steampowered.com', pathname: path, search: '' },
        document: { querySelector: () => (hasMount ? {} : null) },
        addEventListener(type, fn) {
            ;(listeners[type] ??= []).push(fn)
        },
        history: {
            pushState(_state, _title, url) {
                win.location.pathname = url
            },
            replaceState(_state, _title, url) {
                win.location.pathname = url
            },
        },
    }
    const fire = type => (listeners[type] ?? []).forEach(fn => fn())
    return { win, fire }
}

test('dispatch runs the matching handler once for the current url', () => {
    const runs = []
    const { win, fire } = makeWindow()
    const router = createRouter({ handlers: [handler('Steam', runs), handler('SteamDB', runs, false)], win })

    router.watch()
    router.dispatch()
    fire('popstate')

    assert.deepEqual(runs, ['Steam'], 'a popstate to the same url must not mount a second button')
})

test('a back or forward to another url runs the handler again', () => {
    const runs = []
    const { win, fire } = makeWindow()
    const router = createRouter({ handlers: [handler('Steam', runs)], win })

    router.watch()
    router.dispatch()
    win.location.pathname = '/app/730/'
    fire('popstate')

    assert.deepEqual(runs, ['Steam', 'Steam'])
})

test('a client side route change runs the handler again', () => {
    const runs = []
    const { win } = makeWindow()
    const router = createRouter({ handlers: [handler('Steam', runs)], win })

    router.watch()
    router.dispatch()
    win.history.pushState({}, '', '/app/440/')
    win.history.pushState({}, '', '/app/440/')

    assert.deepEqual(runs, ['Steam', 'Steam'], 'the second push repeats the url and must not mount again')
})

test('a page that matches a site but lacks the mount point is reported, not mounted', () => {
    const runs = []
    const warnings = []
    const { win } = makeWindow({ hasMount: false })
    const originalWarn = console.warn
    CFG.LOG_LEVEL = 'warn'
    console.warn = (...args) => warnings.push(args.join(' '))
    try {
        createRouter({ handlers: [handler('Steam', runs)], mounts: CFG.MOUNT, win }).dispatch()
    } finally {
        console.warn = originalWarn
        CFG.LOG_LEVEL = 'none'
    }

    assert.deepEqual(runs, [])
    assert.ok(
        warnings.some(line => line.includes(CFG.MOUNT.Steam)),
        `no warning naming ${CFG.MOUNT.Steam}: ${warnings.join(' | ')}`,
    )
})

test('every shipped site handler has a mount selector for the router to check', () => {
    for (const id of ['Steam', 'SteamDB', 'PCGamingWiki']) assert.ok(CFG.MOUNT[id], id)
})
