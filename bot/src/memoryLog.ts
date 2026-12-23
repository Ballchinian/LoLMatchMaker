const LOG_INTERVAL_MS = 15 * 60_000;

const toMb = (bytes: number) => Math.round(bytes / 1024 / 1024);

function logMemory(): void {
    const { rss, heapUsed, heapTotal, external } = process.memoryUsage();
    console.log(
        `[memory] rss ${toMb(rss)}MB, heap ${toMb(heapUsed)}/${toMb(heapTotal)}MB, external ${toMb(external)}MB`,
    );
}

export function startMemoryLog(): void {
    logMemory();
    setInterval(logMemory, LOG_INTERVAL_MS);
}
