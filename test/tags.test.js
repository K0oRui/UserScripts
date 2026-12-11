import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appendTags } from '../src/rinlink/ui/tags.js'
import { CFG } from '../src/rinlink/config.js'
import { tagColor } from '../src/rinlink/utils.js'

CFG.LOG_LEVEL = 'none'

globalThis.document = {
    createElement: tag => ({
        tagName: tag.toUpperCase(),
        style: {},
        children: [],
        className: '',
        textContent: '',
        appendChild(node) {
            this.children.push(node)
        },
    }),
}

const makeHeading = () => ({
    style: {},
    dataset: {},
    attributes: {},
    nextElementSibling: null,
    setAttribute(name, value) {
        this.attributes[name] = value
    },
    getAttribute(name) {
        return this.attributes[name] ?? null
    },
    after(node) {
        this.nextElementSibling = node
    },
})

test('tags go in a wrapper beside the heading and leave the heading alone', () => {
    const heading = makeHeading()
    appendTags(['[Crack]', '[Online]'], heading)

    assert.deepEqual(heading.style, {}, 'the heading style must not be written')
    assert.deepEqual(heading.dataset, {}, 'the heading dataset must not be written')
    assert.deepEqual(heading.attributes, {}, 'the heading attributes must not be written')

    const wrap = heading.nextElementSibling
    assert.equal(wrap.className, 'rin-tags')
    assert.equal(wrap.style.whiteSpace, 'normal')
    assert.equal(wrap.style.overflow, 'visible')
    assert.equal(wrap.style.textOverflow, 'unset')
    assert.deepEqual(
        wrap.children.map(c => c.textContent),
        ['[Crack]', '[Online]'],
    )
    assert.equal(wrap.children[0].style.color, tagColor('[Crack]'))
    assert.equal(wrap.children[1].style.color, tagColor('[Online]'))
})

test('a heading that clips its own text keeps its rule', () => {
    const heading = makeHeading()
    heading.style.whiteSpace = 'nowrap'
    heading.style.overflow = 'hidden'
    heading.style.textOverflow = 'ellipsis'

    appendTags(['[Crack]'], heading)

    assert.deepEqual(heading.style, { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' })
})

test('a second call for the same heading does not stack wrappers or duplicate tags', () => {
    const heading = makeHeading()
    appendTags(['[Crack]'], heading)
    const wrap = heading.nextElementSibling
    appendTags(['[Crack]'], heading)

    assert.equal(heading.nextElementSibling, wrap)
    assert.equal(wrap.children.length, 1)
})

test('no tags, no wrapper', () => {
    const heading = makeHeading()
    appendTags([], heading)
    assert.equal(heading.nextElementSibling, null)
})
