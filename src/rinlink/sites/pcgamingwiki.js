import { CFG } from '../config.js'
import { extractAppId } from '../utils.js'

const STEAM_ROW = 'tr.table-availability-body-row'
const SOURCE_CELL = '.table-availability-body-source'
const APP_LINK = 'a[href*="store.steampowered.com/app/"]'

/* PCGamingWiki names the article's own Steam release in the availability table:
   the row whose source cell is Steam. Every other store.steampowered.com link on
   the page (sidebar, prose, a bundle, another game) belongs to something else. */
export function steamAppId(doc) {
    for (const row of doc.querySelectorAll(STEAM_ROW)) {
        const cell = row.querySelector(SOURCE_CELL)
        if ((cell?.getAttribute('data-sort-value') ?? '').toLowerCase() !== 'steam') continue
        const id = extractAppId(cell.querySelector(APP_LINK)?.href ?? null)
        if (id) return id
    }
    return null
}

export function createPcgamingwikiHandler({ search, ui }) {
    return {
        id: 'PCGamingWiki',
        match: () => location.hostname.includes('pcgamingwiki.com'),
        run() {
            const container = document.querySelector('.template-infobox-icons, .infobox-icons')
            if (!container) return
            const btn = ui.createButton({
                iconOnly: true,
                style: {
                    display: 'inline-block',
                    width: '24px',
                    height: '24px',
                    margin: '0 0 0 2px',
                    padding: '0 0 0 2px',
                    overflow: 'hidden',
                },
            })
            btn.title = CFG.LABEL
            btn.setAttribute('data-tooltip-text', CFG.LABEL)
            container.appendChild(btn)

            const appId = steamAppId(document)
            const name = document.querySelector('#firstHeading')?.textContent?.trim() || document.title.replace(/ - PCGamingWiki/, '')
            search.searchFor(appId, name, btn, null, { fromPage: true })
        },
    }
}
