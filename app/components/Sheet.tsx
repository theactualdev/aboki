function Holes() {
  return (
    <div className="holes" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => (
        <span key={i} className="hole" />
      ))}
    </div>
  );
}

/** The tear-off calendar sheet with the two pages under it. */
export function Sheet({ children }: { children: React.ReactNode }) {
  return (
    <div className="stack">
      <div className="under under-2" aria-hidden="true" />
      <div className="under under-1" aria-hidden="true" />
      <article className="sheet">
        <Holes />
        <div className="tear" aria-hidden="true" />
        <div className="sheet-body">{children}</div>
      </article>
    </div>
  );
}

export function Footer({ isoDate }: { isoDate?: string }) {
  return (
    <footer className="foot">
      <strong>Data by CoinGecko API</strong>
      <p>
        Street rate: Luno USDT/NGN via CoinGecko, or from Luno’s own API when CoinGecko misses a reading. Official
        rate: CoinGecko’s dollar price in naira at the forex rate. It runs about 1.5% below the CBN’s published rate
        (₦1,397.03 on 14 December), so premiums here read about 1.5 points higher than against the CBN’s. On-chain:
        cNGN on CoinGecko, the Orca cNGN/USDC pool through CoinGecko’s on-chain API, and Solana RPC.
        {isoDate && (
          <>
            {" "}
            Each day keeps its own page, this one at <span className="nowrap">/d/{isoDate}</span>.
          </>
        )}
      </p>
    </footer>
  );
}
