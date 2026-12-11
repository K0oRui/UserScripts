const LANG_MAP = {
    english: 'english',
    french: 'french',
    italian: 'italian',
    german: 'german',
    'spanish - spain': 'spanish',
    spanish: 'spanish',
    japanese: 'japanese',
    korean: 'koreana',
    polish: 'polish',
    'portuguese - brazil': 'brazilian',
    'brazilian portuguese': 'brazilian',
    'portuguese - portugal': 'portuguese',
    portuguese: 'portuguese',
    russian: 'russian',
    'simplified chinese': 'schinese',
    'spanish - latin america': 'latam',
    thai: 'thai',
    'traditional chinese': 'tchinese',
    arabic: 'arabic',
    dutch: 'dutch',
    danish: 'danish',
    finnish: 'finnish',
    norwegian: 'norwegian',
    swedish: 'swedish',
    turkish: 'turkish',
    ukrainian: 'ukrainian',
    vietnamese: 'vietnamese',
    indonesian: 'indonesian',
    greek: 'greek',
    czech: 'czech',
    hungarian: 'hungarian',
    romanian: 'romanian',
    catalan: 'catalan',
}

export const normalizeLang = name => {
    const key = (name || '').replace(/\s+/g, ' ').trim().toLowerCase()
    return LANG_MAP[key] ?? null
}

const warnUnknown = name => console.warn(`[SteamDB Emu Tools] unknown language "${name}" left out of the list`)

export const parseLangRows = (root, onUnknown = warnUnknown) => {
    if (!root || typeof root.querySelectorAll !== 'function') return []
    const heading = Array.from(root.querySelectorAll('h2')).find(h => /supported languages/i.test(h.textContent || ''))
    if (!heading) return []
    let table = heading.nextElementSibling
    while (table && table.tagName !== 'TABLE') table = table.nextElementSibling
    if (!table) return []
    const langs = []
    for (const tr of table.querySelectorAll('tbody tr')) {
        const first = tr.querySelector ? tr.querySelector('td') : tr.querySelectorAll?.()[0]
        const name = (first?.textContent || '').replace(/\s+/g, ' ').trim()
        if (!name) continue
        const lang = normalizeLang(name)
        if (lang) langs.push(lang)
        else onUnknown(name)
    }
    return langs
}

export const formatLangGoldberg = langs => langs.join('\n')

export const formatLangStar = formatLangGoldberg
