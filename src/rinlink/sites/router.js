import { log } from '../core/logger.js'

const routeKey = loc => `${loc?.hostname ?? ''}${loc?.pathname ?? ''}${loc?.search ?? ''}`

/* One handler runs per page. A site that changes its route without a reload
   (pushState, back and forward, a hash jump) calls dispatch again, and the URL
   key keeps the same page from mounting twice. */
export function createRouter({ handlers, mounts = {}, win = globalThis }) {
    let lastKey = null

    const dispatch = () => {
        const key = routeKey(win.location)
        if (key === lastKey) return
        lastKey = key
        for (const h of handlers) {
            try {
                if (!h.match()) continue
                const mount = mounts[h.id]
                if (mount && win.document && !win.document.querySelector(mount)) {
                    log.warn(`Handler ${h.id}: page matched but ${mount} is missing`)
                    continue
                }
                log.info(`Handler: ${h.id}`)
                h.run()
                return
            } catch (e) {
                log.error(`Handler ${h.id}:`, e)
            }
        }
    }

    const onRoute = () => dispatch()

    const watch = () => {
        win.addEventListener?.('popstate', onRoute)
        win.addEventListener?.('hashchange', onRoute)
        for (const type of ['pushState', 'replaceState']) {
            const original = win.history?.[type]
            if (typeof original !== 'function' || original.rinWatch) continue
            const wrapped = function (...args) {
                const result = original.apply(this, args)
                dispatch()
                return result
            }
            wrapped.rinWatch = true
            win.history[type] = wrapped
        }
    }

    return { dispatch, watch }
}
