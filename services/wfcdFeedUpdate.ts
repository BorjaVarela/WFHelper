import fs from "node:fs";

import { writeFileAtomicSync } from "./atomicFile";
import {
  getWfcdCategoryOverride,
  preloadWfcdCategory,
  readWfcdVersion,
  setWfcdCategoryOverride,
} from "./bundledGameData";
import { withScope } from "./logger";
import { userDataPath } from "./userDataPath";
import { runWfcdVerifyWorker } from "./wfcdFeedVerify";
import { normalizeErrorMessage } from "../config/shared/errors";
import { withAbortTimeout } from "../config/shared/fetchWithTimeout";
import { asRecord } from "../config/shared/objectValidation";
import { readResponseBytes, readResponseText } from "../config/shared/readResponseText";
import {
  isWfcdFeedCategory,
  WFCD_FEED_CATEGORIES,
  WFCD_FEED_ROW_LIMITS,
  type WfcdFeedCategory,
} from "../config/shared/wfcdCategories";
import {
  compareWfcdVersions,
  isSameWfcdMajor,
  isWfcdVersion,
} from "../config/shared/wfcdRelicRules";

const log = withScope("wfcdFeedUpdate");
const CACHE = "wfcd-feed";
const INDEX_MAX_BYTES = 256 * 1024;
const TIMEOUT_MS = 60_000;
const REFRESH_INTERVAL_MS = 6 * 60 * 60 * 1000;

const API = "https://data.jsdelivr.com/v1/packages/npm/@wfcd/items";
const CDN = "https://cdn.jsdelivr.net/npm/@wfcd/items";
const HEADERS = { Accept: "application/json", "Accept-Encoding": "gzip, deflate, br" };
const RELEASE_AGE_MS = 24 * 60 * 60 * 1000;
const RAW_MAX_BYTES = 32 * 1024 * 1024;

interface FeedIndex {
  version: string | null;
  seenAt: number | null;
  pending: { version: string; seenAt: number } | null;
  categories: Partial<Record<WfcdFeedCategory, { hash: string; count: number }>>;
}

type Listing = Record<WfcdFeedCategory, { hash: string; size: number }>;
let bundledListing: Listing | undefined;
let index: FeedIndex = { version: null, seenAt: null, pending: null, categories: {} };
let running: Promise<void> | null = null;
let timer: NodeJS.Timeout | null = null;
let notify: (() => void) | null = null;
let notifyLive: ((live: boolean) => void) | undefined;

function reportLive(): void {
  try {
    notifyLive?.(index.version !== null);
  } catch (err) {
    log.error("WFCD feed state callback failed:", normalizeErrorMessage(err));
  }
}

function validHash(hash: unknown): hash is string {
  return (
    typeof hash === "string" &&
    /^[A-Za-z0-9+/]{43}=$/.test(hash) &&
    Buffer.from(hash, "base64").toString("base64") === hash
  );
}

function validSeenAt(seenAt: unknown): seenAt is number {
  return typeof seenAt === "number" && Number.isSafeInteger(seenAt) && Math.abs(seenAt) <= 8.64e15;
}

function qualifies(version: unknown): version is string {
  const bundled = readWfcdVersion();
  return (
    isWfcdVersion(version) &&
    isWfcdVersion(bundled) &&
    isSameWfcdMajor(version, bundled) &&
    compareWfcdVersions(version, bundled) > 0
  );
}

function categoryFile(category: WfcdFeedCategory, hash: string): string {
  return userDataPath(CACHE, `${category}.${Buffer.from(hash, "base64").toString("hex")}.json`);
}

function applyOverride(category: WfcdFeedCategory): void {
  const entry = index.categories[category];
  setWfcdCategoryOverride(
    category,
    entry && index.version
      ? {
          file: categoryFile(category, entry.hash),
          version: index.version,
          publishedAt: index.seenAt === null ? null : new Date(index.seenAt).toISOString(),
        }
      : null,
  );
}

