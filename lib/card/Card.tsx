import { labelBox, type CardModel } from "./model";

// Pick-card's colours. The card is drawn by Satori, which takes inline styles only.
const INK = "#141418";
const MUTED = "#565863";
const RED = "#C8102E";
const BASELINE = "#B9BBC4";

const RING_PATH = "M8 20 C6 8 38 2 70 4 C98 6 110 13 106 23 C101 33 58 35 30 32 C11 30 2 23 8 12 C12 7 18 5 24 5";

/** The hand-drawn ring around the premium. Its box overhangs the text by 26/24 px across and 14 px down. */
function Ring({ text }: { text: string }) {
  // Satori can't keep a stroke unscaled, so thin it by the stretch: about 18 px per character at 34 px.
  const width = text.length * 18 + 50;
  const stroke = (3.5 * 112) / width;
  return (
    <div style={{ display: "flex", position: "relative", fontWeight: 700, margin: "0 28px 0 26px" }}>
      {text}
      <div style={{ display: "flex", position: "absolute", left: -26, right: -24, top: -14, bottom: -14 }}>
        <svg width="100%" height="100%" viewBox="0 0 112 36" preserveAspectRatio="none">
          <path d={RING_PATH} fill="none" stroke={RED} strokeWidth={stroke} strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}

/** Official and street rates on one to-scale strip, with the gap bracketed and labelled. */
function Strip({ model }: { model: CardModel }) {
  const { offX, strX, mid, bracket } = model.scale;
  const { left, width: labelWidth } = labelBox(mid, model.gap);
  return (
    <div style={{ display: "flex", position: "relative", width: 1056, height: 92 }}>
      <svg width="1056" height="92" viewBox="0 0 1056 92">
        <path d={bracket} fill="none" stroke={RED} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <line x1="0" x2="1056" y1="72" y2="72" stroke={BASELINE} strokeWidth="2" />
        <circle cx={offX} cy="72" r="11" fill={INK} stroke="#FFFFFF" strokeWidth="3" />
        <circle cx={strX} cy="72" r="13" fill={RED} stroke="#FFFFFF" strokeWidth="3" />
      </svg>
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          position: "absolute",
          top: -6,
          left,
          width: labelWidth,
          whiteSpace: "nowrap",
          fontFamily: "Anybody",
          fontWeight: 700,
          fontSize: 26,
          color: INK,
        }}
      >
        {model.gap}
      </div>
    </div>
  );
}

/** The 1200×630 share card, laid out as Pick-card. */
export function Card({ model }: { model: CardModel }) {
  return (
    <div
      style={{
        width: 1200,
        height: 630,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "52px 72px 48px",
        background: "#FFFFFF",
        color: INK,
        fontFamily: "Literata",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{ fontFamily: "Anybody", fontWeight: 700, fontSize: 32 }}>Aboki rate</span>
        <span style={{ fontSize: 24, color: MUTED }}>{model.dateLine}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <span style={{ fontSize: 30, color: MUTED }}>Street dollar rate on Luno</span>
        <span
          style={{ fontFamily: "Anybody Narrow", fontWeight: 700, fontSize: 176, lineHeight: 1, letterSpacing: -1.76 }}
        >
          {model.rate}
        </span>
        <div style={{ display: "flex", alignItems: "baseline", fontSize: 34, lineHeight: 1.5 }}>
          <Ring text={model.ring} />
          <span>{model.rest}</span>
        </div>
      </div>
      <Strip model={model} />
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, color: MUTED }}>
        <span style={{ fontWeight: 700, color: INK }}>Data by CoinGecko API</span>
        <span style={{ fontFamily: "Anybody" }}>{model.url}</span>
      </div>
    </div>
  );
}
