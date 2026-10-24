/** Tick events can be consumed once even if a render frame is repeated. */
export class AudioEventLedger {
    private seen = new Set<string>();
    accept(id: string): boolean {
        if (this.seen.has(id))
            return false;
        this.seen.add(id);
        return true;
    }
    reset(): void { this.seen.clear(); }
}
