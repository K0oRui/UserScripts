import { extractAppId } from '../utils.js'
import { log } from '../core/logger.js'
import { watchMount } from '../../_shared/watch-mount.js'

export function createSteamDBHandler({ search, ui }) {
    return {
        id: 'SteamDB',
        match: () => location.hostname.includes('steamdb.info'),
        run() {
            const btn = ui.createButton({ label: 'CS.RIN.RU', className: 'btn' })
            let started = false

            watchMount({
                keepWatching: false,
                timeoutMs: 10_000,
                onMissing: () => log.warn('SteamDB: nav.app-links never appeared; the CS.RIN.RU button was not added'),
                mount: () => {
                    const container = document.querySelector('nav.app-links')
                    if (!container) return false
                    if (!container.contains(btn)) container.prepend(btn)
                    if (!started) {
                        started = true
                        const appId = extractAppId(location.pathname)
                        const name = document.querySelector('h1')?.textContent?.trim()
                        search.searchFor(appId, name, btn, null)
                    }
                    return true
                },
            })
        },
    }
}
