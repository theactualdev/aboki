import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Converter } from "../app/components/Converter";

describe("Converter", () => {
  it("announces one short sentence, not all three rows, as the amount changes", () => {
    const html = renderToString(<Converter street={1495.05} official={1375.06} />);
    const live = html.match(/<[^>]*aria-live="polite"[^>]*>(.*?)<\/[a-z]+>/);
    expect(html.match(/aria-live=/g)).toHaveLength(1);
    expect(live?.[1]).toMatch(/^₦100,000 is \$66\.89 at the street rate; the gap costs you ₦8,\d{3}\.$/);
  });
});
