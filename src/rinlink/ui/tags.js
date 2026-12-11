import { CFG } from '../config.js'
import { css, mk } from '../core/dom.js'
import { tagColor } from '../utils.js'

const WRAP_CLASS = 'rin-tags'

export function extractTags(anchor) {
    const text = (anchor.parentElement?.textContent || anchor.textContent) ?? ''
    const seen = new Set()
    return (text.match(/\[[^\]]+\]/g) ?? []).filter(tag => {
        const inner = tag.slice(1, -1).trim()
        if (CFG.TAG_BLACKLIST.test(inner) || seen.has(inner)) return false
        seen.add(inner)
        return true
    })
}

/* The tags sit in a wrapper after the heading. Writing white-space, overflow or
   text-overflow onto the site's own element reflows its layout, so the wrapper
   carries those rules instead and the heading keeps its style untouched. */
export function appendTags(tags, target) {
    if (!tags.length || target.nextElementSibling?.className === WRAP_CLASS) return
    const wrap = mk('span', { className: WRAP_CLASS })
    css(wrap, { whiteSpace: 'normal', overflow: 'visible', textOverflow: 'unset', marginLeft: '5px', fontSize: '0.9em' })
    for (const tag of tags) {
        const span = mk('span', { textContent: tag })
        css(span, { color: tagColor(tag), fontWeight: 'bold', marginLeft: '5px' })
        wrap.appendChild(span)
    }
    target.after(wrap)
}
