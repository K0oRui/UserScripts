import { log } from './logger.js'

const LOCK_TTL = 90_000
const MAX_POLL_MS = 30_000

export function createBypass({ storage, cfg, openTab, xhr }) {
    const releaseLock = () => storage.set('rin:bypass_lock', '0')
    const sendStatus = (msg, done = false, ok = true) => {
        try {
            storage.set('rin:status', JSON.stringify({ message: msg, done, ok, t: Date.now() }))
        } catch (_) {}
    }

    const waitForLock = (url, callback) => {
        const waitStart = Date.now()
        const waiter = setInterval(() => {
            const nowLock = parseInt(storage.get('rin:bypass_lock', '0'), 10)
            const lockReleased = !nowLock || Date.now() - nowLock >= LOCK_TTL
            const waitedTooLong = Date.now() - waitStart >= LOCK_TTL

            if (!lockReleased && !waitedTooLong) return
            clearInterval(waiter)
            log.info(lockReleased ? 'Bypass lock released — retrying XHR.' : 'Gave up waiting — retrying XHR anyway.')
            xhr.request(url, (blocked, topics, _raw, _transport, guest) => {
                if (!blocked) {
                    callback(topics, true, guest)
                    return
                }
                log.warn('Still blocked after waiting for the bypass lock — giving up.')
                callback([], false, false)
            })
        }, cfg.BYPASS_POLL_MS)
    }

    const openBypassTab = (url, callback) => {
        storage.set('rin:bypass_lock', String(Date.now()))
        storage.set(cfg.BYPASS_KEY, String(Date.now()))
        log.info('Opening bypass tab (lock claimed)...')
        const tab = openTab(cfg.BASE_URL, { active: false, insert: true })

        if (!tab) {
            storage.delete(cfg.BYPASS_KEY)
            releaseLock()
            log.warn('GM_openInTab failed.')
            callback([], false, false)
            return
        }

        sendStatus('Waiting for security check...')

        const started = Date.now()
        const maxDelay = Math.max(MAX_POLL_MS, cfg.SEARCH_COOLDOWN_MS)
        let done = false
        let busy = false
        let cleared = false
        let delay = cfg.SEARCH_COOLDOWN_MS
        let nextPollAt = started + delay
        let watch = null

        const stop = () => {
            done = true
            clearInterval(watch)
            storage.delete(cfg.BYPASS_KEY)
            releaseLock()
        }

        const closeTab = ms =>
            setTimeout(() => {
                try {
                    tab.close()
                } catch (_) {}
            }, ms)

        const finish = (ok, topics, guest = false) => {
            if (done) return
            stop()
            if (ok) {
                log.info(`Bypass OK: ${((Date.now() - started) / 1000).toFixed(1)}s, ${topics.length} result(s)`)
                sendStatus('Access verified — closing tab.', true, true)
                closeTab(1000)
                callback(topics, true, guest)
                return
            }
            sendStatus('Verification failed.', true, false)
            callback([], false, false)
        }

        const giveUp = (status, warn) => {
            if (done) return
            stop()
            sendStatus(status, true, false)
            closeTab(3000)
            log.warn(warn)
            callback([], false, false)
        }

        /* The index is cheap and uncached by search flood control; search.php is
           only requested once the index stops looking challenged. */
        const poll = () => {
            busy = true
            xhr.request(cfg.BASE_URL, (blocked, _topics, _raw, transport) => {
                if (done || transport || (blocked && !cleared)) {
                    busy = false
                    return
                }
                xhr.request(url, (stillBlocked, topics, _raw, transport2, guest) => {
                    busy = false
                    if (done || transport2) return
                    if (!stillBlocked) {
                        finish(true, topics, guest)
                        return
                    }
                    log.info('Search still blocked — waiting before the next poll.')
                })
            })
        }

        watch = setInterval(() => {
            if (done) return

            if (tab.closed) {
                stop()
                log.warn('Bypass tab closed')
                callback([], false, false)
                return
            }

            if (Date.now() - started >= cfg.BYPASS_TIMEOUT) {
                giveUp('Timed out.', 'Bypass timed out')
                return
            }

            if (!cleared) {
                const clearedTs = parseInt(storage.get('rin:cleared', ''), 10)
                if (!Number.isNaN(clearedTs) && clearedTs >= started) {
                    cleared = true
                    if (!busy) nextPollAt = 0
                }
            }

            if (busy || Date.now() < nextPollAt) return
            nextPollAt = Date.now() + delay
            delay = Math.min(delay * 2, maxDelay)
            poll()
        }, cfg.BYPASS_POLL_MS)
    }

    const runBypass = (url, callback) => {
        const jitter = Math.floor(Math.random() * 600)
        setTimeout(() => {
            const lock = parseInt(storage.get('rin:bypass_lock', '0'), 10)
            const age = Date.now() - lock

            if (lock && age < LOCK_TTL) {
                log.info(`Bypass lock held by another tab (${Math.round(age / 1000)}s) — waiting...`)
                waitForLock(url, callback)
                return
            }

            openBypassTab(url, callback)
        }, jitter)
    }

    return { run: runBypass }
}
