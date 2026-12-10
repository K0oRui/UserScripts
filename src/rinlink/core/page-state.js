const PAGE_MARKERS = ['pagecontent', 'wrapcentre']
const RE_TOKEN_EXPIRATION = /(?:^|;\s*)securitytoken_expiration=(\d+)/

export function parseTokenExpiry(cookie) {
    const match = RE_TOKEN_EXPIRATION.exec(cookie ?? '')
    return match ? Number(match[1]) * 1000 : null
}

/* One verdict for a cs.rin.ru page. The fetcher calls it on a response body and
   the bypass tab calls it on the page it is showing, so the two cannot decide
   differently about the same page. A token cookie is only evidence when it is
   present: an absent one leaves the page to the body checks. */
export function evaluatePage({ status = 200, body = '', signals = [], tokenExpiry = null, now = Date.now() }) {
    if (status === 403 || status === 401) return { blocked: true, reason: 'status' }
    const text = body ?? ''
    const lower = text.toLowerCase()
    if (signals.some(s => lower.includes(s.toLowerCase()))) return { blocked: true, reason: 'signal' }
    if (!PAGE_MARKERS.some(marker => text.includes(marker))) return { blocked: true, reason: 'markers' }
    if (tokenExpiry !== null && tokenExpiry <= now) return { blocked: true, reason: 'token' }
    return { blocked: false, reason: 'ok' }
}
