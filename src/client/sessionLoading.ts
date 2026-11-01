const work = {
    service: { weight: 15, label: 'route and train' },
    scenery: { weight: 40, label: 'scenery' },
    sound: { weight: 25, label: 'sound' },
    cab: { weight: 15, label: 'cab' },
    ready: { weight: 5, label: 'display' },
};
type LoadingWork = keyof typeof work;

/** Keep unfinished startup work visible, with recovery when a resource stays pending. */
export function mountSessionLoading(root: HTMLElement, retry: () => void) {
    root.insertAdjacentHTML('afterbegin', `<div id="session-loading"><div class="loading-content">
        <p class="loading-title" role="status">Loading route and train…</p>
        <progress id="loading-progress" max="100" value="0" aria-label="Approximate loading progress"></progress>
        <div id="loading-recovery" hidden><p>Taking longer than usual. You can retry loading.</p><button id="retry-loading">Retry loading</button><a href="/">Back to routes</a></div>
    </div></div>`);
    const title = root.querySelector<HTMLElement>('.loading-title')!;
    const progress = root.querySelector<HTMLProgressElement>('#loading-progress')!;
    const recovery = root.querySelector<HTMLElement>('#loading-recovery')!;
    const button = root.querySelector<HTMLButtonElement>('#retry-loading')!;
    button.addEventListener('click', retry);
    const completed = new Set<LoadingWork>();
    const pending = new Set<LoadingWork>(['service']);
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    function update() {
        if (disposed) return;
        const labels = [...pending].map(key => work[key].label);
        title.textContent = labels.length ? `Loading ${labels.join(' and ')}…` : 'Loading…';
        progress.value = [...completed].reduce((sum, key) => sum + work[key].weight, 0);
        progress.setAttribute('aria-valuetext', `${progress.value}% complete${labels.length ? `; waiting for ${labels.join(' and ')}` : ''}`);
        clearTimeout(timer);
        // A slow load may still succeed; keep waiting and let the player choose recovery.
        if (pending.size) timer = setTimeout(() => { recovery.hidden = false; }, 15_000);
    }
    update();
    return {
        begin(...keys: LoadingWork[]) { for (const key of keys) pending.add(key); update(); },
        finish(key: LoadingWork) { completed.add(key); pending.delete(key); update(); },
        dispose() { disposed = true; clearTimeout(timer); button.removeEventListener('click', retry); },
    };
}