function writeIndex(next: FeedIndex): void {
  fs.mkdirSync(userDataPath(CACHE), { recursive: true });
  writeFileAtomicSync(userDataPath(CACHE, "index.json"), JSON.stringify(next));
}

function removeCacheFile(file: string): void {
  try {
    fs.rmSync(file, { force: true });
  } catch (err) {
    log.warn("Cache cleanup failed:", normalizeErrorMessage(err));
  }
}

export function applyCachedWfcdCategories(): void {
  index = { version: null, seenAt: null, pending: null, categories: {} };
  const file = userDataPath(CACHE, "index.json");
  try {
    if (fs.statSync(file).size > INDEX_MAX_BYTES) return;
    const doc = asRecord(JSON.parse(fs.readFileSync(file, "utf8")));
    const entries = asRecord(doc?.categories);
    if (!doc || !entries) throw new Error("Missing WFCD categories");
    const pending = asRecord(doc.pending);
    if (pending && qualifies(pending.version) && validSeenAt(pending.seenAt))
      index.pending = { version: pending.version, seenAt: pending.seenAt };

    const categories: FeedIndex["categories"] = {};
    const files: string[] = [];
    for (const [category, raw] of Object.entries(entries)) {
      if (!isWfcdFeedCategory(category)) continue;
      const { hash, count } = asRecord(raw) ?? {};
      const { min, max } = WFCD_FEED_ROW_LIMITS[category];
      if (
        !validHash(hash) ||
        typeof count !== "number" ||
        !Number.isInteger(count) ||
        count < min ||
        count > max
      )
        throw new Error(`Invalid WFCD entry for ${category}`);
      categories[category] = { hash, count };
      files.push(categoryFile(category, hash));
    }
    // A missing file invalidates the release so it can be fetched again.
    if (
      qualifies(doc.version) &&
      files.every((source) => fs.statSync(source, { throwIfNoEntry: false })?.isFile())
    ) {
      const seenAt = validSeenAt(doc.seenAt) ? doc.seenAt : null;
      index = { ...index, version: doc.version, seenAt, categories };
      WFCD_FEED_CATEGORIES.forEach(applyOverride);
    } else if (doc.version || files.length) {
      writeIndex(index);
      files.forEach(removeCacheFile);
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT")
      log.warn("Could not load WFCD index:", normalizeErrorMessage(err));
  }
}

async function request(url: string, signal: AbortSignal): Promise<Response> {
  const response = await fetch(url, { signal, headers: HEADERS });
  if (response.status !== 200) throw new Error(`${url} HTTP ${response.status}`);
  return response;
}

function metadata(url: string, limit: number) {
  return withAbortTimeout(30_000, async (signal) =>
    asRecord(JSON.parse(await readResponseText(await request(url, signal), limit))),
  );
}

async function listing(version: string): Promise<Listing> {
  const doc = await metadata(`${API}@${version}?structure=flat`, 512 * 1024);
  if (!Array.isArray(doc?.files)) throw new Error("Missing WFCD listing");
  const files = doc.files.map(asRecord);
  const result = {} as Listing;
  for (const category of WFCD_FEED_CATEGORIES) {
    const { hash, size } = files.find((file) => file?.name === `/data/json/${category}.json`) ?? {};
    if (
      !validHash(hash) ||
      typeof size !== "number" ||
      !Number.isInteger(size) ||
      size <= 0 ||
      size > RAW_MAX_BYTES
    )
      throw new Error(`Missing or invalid listing for ${category}`);
    result[category] = { hash, size };
  }
  return result;
}

async function preloadAndNotify(changed: WfcdFeedCategory[]): Promise<void> {
  if (!changed.length) return;
  for (const [i, category] of changed.entries()) {
    if (i) await new Promise<void>((resolve) => setImmediate(resolve));
    preloadWfcdCategory(category);
  }
  try {
    notify?.();
  } catch (err) {
    log.error("Rebuild after WFCD update failed:", normalizeErrorMessage(err));
  }
}

async function refresh(verify: typeof runWfcdVerifyWorker): Promise<void> {
  const bundled = readWfcdVersion();
  if (!isWfcdVersion(bundled)) return;
  const resolved = await metadata(`${API}/resolved?specifier=${bundled.split(".")[0]}`, 16 * 1024);
  const version = resolved?.version;
  if (!qualifies(version) || (index.version && compareWfcdVersions(version, index.version) <= 0))
    return;

  // jsDelivr has no publish time. Persist the first sighting across restarts.
  const now = Date.now();
  if (index.pending?.version !== version) {
    const next = { ...index, pending: { version, seenAt: now } };
    writeIndex(next);
    index = next;
    return;
  }
  if (now - index.pending.seenAt < RELEASE_AGE_MS) return;

  const files = await listing(version);
  if (WFCD_FEED_CATEGORIES.some((category) => !index.categories[category]))
    bundledListing ??= await listing(bundled);

  const next: FeedIndex = { version, seenAt: index.pending.seenAt, pending: null, categories: {} };
  const changed: WfcdFeedCategory[] = [];
  const obsolete: string[] = [];
  const staged: string[] = [];
  const downloaded: string[] = [];
  try {
    for (const category of WFCD_FEED_CATEGORIES) {
      const previous = index.categories[category];
      const { hash, size } = files[category];
      const active = getWfcdCategoryOverride(category);
      if (hash === bundledListing?.[category].hash) {
        if (active) changed.push(category);
      } else if (previous?.hash === hash && active) {
        next.categories[category] = previous;
      } else {
        const file = categoryFile(category, hash);
        const url = `${CDN}@${version}/data/json/${category}.json`;
        const bytes = await withAbortTimeout(TIMEOUT_MS, async (signal) =>
          readResponseBytes(await request(url, signal), size),
        );
        if (previous?.hash !== hash) staged.push(file);
        const result = await verify(bytes, { category, hash, size, file }, TIMEOUT_MS);
        if (!result.ok) throw new Error(`${category}: ${result.reason}`);
        log.info(`${category}: ${size} bytes, ${result.dropped} rows dropped`);
        downloaded.push(category);
        next.categories[category] = { hash, count: result.count };
        changed.push(category);
      }
      if (previous && previous.hash !== next.categories[category]?.hash)
        obsolete.push(categoryFile(category, previous.hash));
    }
    // Retire old files only after the complete index is durable.
    writeIndex(next);
  } catch (err) {
    staged.forEach(removeCacheFile);
    throw err;
  }
  const wasLive = index.version !== null;
  index = next;
  changed.forEach(applyOverride);
  obsolete.forEach(removeCacheFile);
  log.info(`Applied WFCD ${version}, downloaded: ${downloaded.join(", ") || "none"}`);
  if (!wasLive) reportLive();
  await preloadAndNotify(changed);
}

export function startWfcdFeedUpdates(
  onChanged: () => void,
  verify = runWfcdVerifyWorker,
  onLive?: (live: boolean) => void,
): Promise<void> {
  notify = onChanged;
  if (timer) return running ?? Promise.resolve();
  bundledListing = undefined;
  notifyLive = onLive;
  function run(): Promise<void> {
    running ??= refresh(verify)
      .catch((err: unknown) => log.warn("WFCD update failed:", normalizeErrorMessage(err)))
      .finally(() => {
        running = null;
      });
    return running;
  }
  timer = setInterval(() => void run(), REFRESH_INTERVAL_MS);
  timer.unref();
  reportLive();
  return run();
}

export function stopWfcdFeedUpdates(): void {
  if (timer) clearInterval(timer);
  timer = null;
  notify = null;
  notifyLive = undefined;
}
