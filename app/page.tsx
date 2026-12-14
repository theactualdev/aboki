import { buildViews } from "@/lib/chart/views";
import { watParts } from "@/lib/rates/format";
import { naira, pct } from "@/lib/rates/format";
import { loadCngn, loadRates, loadSolana } from "@/lib/rates/load";
import { Converter } from "./components/Converter";
import { DateBlock, Hero } from "./components/Hero";
import { OnSolana } from "./components/OnSolana";
import { PremiumChart } from "./components/PremiumChart";
import { ShareToday } from "./components/ShareToday";
import { UpdatedAgo } from "./components/UpdatedAgo";

function Holes() {
  return (
    <div className="holes" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => (
        <span key={i} className="hole" />
      ))}
    </div>
  );
}

function Sheet({ children }: { children: React.ReactNode }) {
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

function Footer({ isoDate }: { isoDate?: string }) {
  return (
    <footer className="foot">
      <strong>Data by CoinGecko API</strong>
      <p>
        Street rate: Luno USDT/NGN via CoinGecko. Official rate: CoinGecko’s dollar price in naira at the forex
        rate. On-chain: cNGN on CoinGecko, the Orca cNGN/USDC pool on GeckoTerminal, and Solana RPC.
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

export default async function Home() {
  const [rates, cngn, solana] = await Promise.all([loadRates(), loadCngn(), loadSolana()]);

  if (!rates) {
    return (
      <main className="page">
        <header className="top">
          <div className="ui brand">Aboki rate</div>
        </header>
        <Sheet>
          <section className="s-hero">
            <p className="empty">
              No street rate has been collected yet, or the store didn’t answer. The collector reads Luno every 5
              minutes, so check back shortly.
            </p>
          </section>
        </Sheet>
        <Footer />
      </main>
    );
  }

  const { latest, points } = rates;
  const day = watParts(latest.ts);
  const first = watParts(points[0].ts);
  const views = buildViews(cngn, points, latest);

  return (
    <main className="page">
      <header className="top">
        <div className="ui brand">Aboki rate</div>
        <div className="ui updated">
          <UpdatedAgo ts={latest.ts} time={day.time} />
        </div>
      </header>

      <Sheet>
        <DateBlock ts={latest.ts} />
        <Hero rates={rates} />
        <section className="s-chart">
          <PremiumChart
            views={views}
            initial={cngn ? "90d" : "48h"}
            collectedSince={`since ${first.day} ${first.month}`}
          />
        </section>
        <section className="s-convert">
          <Converter street={latest.street} official={latest.official} />
        </section>
        <section className="s-solana">
          <OnSolana solana={solana} street={latest.street} />
        </section>
      </Sheet>

      <div className="below">
        <ShareToday
          text={`A dollar costs ${naira(latest.street)} on the street today (Luno), ${pct(latest.premium)} above the official ${naira(latest.official)}.`}
        />
      </div>

      <Footer />
    </main>
  );
}
