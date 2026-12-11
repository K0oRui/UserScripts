import { test } from 'node:test'
import assert from 'node:assert/strict'

const parseSelector = selector => {
    const tokens = selector
        .trim()
        .replace(/\s*>\s*/g, ' > ')
        .split(/\s+/)
    const parts = []
    let child = false
    for (const token of tokens) {
        if (token === '>') {
            child = true
            continue
        }
        if (token === ':scope') {
            parts.push({ scope: true, child })
            child = false
            continue
        }
        const part = { child, tag: null, id: null, classes: [] }
        child = false
        for (const match of token.matchAll(/([.#])([\w-]+)|([\w-]+)/g)) {
            if (match[1] === '#') part.id = match[2]
            else if (match[1] === '.') part.classes.push(match[2])
            else part.tag = match[3].toUpperCase()
        }
        parts.push(part)
    }
    return parts
}

const matchesPart = (el, part, scope) => {
    if (part.scope) return el === scope
    if (part.tag && el.tagName !== part.tag) return false
    if (part.id && el.id !== part.id) return false
    return part.classes.every(name => el.classList.contains(name))
}

const matchesSelector = (el, parts, scope) => {
    if (!matchesPart(el, parts[parts.length - 1], scope)) return false
    let node = el.parentElement
    for (let i = parts.length - 1; i > 0; i--) {
        const target = parts[i - 1]
        if (parts[i].child) {
            if (!node || !matchesPart(node, target, scope)) return false
        } else {
            while (node && !matchesPart(node, target, scope)) node = node.parentElement
            if (!node) return false
        }
        node = node.parentElement
    }
    return true
}

class FakeElement {
    constructor(tagName, ownerDocument) {
        this.tagName = tagName.toUpperCase()
        this.ownerDocument = ownerDocument
        this.id = ''
        this.className = ''
        this.textContent = ''
        this.style = {}
        this.children = []
        this.parentElement = null
        this._classes = new Set()
        this._attrs = new Map()
        this._handlers = new Map()
        this._innerHTML = ''
        const classes = this._classes
        this.classList = {
            add: (...names) => names.forEach(name => classes.add(name)),
            remove: (...names) => names.forEach(name => classes.delete(name)),
            contains: name => classes.has(name) || this.className.split(/\s+/).includes(name),
        }
    }

    get innerHTML() {
        return this._innerHTML
    }

    set innerHTML(markup) {
        this._innerHTML = markup
        if (markup.includes('steamdb-emu-tools-btn-label')) {
            const label = this.ownerDocument.createElement('span')
            label.classList.add('steamdb-emu-tools-btn-label')
            this.appendChild(label)
        }
    }

    get nextElementSibling() {
        if (!this.parentElement) return null
        const siblings = this.parentElement.children
        return siblings[siblings.indexOf(this) + 1] ?? null
    }

    get previousElementSibling() {
        if (!this.parentElement) return null
        const siblings = this.parentElement.children
        const index = siblings.indexOf(this)
        return index > 0 ? siblings[index - 1] : null
    }

    appendChild(node) {
        if (node.parentElement) node.parentElement.removeChild(node)
        this.children.push(node)
        node.parentElement = this
        return node
    }

    prepend(node) {
        if (node.parentElement) node.parentElement.removeChild(node)
        this.children.unshift(node)
        node.parentElement = this
        return node
    }

    removeChild(node) {
        const index = this.children.indexOf(node)
        if (index >= 0) this.children.splice(index, 1)
        node.parentElement = null
        return node
    }

    remove() {
        if (this.parentElement) this.parentElement.removeChild(this)
    }

    contains(node) {
        for (let current = node; current; current = current.parentElement) {
            if (current === this) return true
        }
        return false
    }

    closest(selector) {
        const parts = parseSelector(selector)
        for (let current = this; current; current = current.parentElement) {
            if (matchesSelector(current, parts, null)) return current
        }
        return null
    }

    querySelector(selector) {
        return this.querySelectorAll(selector)[0] ?? null
    }

    querySelectorAll(selector) {
        const parts = parseSelector(selector)
        const found = []
        const walk = el => {
            for (const child of el.children) {
                if (matchesSelector(child, parts, this)) found.push(child)
                walk(child)
            }
        }
        walk(this)
        return found
    }

    setAttribute(name, value) {
        this._attrs.set(name, String(value))
    }

    getAttribute(name) {
        return this._attrs.get(name) ?? null
    }

    addEventListener(type, fn) {
        const list = this._handlers.get(type) ?? []
        list.push(fn)
        this._handlers.set(type, list)
    }

    fire(type, event = {}) {
        for (const fn of this._handlers.get(type) ?? []) fn(event)
    }
}

class FakeDocument {
    constructor() {
        this.documentElement = new FakeElement('html', this)
        this.head = new FakeElement('head', this)
        this.body = new FakeElement('body', this)
        this.documentElement.appendChild(this.head)
        this.documentElement.appendChild(this.body)
    }

    createElement(tagName) {
        return new FakeElement(tagName, this)
    }

    querySelector(selector) {
        return this.documentElement.querySelector(selector)
    }

    querySelectorAll(selector) {
        return this.documentElement.querySelectorAll(selector)
    }

    getElementById(id) {
        return this.querySelector(`#${id}`)
    }
}

const DLC_BTN = '#steamdb-emu-tools-dlc-btn'
const LANG_BTN = '#steamdb-emu-tools-lang-btn'
const ACH_BTN = '#steamdb-emu-tools-ach-btn'

const addDlcSection = (doc, parent = doc.body) => {
    const section = doc.createElement('div')
    section.id = 'dlc'
    const heading = doc.createElement('h2')
    heading.textContent = 'Downloadable content'
    section.appendChild(heading)
    section.appendChild(doc.createElement('table'))
    parent.appendChild(section)
    return { section, heading }
}

const addLangSection = doc => {
    const heading = doc.createElement('h2')
    heading.textContent = 'Supported languages'
    doc.body.appendChild(heading)
    doc.body.appendChild(doc.createElement('table'))
    return heading
}

const addAchievementSection = doc => {
    const container = doc.createElement('div')
    container.id = 'js-achievements'
    const header = doc.createElement('div')
    header.className = 'achievements-header'
    const heading = doc.createElement('h2')
    heading.textContent = 'Achievements'
    const group = doc.createElement('div')
    header.appendChild(heading)
    header.appendChild(group)
    container.appendChild(header)
    doc.body.appendChild(container)
    return { container, heading, group }
}

let moduleSeq = 0

const withGlobals = async (doc, run) => {
    const saved = {
        document: globalThis.document,
        MutationObserver: globalThis.MutationObserver,
        setTimeout: globalThis.setTimeout,
        location: globalThis.location,
    }
    const observers = []
    const timers = []
    class FakeObserver {
        constructor(callback) {
            this.callback = callback
            this.disconnected = false
            this.target = null
            observers.push(this)
        }
        observe(target, options) {
            this.target = target
            this.options = options
        }
        disconnect() {
            this.disconnected = true
        }
        fire() {
            if (!this.disconnected) this.callback([])
        }
    }
    globalThis.document = doc
    globalThis.MutationObserver = FakeObserver
    globalThis.location = { hostname: 'steamdb.info', pathname: '/app/730/' }
    globalThis.setTimeout = (fn, ms) => {
        timers.push({ fn, ms })
        return timers.length
    }
    const restore = (key, value) => {
        if (value === undefined) delete globalThis[key]
        else globalThis[key] = value
    }
    try {
        return await run({ observers, timers })
    } finally {
        restore('document', saved.document)
        restore('MutationObserver', saved.MutationObserver)
        restore('setTimeout', saved.setTimeout)
        restore('location', saved.location)
    }
}

const loadEmuTools = async () => {
    await import(`../src/steamdb-emu-tools/main.js?mount-test=${++moduleSeq}`)
}

const captureWarn = () => {
    const messages = []
    const previous = console.warn
    console.warn = (...args) => messages.push(args.join(' '))
    return { messages, restore: () => (console.warn = previous) }
}

test('SteamDB Emu Tools mounts one button per section and a second run adds nothing', async () => {
    const doc = new FakeDocument()
    const dlc = addDlcSection(doc)
    const lang = addLangSection(doc)
    const ach = addAchievementSection(doc)

    await withGlobals(doc, async ({ observers }) => {
        await loadEmuTools()

        const dlcButton = dlc.heading.querySelector(DLC_BTN)
        const langButton = lang.querySelector(LANG_BTN)
        const achButton = ach.group.querySelector(ACH_BTN)
        assert.ok(dlcButton)
        assert.ok(langButton)
        assert.ok(achButton)
        assert.equal(doc.querySelectorAll(DLC_BTN).length, 1)
        assert.equal(doc.querySelectorAll(LANG_BTN).length, 1)
        assert.equal(doc.querySelectorAll(ACH_BTN).length, 1)

        observers[0].fire()
        observers[0].fire()

        assert.equal(doc.querySelectorAll(DLC_BTN).length, 1)
        assert.equal(doc.querySelectorAll(LANG_BTN).length, 1)
        assert.equal(doc.querySelectorAll(ACH_BTN).length, 1)
        assert.equal(dlc.heading.querySelector(DLC_BTN), dlcButton)
        assert.equal(lang.querySelector(LANG_BTN), langButton)
        assert.equal(ach.group.querySelector(ACH_BTN), achButton)
    })
})

test('SteamDB Emu Tools re-mounts into a replaced DLC section', async () => {
    const doc = new FakeDocument()
    const first = addDlcSection(doc)

    await withGlobals(doc, async ({ observers, timers }) => {
        await loadEmuTools()
        assert.ok(first.heading.querySelector(DLC_BTN))

        doc.body.removeChild(first.section)
        const second = addDlcSection(doc)
        observers[0].fire()

        const button = second.heading.querySelector(DLC_BTN)
        assert.ok(button)
        assert.equal(doc.querySelectorAll(DLC_BTN).length, 1)

        timers[0].fn()
        assert.equal(observers[0].disconnected, false)
        doc.body.removeChild(second.section)
        const third = addDlcSection(doc)
        observers[0].fire()
        assert.ok(third.heading.querySelector(DLC_BTN))
        assert.equal(doc.querySelectorAll(DLC_BTN).length, 1)
    })
})

test('SteamDB Emu Tools drops a cloned button instead of stacking a second one', async () => {
    const doc = new FakeDocument()
    const first = addDlcSection(doc)

    await withGlobals(doc, async ({ observers }) => {
        await loadEmuTools()

        doc.body.removeChild(first.section)
        const replacement = addDlcSection(doc)
        const clone = doc.createElement('button')
        clone.id = 'steamdb-emu-tools-dlc-btn'
        replacement.heading.appendChild(clone)
        observers[0].fire()

        const buttons = replacement.heading.querySelectorAll(DLC_BTN)
        assert.equal(buttons.length, 1)
        assert.notEqual(buttons[0], clone)
        assert.equal(clone.parentElement, null)
    })
})

test('SteamDB Emu Tools warns once when no section appears and still mounts one that turns up later', async () => {
    const doc = new FakeDocument()

    await withGlobals(doc, async ({ observers, timers }) => {
        const warn = captureWarn()
        try {
            await loadEmuTools()
            assert.equal(timers.length, 1)
            assert.equal(timers[0].ms, 15_000)

            timers[0].fn()
            assert.equal(warn.messages.length, 1)
            assert.match(warn.messages[0], /no DLC, language or achievement section appeared within 15s/)
            assert.equal(observers[0].disconnected, false)

            const dlc = addDlcSection(doc)
            observers[0].fire()
            assert.ok(dlc.heading.querySelector(DLC_BTN))
        } finally {
            warn.restore()
        }
    })
})

test('SteamDB Emu Tools stays quiet when a section appeared', async () => {
    const doc = new FakeDocument()
    addDlcSection(doc)

    await withGlobals(doc, async ({ timers }) => {
        const warn = captureWarn()
        try {
            await loadEmuTools()
            timers[0].fn()
            assert.deepEqual(warn.messages, [])
        } finally {
            warn.restore()
        }
    })
})

const loadSteamdbHandler = async doc => {
    const { createSteamDBHandler } = await import(`../src/rinlink/sites/steamdb.js?mount-test=${++moduleSeq}`)
    const searches = []
    const handler = createSteamDBHandler({
        search: { searchFor: (...args) => searches.push(args) },
        ui: { createButton: () => doc.createElement('button') },
    })
    return { handler, searches }
}

const addNav = doc => {
    const nav = doc.createElement('nav')
    nav.className = 'app-links'
    doc.body.appendChild(nav)
    return nav
}

test('RINLink SteamDB waits for the nav, then mounts once and searches once', async () => {
    const doc = new FakeDocument()
    const heading = doc.createElement('h1')
    heading.textContent = 'Counter-Strike 2'
    doc.body.appendChild(heading)

    await withGlobals(doc, async ({ observers }) => {
        const { handler, searches } = await loadSteamdbHandler(doc)
        handler.run()

        assert.equal(searches.length, 0)
        assert.equal(doc.querySelector('nav.app-links'), null)

        const nav = addNav(doc)
        observers[0].fire()

        const button = nav.querySelector('button')
        assert.ok(button)
        assert.equal(searches.length, 1)
        assert.equal(searches[0][0], '730')
        assert.equal(searches[0][1], 'Counter-Strike 2')
        assert.equal(searches[0][2], button)

        observers[0].fire()
        assert.equal(searches.length, 1)
        assert.equal(nav.children.length, 1)

        doc.body.removeChild(nav)
        const next = addNav(doc)
        observers[0].fire()
        assert.equal(next.querySelector('button'), button)
        assert.equal(searches.length, 1)
    })
})

test('RINLink SteamDB warns once and stops watching when the nav never appears', async () => {
    const doc = new FakeDocument()

    await withGlobals(doc, async ({ observers, timers }) => {
        const warn = captureWarn()
        try {
            const { handler } = await loadSteamdbHandler(doc)
            handler.run()
            assert.equal(timers.length, 1)
            assert.equal(timers[0].ms, 10_000)

            timers[0].fn()
            assert.equal(warn.messages.length, 1)
            assert.match(warn.messages[0], /nav\.app-links never appeared/)
            assert.equal(observers[0].disconnected, true)
        } finally {
            warn.restore()
        }
    })
})
