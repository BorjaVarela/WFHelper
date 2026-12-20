import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  running: true as boolean | null,
  userData: "",
  scan: vi.fn(),
  pid: vi.fn(),
  get: vi.fn(),
  gate: null as Promise<void> | null,
}));

vi.mock("electron", () => ({
  app: { getPath: () => h.userData, isPackaged: false },
}));
vi.mock("node:https", () => ({ default: { get: h.get }, get: h.get }));
vi.mock("../../services/logger", () => ({
  withScope: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }),
}));
vi.mock("../../services/gameMemoryAuthz", () => ({
  readGameAuthz: h.scan,
  findWarframePid: h.pid,
}));
vi.mock("../../services/gameMemoryWin", () => ({
  readGameAuthzWin: vi.fn(),
  gameMemoryDisabled: () => false,
}));
vi.mock("../../services/eeLogPath", () => ({ resolveEeLogPath: () => null }));
vi.mock("../../services/codexProfile", () => ({
  noteAuthz: vi.fn(),
  noteInventorySnapshot: vi.fn(),
  getKnownAccountId: () => null,
}));
vi.mock("../../services/warframeStatus", () => ({
  getWarframeProcessState: () => h.running,
  isWarframeRunningCached: () => h.running,
}));

type Runner = typeof import("../../services/apiHelperRunner");

const realPlatform = process.platform;
const AUTHZ = `?accountId=${"a".repeat(24)}&nonce=111`;
h.userData = fs.mkdtempSync(path.join(os.tmpdir(), "wfh-refresh-"));
const DIR = path.join(h.userData, "api-helper");
const REQUEST = path.join(DIR, "refresh-request");
const RESULT = path.join(DIR, "refresh-result.json");
const INVENTORY = path.join(DIR, "inventory.json");
let runner: Runner;

/** Every https.get answers 200, optionally after `h.gate` resolves. */
function answerOk(): void {
  h.get.mockImplementation((_url: string, _opts: unknown, cb: (res: EventEmitter) => void) => {
    const res = Object.assign(new EventEmitter(), { statusCode: 200, headers: {} });
    const req = Object.assign(new EventEmitter(), { setTimeout: vi.fn(), destroy: vi.fn() });
    void (h.gate ?? Promise.resolve()).then(() => {
      cb(res);
      res.emit("data", Buffer.from("{}"));
      res.emit("end");
    });
    return req;
  });
}

/** Leave an inventory.json whose mtime is `ageMs` old. */
function seedInventory(ageMs: number): void {
  fs.writeFileSync(INVENTORY, "{}");
  const when = new Date(Date.now() - ageMs);
  fs.utimesSync(INVENTORY, when, when);
}

function readResult(): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(RESULT, "utf8")) as Record<string, unknown>;
}

async function resultFor(requestId: string): Promise<Record<string, unknown>> {
  await vi.waitFor(() => expect(readResult().requestId).toBe(requestId), { timeout: 3000 });
  return readResult();
}

beforeEach(async () => {
  Object.defineProperty(process, "platform", { value: "linux", configurable: true });
  fs.rmSync(DIR, { recursive: true, force: true });
  fs.mkdirSync(DIR, { recursive: true });
  vi.resetModules();
  vi.clearAllMocks();
  h.running = true;
  h.gate = null;
  h.pid.mockReturnValue(100);
  h.scan.mockResolvedValue({ authz: AUTHZ, reason: "ok-3x" });
  answerOk();
  runner = await import("../../services/apiHelperRunner");
});

afterEach(() => {
  runner.stopPolling();
  Object.defineProperty(process, "platform", { value: realPlatform, configurable: true });
});

afterAll(() => {
  fs.rmSync(h.userData, { recursive: true, force: true });
});

describe("on-demand refresh request", () => {
  it("fetches and answers with the same requestId", async () => {
    seedInventory(5 * 60_000);
    runner.startPolling(600_000);
    expect(h.get).not.toHaveBeenCalled();

    fs.writeFileSync(REQUEST, "req-1\n");
    const result = await resultFor("req-1");

    expect(result).toMatchObject({ ok: true, reason: "ok" });
    expect(h.get).toHaveBeenCalled();
    expect(typeof result.finishedAt).toBe("string");
    expect(typeof result.inventoryMtime).toBe("string");
    expect(fs.existsSync(REQUEST)).toBe(false);
  });

  it("answers fresh without calling the API after a recent OK fetch", async () => {
    seedInventory(5 * 60_000);
    runner.startPolling(600_000);
    fs.writeFileSync(REQUEST, "req-a");
    await resultFor("req-a");
    const calls = h.get.mock.calls.length;

    fs.writeFileSync(REQUEST, "req-b");
    const result = await resultFor("req-b");

    expect(result).toMatchObject({ ok: true, reason: "fresh" });
    expect(h.get.mock.calls.length).toBe(calls);
  });

  it("serves a request left on disk from before startup", async () => {
    seedInventory(5 * 60_000);
    fs.writeFileSync(REQUEST, "boot-1");
    runner.startPolling(600_000);
    await expect(resultFor("boot-1")).resolves.toMatchObject({ ok: true });
  });

  it("does not start a second fetch while a run is in flight", async () => {
    let release!: () => void;
    h.gate = new Promise<void>((r) => (release = r));
    seedInventory(60 * 60_000);
    runner.startPolling(600_000);
    await vi.waitFor(() => expect(h.get).toHaveBeenCalled());
    const calls = h.get.mock.calls.length;

    fs.writeFileSync(REQUEST, "req-busy");
    await new Promise((r) => setTimeout(r, 150));
    release();
    const result = await resultFor("req-busy");

    expect(result).toMatchObject({ ok: true });
    expect(h.get.mock.calls.length).toBe(calls);
  });

  it("reports the failure reason when the game is not running", async () => {
    h.running = false;
    seedInventory(5 * 60_000);
    runner.startPolling(600_000);

    fs.writeFileSync(REQUEST, "req-down");
    const result = await resultFor("req-down");

    expect(result).toMatchObject({ ok: false, reason: "game-not-running" });
    expect(h.get).not.toHaveBeenCalled();
  });
});
