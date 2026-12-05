import config from "../config.json" with { type: "json" };
import RateLimiter from "@yiffy/ratelimiter";
import { setTimeout } from "node:timers/promises";

/** used when the rate limit service can't be reached, e621 allows 2/sec (500ms) */
const FALLBACK_INTERVAL_MS = 700;

const limiter = new RateLimiter({ url: (config as { ratelimitURL?: string; }).ratelimitURL ||"http://ratelimit.local", source: "e621-utils" });

export default class RequestQueue {
    private static processing = false;
    private static queue: Array<{ exec(this: void): Promise<unknown>; reject(this: void, reason?: unknown): void; resolve(this: void, value?: unknown): void; }> = [];

    private static async wait() {
        try {
            await limiter.wait("e621.net");
        } catch (err) {
            console.warn("[queue] Rate limit service failed, falling back to local spacing:", err);
            await setTimeout(FALLBACK_INTERVAL_MS);
        }
    }

    private static async run() {
        if (this.processing || this.queue.length === 0) {
            return;
        }

        this.processing = true;
        const entry = this.queue.shift();
        if (entry) {
            await this.wait();
            await entry.exec().then(entry.resolve, entry.reject);
        }
        this.processing = false;
        void this.run();
    }

    static async add<T = unknown>(exec: (this: void) => Promise<T>) {
        return new Promise<T>((resolve, reject) => {
            this.queue.push({ exec, reject, resolve });
            void this.run();
        });
    }
}
