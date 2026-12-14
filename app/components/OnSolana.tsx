import { bigAmount, naira } from "@/lib/rates/format";
import type { Solana } from "@/lib/rates/solana";

/** Below this depth the pool's price is a quote, not a market. */
const THIN_POOL_USD = 1_000_000;

export function OnSolana({ solana, street }: { solana: Solana | null; street: number }) {
  if (!solana) {
    return (
      <>
        <h2>On Solana today</h2>
        <p className="muted">Solana’s figures didn’t load just now. They refresh every hour.</p>
      </>
    );
  }
  const { usdc, usdt, pool } = solana;
  const total = (usdc ?? 0) + (usdt ?? 0);
  const parts = [usdc !== null && `$${bigAmount(usdc)} of USDC`, usdt !== null && `$${bigAmount(usdt)} of USDT`].filter(
    Boolean,
  );
  return (
    <>
      <h2>On Solana today</h2>
      <p className="prose">
        {total > 0 && (
          <>
            <b>₦{bigAmount(total * street)}</b> in dollar stablecoins: {parts.join(" and ")}.{" "}
          </>
        )}
        {pool && (
          <>
            The on-chain naira rate, from the Orca cNGN/USDC pool, reads <b>{naira(1 / pool.cngnUsd, 0)}</b>.
          </>
        )}
      </p>
      {pool && (
        <p className="muted">
          That pool holds ${bigAmount(pool.reserveUsd)} and traded ${bigAmount(pool.vol24hUsd)} in the last 24 hours
          {pool.reserveUsd < THIN_POOL_USD ? ", so read it as a quote, not a market." : "."}
        </p>
      )}
    </>
  );
}
