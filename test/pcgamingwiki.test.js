import { test } from 'node:test'
import assert from 'node:assert/strict'
import { steamAppId, createPcgamingwikiHandler } from '../src/rinlink/sites/pcgamingwiki.js'
import { createSearchService } from '../src/rinlink/core/search.js'
import { CFG } from '../src/rinlink/config.js'
import { extractAppId } from '../src/rinlink/utils.js'

CFG.LOG_LEVEL = 'none'
globalThis.location = { hostname: 'www.pcgamingwiki.com' }

const ROWS = 'tr.table-availability-body-row'
const SOURCE = '.table-availability-body-source'
const LINK = 'a[href*="store.steampowered.com/app/"]'
const SIDEBAR = 'https://store.steampowered.com/app/730/'

const cell = (sort, href) => ({
    getAttribute: name => (name === 'data-sort-value' ? sort : null),
    querySelector: sel => (sel === LINK && href?.includes('/app/') ? { href } : null),
})
const row = cell => ({ querySelector: sel => (sel === SOURCE ? cell : null) })

/* A PCGamingWiki article as the browser hands it over: a Steam link to another
   game sits in the page furniture, the article's own Steam row is further down. */
const page = rows => ({
    querySelectorAll: sel => (sel === ROWS ? rows : []),
    querySelector: sel => (sel === 'a[href*="store.steampowered.com"]' ? { href: SIDEBAR } : null),
})

test('the id comes from the article Steam row, not the first Steam link on the page', () => {
    const doc = page([
        row(cell('gog', null)),
        row(cell('steam', 'https://store.steampowered.com/app/620/?utm_source=PCGamingWiki')),
        row(cell('steam', 'https://store.steampowered.com/app/323180/')),
    ])

    assert.equal(extractAppId(doc.querySelector('a[href*="store.steampowered.com"]').href), '730', 'the old selector picks the sidebar game')
    assert.equal(steamAppId(doc), '620')
})

test('an article with no Steam row yields no id, even with a Steam link in the furniture', () => {
    assert.equal(steamAppId(page([row(cell('gog', 'https://www.gog.com/game/portal_2'))])), null)
    assert.equal(steamAppId(page([])), null)
})

test('a Steam row that links a bundle rather than an app yields no id', () => {
    assert.equal(steamAppId(page([row(cell('steam', 'https://store.steampowered.com/bundle/234/Portal_Bundle'))])), null)
})

const fakeDocument = (rows, name = 'Some Game') => ({
    title: `${name} - PCGamingWiki`,
    querySelector(sel) {
        if (sel === '.template-infobox-icons, .infobox-icons') return { appendChild() {} }
        if (sel === '#firstHeading') return { textContent: name }
        if (sel === 'a[href*="store.steampowered.com"]') return { href: SIDEBAR }
        return null
    },
    querySelectorAll: sel => (sel === ROWS ? rows : []),
})

const topicPage = appId => `<html><div class="postbody"><img src="https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg"></div></html>`

const flush = () => new Promise(resolve => setTimeout(resolve, 10))

function runHandler(rows, { name = 'Some Game', pageAppId = 620 } = {}) {
    const mem = new Map()
    const cache = {
        get: id => mem.get(id) ?? null,
        set: (id, data) => void mem.set(id, data),
        clear: id => void mem.delete(id),
    }
    const topic = { textContent: 'Portal 2 [Repack]', href: 'viewtopic.php?t=1', getAttribute: () => 'viewtopic.php?t=1' }
    const xhr = {
        request: (url, cb) => (url.includes('viewtopic.php') ? cb(false, [], topicPage(pageAppId)) : cb(false, [topic])),
    }
    const ui = {
        createButton: () => ({ dataset: {}, setAttribute() {}, title: '' }),
        setPending() {},
        setReady() {},
        setNotFound() {},
        showVerify() {},
        showNotFoundBanner() {},
        appendTags() {},
        extractTags: () => [],
    }
    const search = createSearchService({ cache, xhr, bypass: { run() {} }, cfg: { SEARCH_COOLDOWN_MS: 0 }, ui })
    globalThis.document = fakeDocument(rows, name)

    createPcgamingwikiHandler({ search, ui }).run()
    return { mem, done: flush() }
}

test('a page with no Steam row caches nothing, so another game id is never poisoned', async () => {
    const { mem, done } = runHandler([row(cell('gog', null))])
    await done

    assert.equal(mem.size, 0, `cached ${[...mem.keys()].join(', ')} for an id the article never declared`)
})

test('a page whose Steam row declares an id caches the match under that id', async () => {
    const rows = [row(cell('steam', 'https://store.steampowered.com/app/620/?utm_source=PCGamingWiki'))]
    const { mem, done } = runHandler(rows)
    await done

    assert.deepEqual([...mem.keys()], ['620'])
    assert.equal(mem.get('620').exists, true)
})

test('a topic that carries another app id leaves the page id uncached', async () => {
    const rows = [row(cell('steam', 'https://store.steampowered.com/app/620/?utm_source=PCGamingWiki'))]
    const { mem, done } = runHandler(rows, { name: 'Portal 2', pageAppId: 999 })
    await done

    assert.equal(mem.size, 0, `cached ${[...mem.keys()].join(', ')} for a topic that carries 999`)
})
