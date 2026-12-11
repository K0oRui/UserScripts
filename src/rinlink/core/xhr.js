import { log } from './logger.js'
import { parseTopics } from './parsing.js'
import { evaluatePage } from './page-state.js'

export function detectBlocked(status, body, signals) {
    return evaluatePage({ status, body, signals }).blocked
}

const RE_LOGIN_REQUIRED = /(?:must|need to|have to) (?:be )?log(?:ged)? ?in|only registered users|log(?:ged)? ?in to (?:search|view|access)/i

export function detectGuest(body) {
    const text = body ?? ''
    if (!text) return false
    if (RE_LOGIN_REQUIRED.test(text)) return true
    return /ucp\.php\?mode=login/i.test(text) && !/ucp\.php\?mode=logout/i.test(text)
}

export function createXhr(cfg) {
    let _active = 0
    const _queue = []

    const start = job => {
        if (job.aborted) {
            drain()
            return
        }
        _active++
        job.started = true

        const done = (blocked, topics, raw, transport = false, guest = false) => {
            if (job.settled) return
            job.settled = true
            _active--
            drain()
            job.callback(blocked, topics, raw, transport, guest)
        }

        const failed = () => done(false, [], '', true)

        try {
            job.handle = GM_xmlhttpRequest({
                method: 'GET',
                url: job.url,
                withCredentials: true,
                timeout: cfg.XHR_TIMEOUT_MS,
                headers: {
                    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'Accept-Language': navigator.language || 'en-US,en;q=0.5',
                    Referer: cfg.BASE_URL,
                    DNT: '1',
                    'Sec-GPC': '1',
                },
                ontimeout() {
                    log.warn('XHR timeout')
                    failed()
                },
                onabort() {
                    failed()
                },
                onload(r) {
                    const raw = r.responseText ?? ''
                    try {
                        const guest = detectGuest(raw)
                        if (detectBlocked(r.status, raw, cfg.BLOCK_SIGNALS)) {
                            done(true, [], raw, false, guest)
                            return
                        }
                        done(false, parseTopics(raw), raw, false, guest)
                    } catch (e) {
                        log.error('Parse error:', e)
                        done(false, [], raw)
                    }
                },
                onerror() {
                    log.warn('Network error')
                    failed()
                },
            })
        } catch (e) {
            log.error('GM_xmlhttpRequest error:', e)
            failed()
        }
    }

    const drain = () => {
        while (_active < cfg.XHR_CONCURRENCY && _queue.length) {
            const job = _queue.shift()
            if (job.aborted) continue
            start(job)
            return
        }
    }

    /* Returns a handle whose abort() drops the request from the queue or stops
       it through GM's own abort. The callback does not run for an aborted
       request: the caller cancelled it and settles its own waiters. */
    const request = (url, callback) => {
        const job = { url, callback, started: false, settled: false, aborted: false, handle: null }
        if (_active >= cfg.XHR_CONCURRENCY) _queue.push(job)
        else start(job)
        return {
            abort() {
                if (job.settled || job.aborted) return
                job.aborted = true
                if (!job.started) return
                job.settled = true
                _active--
                try {
                    job.handle?.abort?.()
                } catch (_) {}
                drain()
            },
        }
    }

    return { request }
}
