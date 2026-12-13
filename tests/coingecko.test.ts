import { describe, expect, it } from "vitest";
import { coingeckoRequest } from "../lib/collector/coingecko";

describe("coingeckoRequest", () => {
  it("defaults to the keyless public API", () => {
    expect(coingeckoRequest("/ping", {})).toEqual({
      url: "https://api.coingecko.com/api/v3/ping",
      headers: {},
    });
  });

  it("sends the demo key header on the public host", () => {
    expect(
      coingeckoRequest("/ping", { COINGECKO_API_PLAN: "demo", COINGECKO_API_KEY: "k" }),
    ).toEqual({
      url: "https://api.coingecko.com/api/v3/ping",
      headers: { "x-cg-demo-api-key": "k" },
    });
  });

  it("uses the pro host and header for paid plans", () => {
    expect(
      coingeckoRequest("/ping", { COINGECKO_API_PLAN: "pro", COINGECKO_API_KEY: "k" }),
    ).toEqual({
      url: "https://pro-api.coingecko.com/api/v3/ping",
      headers: { "x-cg-pro-api-key": "k" },
    });
  });

  it("treats a key with no plan as a paid (pro) key rather than dropping it", () => {
    expect(coingeckoRequest("/ping", { COINGECKO_API_KEY: "k" })).toEqual({
      url: "https://pro-api.coingecko.com/api/v3/ping",
      headers: { "x-cg-pro-api-key": "k" },
    });
  });

  it("treats paid plan names like 'analyst' as pro", () => {
    expect(
      coingeckoRequest("/ping", { COINGECKO_API_PLAN: "Analyst", COINGECKO_API_KEY: "k" }),
    ).toEqual({
      url: "https://pro-api.coingecko.com/api/v3/ping",
      headers: { "x-cg-pro-api-key": "k" },
    });
  });

  it("falls back to keyless public when a plan is set without a key", () => {
    expect(coingeckoRequest("/ping", { COINGECKO_API_PLAN: "pro" })).toEqual({
      url: "https://api.coingecko.com/api/v3/ping",
      headers: {},
    });
  });
});
