/* H89: minimal PDF writer, no library. Each page is one JPEG image that fills the page,
   so what the manager sees on the printed layout is what lands in the PDF. */

const enc = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);

/** pages: [{ jpeg: Uint8Array, w, h }] (pixel size of the image); pageW/pageH in PDF points. */
export function buildPdf(pages, pageW, pageH) {
  const chunks = [];
  const offsets = [];
  let len = 0;
  const push = (u8) => { chunks.push(u8); len += u8.length; };
  const obj = (n, head, stream) => {
    offsets[n] = len;
    push(enc(n + " 0 obj\n" + head + (stream ? "\nstream\n" : "\n")));
    if (stream) { push(stream); push(enc("\nendstream\n")); }
    push(enc("endobj\n"));
  };
  push(enc("%PDF-1.4\n"));
  const kids = pages.map((_, i) => (3 + i * 3) + " 0 R").join(" ");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [" + kids + "] /Count " + pages.length + " >>");
  pages.forEach((p, i) => {
    const pg = 3 + i * 3, cs = pg + 1, im = pg + 2;
    obj(pg, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pageW + " " + pageH + "] /Resources << /XObject << /Im0 " + im + " 0 R >> >> /Contents " + cs + " 0 R >>");
    const content = enc("q " + pageW + " 0 0 " + pageH + " 0 0 cm /Im0 Do Q");
    obj(cs, "<< /Length " + content.length + " >>", content);
    obj(im, "<< /Type /XObject /Subtype /Image /Width " + p.w + " /Height " + p.h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + p.jpeg.length + " >>", p.jpeg);
  });
  const n = 3 + pages.length * 3;
  const xref = len;
  let x = "xref\n0 " + n + "\n0000000000 65535 f \n";
  for (let i = 1; i < n; i++) x += String(offsets[i]).padStart(10, "0") + " 00000 n \n";
  x += "trailer\n<< /Size " + n + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
  push(enc(x));
  const out = new Uint8Array(len);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

export function pdfFileName(title) {
  const base = String(title || "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return (base || "duty-detail") + ".pdf";
}
