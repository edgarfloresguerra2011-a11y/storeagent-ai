import Bull from "bull";

const REDIS_URL = process.env.REDIS_URL || "redis://127.0.0.1:6379";

let importQueue = null;
let seoQueue = null;

export function getImportQueue() {
    if (!importQueue) importQueue = new Bull("import-queue", REDIS_URL);
    return importQueue;
}

export function getSeoQueue() {
    if (!seoQueue) seoQueue = new Bull("seo-queue", REDIS_URL);
    return seoQueue;
}

export async function setupQueues() {
    console.log("Setting up queues...");
    // Initialize queues
    getImportQueue();
    getSeoQueue();
}

