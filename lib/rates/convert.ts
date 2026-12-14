export type Mode = "ngn" | "usd";

/**
 * In "ngn" mode the amount is naira and the results are dollars; in "usd" mode the reverse.
 * `gap` is always naira: what buying on the street costs over the official rate.
 */
export function convert(amount: number, mode: Mode, street: number, official: number) {
  if (mode === "ngn") {
    return { atStreet: amount / street, atOfficial: amount / official, gap: amount * (1 - official / street) };
  }
  return { atStreet: amount * street, atOfficial: amount * official, gap: amount * (street - official) };
}

/** "100,000" or " 2 500.50 " → a positive number; anything else → null. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[,\s]/g, "");
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(clean)) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}
