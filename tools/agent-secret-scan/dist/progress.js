const BAR_MS = 200; // bar redraws at most 5 times a second
const PLAIN_MS = 5000; // plain lines at most every 5 seconds
export class Progress {
    write;
    mode;
    now;
    t0 = 0;
    last = -Infinity;
    drawn = false;
    plainPrinted = false;
    lastDone = -1;
    constructor(write, mode, now = Date.now) {
        this.write = write;
        this.mode = mode;
        this.now = now;
    }
    /** One line before scanning: how much is in scope. */
    start(files, bytes) {
        this.t0 = this.now();
        this.last = this.t0;
        if (this.mode === 'off')
            return;
        const mb = bytes / (1024 * 1024);
        this.write(`Scanning ${files} transcript files (${mb >= 10 ? mb.toFixed(0) : mb.toFixed(1)} MB)...\n`);
    }
    tick(done, total) {
        if (this.mode === 'off' || total <= 0)
            return;
        const t = this.now();
        this.lastDone = done;
        if (this.mode === 'bar') {
            if (t - this.last < BAR_MS && done < total)
                return;
            this.last = t;
            this.draw(done, total, t);
        }
        else if (t - this.last >= PLAIN_MS) {
            this.last = t;
            this.plainPrinted = true;
            this.write(`scanned ${done}/${total} files (${Math.floor((done / total) * 100)}%)\n`);
        }
    }
    draw(done, total, t) {
        const w = 20, n = Math.min(w, Math.floor((done / total) * w));
        this.write(`\r[${'#'.repeat(n)}${'.'.repeat(w - n)}] ${done}/${total} files  ${Math.floor((t - this.t0) / 1000)} s`);
        this.drawn = true;
    }
    /** Clear the bar line so another message can be printed, then the bar redraws on the next tick. */
    interrupt() { if (this.mode === 'bar' && this.drawn) {
        this.write('\r\x1b[K');
        this.last = -Infinity;
    } }
    finish(total) {
        if (this.mode === 'bar' && this.drawn) {
            if (total !== undefined && this.lastDone >= 0)
                this.draw(this.lastDone, total, this.now());
            this.write('\n');
            this.drawn = false;
        }
        void this.plainPrinted;
    }
}
