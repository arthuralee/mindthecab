/** Scheduling is independent of railway logic. Only presentation is gated. */
export interface DeliveryChunk { id: string; startMeters: number; endMeters: number; resourceId: string }
export interface DeliveryAsset { dispose(): void }
export class ContentDelivery {
    readonly resident = new Map<string, DeliveryAsset>();
    readonly errors = new Map<string, string>();
    readonly requested: string[] = [];
    private active = new Map<string, AbortController>();
    private desired = new Set<string>();
    private queue: DeliveryChunk[] = [];
    private disposed = false;
    waits = 0;
    requestCount = 0;
    position: number | null = null;
    ready = false;
    cancellations = 0;
    constructor(readonly chunks: DeliveryChunk[], private load: (chunk: DeliveryChunk, signal: AbortSignal) => Promise<DeliveryAsset>, readonly concurrency = 1) {}
    update(position: number, speed: number) {
        this.position = position;
        const current = this.chunks.find(c => position >= c.startMeters && position < c.endMeters);
        if (!current) { this.ready=false; this.desired.clear(); this.queue=[]; for(const controller of this.active.values())controller.abort(); for(const asset of this.resident.values())asset.dispose(); this.resident.clear(); return false; }
        const direction = speed < 0 ? -1 : 1;
        // Camera visibility plus a bounded eight-second preparation window.
        const horizon = Math.min(220, Math.max(120, Math.abs(speed) * 8));
        const low = position - (direction < 0 ? horizon : 30), high = position + (direction > 0 ? horizon : 30);
        const wanted = this.chunks.filter(c => c === current || c.endMeters > low && c.startMeters < high);
        this.desired = new Set(wanted.map(c => c.id));
        for (const [id, controller] of this.active) if (!this.desired.has(id)) { controller.abort(); this.cancellations++; }
        for (const [id, asset] of this.resident) if (!this.desired.has(id)) { asset.dispose(); this.resident.delete(id); }
        this.queue = wanted.sort((a,b) => Number(b === current) - Number(a === current)).filter(c => !this.resident.has(c.id) && !this.active.has(c.id) && !this.errors.has(c.id));
        this.pump();
        const visibleLow = position - (direction < 0 ? 105 : 3), visibleHigh = position + (direction > 0 ? 105 : 3);
        const ready = this.chunks.filter(c => c === current || c.endMeters > visibleLow && c.startMeters < visibleHigh).every(c => this.resident.has(c.id));
        if (!ready) this.waits++;
        this.ready=ready; return ready;
    }
    retry() { this.errors.clear(); }
    private pump() {
        if (this.disposed) return;
        while (this.active.size < this.concurrency && this.queue.length) {
            const chunk = this.queue.shift()!;
            const controller = new AbortController();
            this.active.set(chunk.id, controller); this.requested.push(chunk.id); this.requestCount++; if (this.requested.length > 128) this.requested.shift();
            void this.load(chunk, controller.signal).then(asset => {
                if (controller.signal.aborted || !this.desired.has(chunk.id) || this.disposed) asset.dispose();
                else this.resident.set(chunk.id, asset);
            }).catch(error => { if (!controller.signal.aborted) this.errors.set(chunk.id, String(error)); }).finally(() => { this.active.delete(chunk.id); this.pump(); });
        }
    }
    resources() { return { position: this.position, ready: this.ready, resident: [...this.resident.keys()], requested: this.requested.slice(), requestCount: this.requestCount, pending: [...this.active.keys()], errors: Object.fromEntries(this.errors), waits: this.waits, cancellations: this.cancellations }; }
    dispose() { this.disposed = true; for (const c of this.active.values()) c.abort(); for (const a of this.resident.values()) a.dispose(); this.resident.clear(); }
}
