import { readFileSync } from "node:fs";
import path from "node:path";
import { compile } from "@tailwindcss/node";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const css = readFileSync(path.join(root, "app/globals.css"), "utf8");

/** The class names the page's own stylesheet defines. */
function ownClasses(source: string): string[] {
  const names = new Set<string>();
  for (const m of source.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/\.([a-zA-Z_][\w-]*)/g)) names.add(m[1]);
  return [...names];
}

describe("the page's own class names", () => {
  it("aren't Tailwind utilities, so Tailwind can't add its own styles on top of ours", async () => {
    const compiler = await compile(css, { base: path.join(root, "app"), onDependency: () => {} });
    // build() keeps every candidate it has seen, so a name is a utility when it changes the output.
    let before = compiler.build([]);
    const clashes: string[] = [];
    for (const name of ownClasses(css)) {
      const after = compiler.build([name]);
      if (after !== before) clashes.push(name);
      before = after;
    }
    expect(clashes).toEqual([]);
  });
});
