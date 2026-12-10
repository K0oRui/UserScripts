import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createBypass } from '../src/rinlink/core/bypass.js'
import { CFG } from '../src/rinlink/config.js'

CFG.LOG_LEVEL = 'none'
Math.random = () => 0

const TOPICS = [{ title: 'ok' }]

function make({ lock = '0', cleared = '', tab = null, blocked = false } = {}) {
    const map = new Map([['rin:bypass_lock', lock]])
    if (cleared) map.set('rin:cleared', cleared)
    const storage = {
        get: (k, d) => (map.has(k) ? map.get(k) : d),
        set: (k, v) => void map.set(k, v),
        delete: k => void map.delete(k),
    }
    const opened = { calls: 0 }
    const openTab = () => {
        opened.calls++
        return tab
    }
    const xhr = {
        calls: 0,
        request(url, cb) {
            xhr.calls++
            cb(blocked, blocked ? [] : TOPICS)
        },
    }
    const cfg = { BASE_URL: 'https://cs.rin.ru/forum/', BYPASS_POLL_MS: 5, BYPASS_TIMEOUT: 2000 }
    return { bypass: createBypass({ storage, cfg, openTab, xhr }), storage, map, opened, xhr }
}

const runBypass = b => new Promise(resolve => b.run('https://cs.rin.ru/forum/search.php?keywords=x', resolve))

test('waits for another tab to release the bypass lock, then reads without opening a tab', async () => {
    const h = make({ lock: String(Date.now()) })
    const pending = runBypass(h.bypass)
    setTimeout(() => h.storage.set('rin:bypass_lock', '0'), 30)

    const topics = await pending
    assert.deepEqual(topics, TOPICS)
    assert.equal(h.opened.calls, 0, 'must not open a second bypass tab')
})

test('gives up and releases the lock when the bypass tab closes', async () => {
    const h = make({ tab: { closed: true, close() {} } })
    const topics = await runBypass(h.bypass)

    assert.deepEqual(topics, [])
    assert.equal(h.map.get('rin:bypass_lock'), '0')
})

test('reads the results as soon as the verify tab reports success', async () => {
    const tab = {
        closed: false,
        closedByScript: false,
        close() {
            this.closedByScript = true
        },
    }
    const h = make({ tab, cleared: String(Date.now() + 10_000) })
    const topics = await runBypass(h.bypass)

    assert.deepEqual(topics, TOPICS)
    assert.ok(h.xhr.calls >= 1)
})

const SEARCH_URL = 'https://cs.rin.ru/forum/search.php?keywords=x'

function fakeClock({ cleared = '' } = {}) {
    const map = new Map([['rin:bypass_lock', '0']])
    if (cleared) map.set('rin:cleared', cleared)
    const storage = {
        get: (k, d) => (map.has(k) ? map.get(k) : d),
        set: (k, v) => void map.set(k, v),
        delete: k => void map.delete(k),
    }
    const hits = []
    const xhr = {
        request(url, cb) {
            hits.push({ url, at: Date.now() })
            cb(true, [])
        },
    }
    const cfg = { BASE_URL: 'https://cs.rin.ru/forum/', BYPASS_POLL_MS: 500, BYPASS_TIMEOUT: 60_000, SEARCH_COOLDOWN_MS: 4000 }
    const bypass = createBypass({ storage, cfg, openTab: () => ({ closed: false, close() {} }), xhr })
    return { bypass, cfg, hits }
}

test('polls the forum index, not search.php: 4 requests in the first 60 seconds, doubling from SEARCH_COOLDOWN_MS', () => {
    mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
    const prevRandom = Math.random
    Math.random = () => 0
    try {
        const { bypass, cfg, hits } = fakeClock()
        const start = Date.now()
        let result = null
        bypass.run(SEARCH_URL, (...args) => {
            result = args
        })
        for (let i = 0; i < 700; i++) mock.timers.tick(100)

        const firstMinute = hits.filter(h => h.at - start < 60_000)
        assert.equal(firstMinute.length, 4)
        assert.deepEqual(
            firstMinute.map(h => h.url),
            [cfg.BASE_URL, cfg.BASE_URL, cfg.BASE_URL, cfg.BASE_URL],
        )
        assert.ok(firstMinute[0].at - start >= cfg.SEARCH_COOLDOWN_MS, `first poll after ${firstMinute[0].at - start}ms`)
        const gaps = firstMinute.slice(1).map((h, i) => h.at - firstMinute[i].at)
        assert.deepEqual(gaps, [cfg.SEARCH_COOLDOWN_MS, 2 * cfg.SEARCH_COOLDOWN_MS, 4 * cfg.SEARCH_COOLDOWN_MS])
        assert.deepEqual(result, [[], false, false])
    } finally {
        mock.timers.reset()
        Math.random = prevRandom
    }
})
