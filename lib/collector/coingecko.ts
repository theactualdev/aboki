type Env = Record<string, string | undefined>;

const PUBLIC_BASE = "https://api.coingecko.com/api/v3";
const PRO_BASE = "https://pro-api.coingecko.com/api/v3";

/**
 * URL and headers for a CoinGecko API path. Server-side only.
 * No COINGECKO_API_KEY → keyless public API (whatever COINGECKO_API_PLAN says).
 * A key with COINGECKO_API_PLAN "demo" → public host with the demo header.
 * A key with any other plan, or none ("pro", "analyst", …) → pro host. A wrong guess then
 * fails loudly (an HTTP error in `errors`) instead of silently going keyless.
 */
export function coingeckoRequest(
  path: string,
  env: Env = process.env,
): { url: string; headers: Record<string, string> } {
  const key = env.COINGECKO_API_KEY?.trim();
  const plan = env.COINGECKO_API_PLAN?.trim().toLowerCase();
  if (!key) return { url: PUBLIC_BASE + path, headers: {} };
  if (plan === "demo") return { url: PUBLIC_BASE + path, headers: { "x-cg-demo-api-key": key } };
  return { url: PRO_BASE + path, headers: { "x-cg-pro-api-key": key } };
}
