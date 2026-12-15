"use client";

import { useEffect, useId, useState } from "react";
import { convert, parseAmount, type Mode } from "@/lib/rates/convert";
import { naira, usd } from "@/lib/rates/format";

const grouped = (n: number, dp: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: dp });

export function Converter({ street, official }: { street: number; official: number }) {
  const id = useId();
  const [mode, setMode] = useState<Mode>("ngn");
  const [text, setText] = useState("100,000");
  const amount = parseAmount(text);
  const r = amount === null ? null : convert(amount, mode, street, official);
  const out = (n: number) => (mode === "ngn" ? usd(n) : naira(n, 0));

  // Screen readers hear one sentence once typing pauses, not all three rows on every keystroke.
  const sentence =
    amount !== null && r
      ? `${mode === "ngn" ? naira(amount, 0) : usd(amount)} is ${out(r.atStreet)} at the street rate; the gap costs you ${naira(r.gap, 0)}.`
      : "";
  const [spoken, setSpoken] = useState(sentence);
  useEffect(() => {
    const t = setTimeout(() => setSpoken(sentence), 700);
    return () => clearTimeout(t);
  }, [sentence]);

  function switchMode() {
    const next: Mode = mode === "ngn" ? "usd" : "ngn";
    // Carry the amount across at the street rate, so the figures stay comparable.
    if (amount !== null) {
      setText(next === "usd" ? grouped(amount / street, 2) : grouped(Math.round(amount * street), 0));
    }
    setMode(next);
  }

  return (
    <>
      <h2>Convert</h2>
      <label htmlFor={`${id}-amount`} className="ui field-label">
        Amount in {mode === "ngn" ? "naira" : "dollars"}
      </label>
      <div className="field-row">
        <div className="field">
          <span className="num prefix" aria-hidden="true">
            {mode === "ngn" ? "₦" : "$"}
          </span>
          <input
            id={`${id}-amount`}
            className="num"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-invalid={amount === null}
            aria-describedby={amount === null ? `${id}-error` : undefined}
          />
        </div>
        <button type="button" className="ui btn-line switch" onClick={switchMode}>
          {mode === "ngn" ? "Use USD" : "Use naira"}
        </button>
      </div>
      {amount === null && (
        <p id={`${id}-error`} className="ui field-label" style={{ color: "var(--today)" }}>
          Enter an amount in figures, like {mode === "ngn" ? "100,000" : "250"}.
        </p>
      )}
      <p className="visually-hidden" aria-live="polite">
        {spoken}
      </p>
      <div>
        <div className="kv">
          <span>At the street rate</span>
          <span className="num">{r ? `${out(r.atStreet)}${mode === "ngn" ? " USDC" : ""}` : "–"}</span>
        </div>
        <div className="kv">
          <span>At the official rate</span>
          <span className="num">{r ? out(r.atOfficial) : "–"}</span>
        </div>
        <div className="kv total">
          <span>The gap costs you</span>
          <span className="num">{r ? naira(r.gap, 0) : "–"}</span>
        </div>
      </div>
    </>
  );
}
