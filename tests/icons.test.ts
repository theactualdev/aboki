import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const app = (file: string) => readFileSync(join(process.cwd(), "app", file));
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const png = (b: Buffer) => ({
  signed: b.subarray(0, 8).equals(PNG),
  width: b.readUInt32BE(16),
  height: b.readUInt32BE(20),
  colourType: b[25],
});

describe("site icons", () => {
  it("draws the tab icon as the calendar sheet, with the naira as a shape, not text", () => {
    const svg = app("icon.svg").toString("utf8");
    expect(svg).toContain('viewBox="0 0 64 64"');
    expect(svg).toContain('fill="#D9DBE2"'); // the page's backdrop, as the tile
    expect(svg).toContain('fill="#141418"'); // the naira, in ink
    expect(svg).not.toMatch(/<text|<image|<style/);
  });

  it("packs a 16, 32 and 48 px PNG into favicon.ico", () => {
    const ico = app("favicon.ico");
    expect([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([0, 1, 3]);
    const sizes = [0, 1, 2].map((i) => {
      const entry = 6 + i * 16;
      const start = ico.readUInt32LE(entry + 12);
      const image = png(ico.subarray(start, start + ico.readUInt32LE(entry + 8)));
      expect(image.signed).toBe(true);
      expect([image.width, image.height]).toEqual([ico[entry], ico[entry + 1]]);
      return ico[entry];
    });
    expect(sizes).toEqual([16, 32, 48]);
  });

  it("gives phones a 180 px icon with no transparent corners", () => {
    // Colour type 2 is RGB with no alpha channel: iOS rounds the corners itself.
    expect(png(app("apple-icon.png"))).toEqual({ signed: true, width: 180, height: 180, colourType: 2 });
  });
});
