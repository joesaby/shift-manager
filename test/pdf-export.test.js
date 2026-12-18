/**
 * H89 — offline "Save as PDF": a tiny PDF writer (no library). Pages are JPEG images.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

const { buildPdf, pdfFileName } = await import("../src/js/pdf.js");

const jpeg = (n) => new Uint8Array([0xff, 0xd8, ...Array(n).fill(7), 0xff, 0xd9]);
const text = (u8) => new TextDecoder("latin1").decode(u8);

describe("H89 buildPdf", () => {
  const pdf = buildPdf([{ jpeg: jpeg(40), w: 2000, h: 1414 }, { jpeg: jpeg(10), w: 2000, h: 1414 }], 842, 595);
  const s = text(pdf);

  it("is a PDF with the right page count and A4 landscape size", () => {
    assert.ok(s.startsWith("%PDF-1.4"));
    assert.ok(s.trimEnd().endsWith("%%EOF"));
    assert.match(s, /\/Count 2/);
    assert.match(s, /\/MediaBox \[0 0 842 595\]/);
    assert.equal((s.match(/\/Type \/Page\b/g) || []).length, 2);
  });

  it("embeds each JPEG as a DCT image with its pixel size", () => {
    assert.equal((s.match(/\/Filter \/DCTDecode/g) || []).length, 2);
    assert.match(s, /\/Width 2000 \/Height 1414/);
  });

  it("has a correct cross-reference table", () => {
    const sx = +/startxref\s+(\d+)/.exec(s)[1];
    assert.equal(s.slice(sx, sx + 4), "xref");
    const m = /xref\n0 (\d+)\n([\s\S]*?)trailer/.exec(s.slice(sx));
    const n = +m[1];
    const rows = m[2].trim().split("\n");
    assert.equal(rows.length, n);
    for (let i = 1; i < n; i++) {
      const off = +rows[i].slice(0, 10);
      assert.ok(s.slice(off).startsWith(i + " 0 obj"), "object " + i + " offset");
    }
  });
});

describe("H89 pdfFileName", () => {
  it("makes a safe file name", () => {
    assert.equal(pdfFileName("Duty Detail: Cedar/Quay 2026"), "Duty-Detail-Cedar-Quay-2026.pdf");
    assert.equal(pdfFileName(""), "duty-detail.pdf");
  });
});
