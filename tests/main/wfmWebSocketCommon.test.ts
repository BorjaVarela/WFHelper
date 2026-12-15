import { beforeEach, describe, expect, it, vi } from "vitest";

const wsCtor = vi.hoisted(() => vi.fn());

vi.mock("ws", () => ({
  default: class {
    static OPEN = 1;
    constructor(...args: unknown[]) {
      wsCtor(...args);
    }
  },
}));
vi.mock("electron", () => ({ app: { getVersion: () => "9.9.9" } }));

import { createWfmWebSocket } from "../../services/wfmWebSocketCommon";

describe("createWfmWebSocket", () => {
  beforeEach(() => wsCtor.mockClear());

  it("sends a non-empty User-Agent (Cloudflare 403s the handshake without one)", () => {
    createWfmWebSocket();
    const opts = wsCtor.mock.calls[0]?.[2] as { headers?: Record<string, string> };
    expect(opts.headers?.["User-Agent"]).toBe("WFHelper/9.9.9");
  });
});
