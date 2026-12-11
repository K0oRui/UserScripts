/**
 * Keeps a mount running for as long as the page lives.
 *
 * `mount` runs once straight away and again after every DOM change, and must be
 * idempotent: report true when its button is in the page, false when the section
 * it needs is missing. `onMissing` runs once, after `timeoutMs`, if no mount ever
 * succeeded. With `keepWatching` false the observer stops at that point.
 */
export function watchMount({ mount, onMissing, keepWatching = true, timeoutMs = 15_000, doc = document, Observer = MutationObserver, setTimer = setTimeout }) {
    let mounted = false
    const run = () => {
        if (mount()) mounted = true
    }

    run()
    const observer = new Observer(run)
    observer.observe(doc.documentElement, { childList: true, subtree: true })
    setTimer(() => {
        if (!mounted) onMissing()
        if (!keepWatching) observer.disconnect()
    }, timeoutMs)

    return observer
}
