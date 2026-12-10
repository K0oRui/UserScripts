import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CFG } from '../src/rinlink/config.js'
import { evaluatePage, parseTokenExpiry } from '../src/rinlink/core/page-state.js'
import { detectBlocked } from '../src/rinlink/core/xhr.js'
import { isReady } from '../src/rinlink/sites/csrin-overlay.js'

const read = name => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')

const INDEX = read('csrin-forum-index.html')
const CHALLENGE = read('csrin-security-check.html')

const NOW = Date.UTC(2026, 11, 10, 12, 0, 0)
const tokenCookie = secondsFromNow => `securitytoken=B_upYYpvNzpIovTqZSvDBw; securitytoken_expiration=${Math.floor(NOW / 1000) + secondsFromNow}`

/* Each page pairs live markup with the cookie jar a browser would hold for it. */
const PAGES = [
    { name: 'clean index, no token cookie', html: INDEX, cookie: '', ready: true },
    { name: 'clean index, token valid for a day', html: INDEX, cookie: tokenCookie(86_400), ready: true },
    { name: 'security check page, no token cookie', html: CHALLENGE, cookie: '', ready: false },
    { name: 'security check page, expired token its own script set', html: CHALLENGE, cookie: tokenCookie(-60), ready: false },
]

const blocked = html => detectBlocked(200, html, CFG.BLOCK_SIGNALS)
const ready = page => isReady({ html: page.html, cookie: page.cookie, now: NOW })

test('isReady and detectBlocked agree on all four cs.rin.ru fixture pages', () => {
    for (const page of PAGES) {
        assert.equal(ready(page), page.ready, `${page.name}: isReady`)
        assert.equal(blocked(page.html), !page.ready, `${page.name}: detectBlocked`)
        assert.equal(ready(page), !blocked(page.html), `${page.name}: the pair disagrees`)
    }
})

test('the live challenge page is refused for its signal, not just for missing markers', () => {
    const verdict = evaluatePage({ body: CHALLENGE, signals: CFG.BLOCK_SIGNALS, now: NOW })
    assert.deepEqual(verdict, { blocked: true, reason: 'signal' })
    assert.equal(evaluatePage({ body: CHALLENGE, signals: [], now: NOW }).reason, 'markers')
})

test('a clean page whose token cookie expired is refused even though its body looks fine', () => {
    const page = { html: INDEX, cookie: tokenCookie(-60) }
    assert.equal(blocked(page.html), false)
    assert.equal(isReady({ ...page, now: NOW }), false)
    assert.equal(evaluatePage({ body: page.html, signals: CFG.BLOCK_SIGNALS, tokenExpiry: parseTokenExpiry(page.cookie), now: NOW }).reason, 'token')
})

test('a token cookie is only read when it holds a timestamp', () => {
    assert.equal(parseTokenExpiry(''), null)
    assert.equal(parseTokenExpiry(undefined), null)
    assert.equal(parseTokenExpiry('securitytoken=abc; securitytoken_expiration='), null)
    assert.equal(parseTokenExpiry('securitytoken_expiration=1796988953'), 1_796_988_953_000)
})

test('the fetcher still treats 401 and 403 as blocked', () => {
    assert.equal(detectBlocked(401, INDEX, CFG.BLOCK_SIGNALS), true)
    assert.equal(detectBlocked(403, INDEX, CFG.BLOCK_SIGNALS), true)
})
