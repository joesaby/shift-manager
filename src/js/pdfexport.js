/* H89: "Save as PDF" without the browser's print dialog or a PDF printer. The print layout
   (#printArea) is drawn into an image with the print stylesheet applied, then wrapped in a PDF
   by pdf.js. Fully offline: no library, no network. Text in the PDF is a picture (not selectable). */
import { buildPdf, pdfFileName } from "./pdf.js";

const PX = { landscape: [1123, 794], portrait: [794, 1123] }; /* A4 at 96 dpi */
const PT = { landscape: [842, 595], portrait: [595, 842] };   /* A4 in PDF points */
const SCALE = 2;

/** Every stylesheet rule, with @media print rules switched on (as they apply when printing). */
function collectCss() {
  let css = "";
  for (const sheet of Array.from(document.styleSheets)) {
    let rules;
    try { rules = sheet.cssRules; } catch (e) { continue; }
    for (const r of Array.from(rules)) {
      if (r.type === CSSRule.PAGE_RULE) continue;
      if (r.type === CSSRule.MEDIA_RULE && /\bprint\b/.test(r.conditionText || r.media.mediaText)) {
        for (const ir of Array.from(r.cssRules)) {
          if (/^body \*/.test(ir.cssText)) continue; /* hides everything but #printArea; not needed here */
          css += ir.cssText + "\n";
        }
      } else css += r.cssText + "\n";
    }
  }
  /* the page is a plain block here, not the browser's print page */
  return css.replace(/\bbody\./g, ".pdfbody.") +
    "\n.pdfbody #printArea{position:static!important;width:auto!important;box-shadow:none!important;border:0!important}" +
    "\n.pdfbody .print-stamp{position:absolute!important}";
}

const loadImage = (url) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error("render-failed"));
  img.src = url;
});

const canvasJpeg = (c) => new Promise((resolve, reject) => {
  c.toBlob((b) => {
    if (!b) { reject(new Error("render-failed")); return; }
    b.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)), reject);
  }, "image/jpeg", 0.93);
});

/** html: markup containing #printArea. Resolves when the download has been started. */
export async function exportPdf(html, { landscape = true, title = "" } = {}) {
  const key = landscape ? "landscape" : "portrait";
  const [W, P] = PX[key];
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;left:-99999px;top:0;border:0;width:" + W + "px;height:" + P + "px";
  document.body.appendChild(frame);
  try {
    const d = frame.contentDocument;
    d.open();
    d.write("<!doctype html><html><head><meta charset=\"utf-8\"></head><body></body></html>");
    d.close();
    const style = d.createElement("style");
    style.textContent = collectCss();
    const wrap = d.createElement("div");
    wrap.className = "pdfbody " + document.body.className.replace(/\bprint-day-brief\b/g, "");
    wrap.style.cssText = "position:relative;width:" + W + "px;background:#fff;color:#000;box-sizing:border-box";
    wrap.innerHTML = html;
    wrap.insertBefore(style, wrap.firstChild); /* inside wrap, so it travels with the markup */
    d.body.style.margin = "0";
    d.body.appendChild(wrap);
    const t = new Date().toLocaleString("en-IE", { dateStyle: "medium", timeStyle: "short" });
    wrap.querySelectorAll(".print-stamp").forEach((el) => { el.textContent = "Printed " + t; });
    wrap.querySelectorAll(".no-print").forEach((el) => el.remove());
    const pages = Math.max(1, Math.ceil(wrap.scrollHeight / P));
    const H = pages * P;
    wrap.style.minHeight = H + "px";
    const xml = new XMLSerializer().serializeToString(wrap);
    const svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"" + W + "\" height=\"" + H + "\"><foreignObject x=\"0\" y=\"0\" width=\"" + W + "\" height=\"" + H + "\">" + xml + "</foreignObject></svg>";
    let url;
    /* a data: URL (not a blob: URL) keeps the canvas readable in Chrome / Edge */
    url = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    const img = await loadImage(url);
    const out = [];
    for (let i = 0; i < pages; i++) {
      const c = document.createElement("canvas");
      c.width = W * SCALE; c.height = P * SCALE;
      const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, i * P, W, P, 0, 0, c.width, c.height);
      out.push({ jpeg: await canvasJpeg(c), w: c.width, h: c.height });
    }
    const pdf = buildPdf(out, PT[key][0], PT[key][1]);
    const dl = URL.createObjectURL(new Blob([pdf], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = dl; a.download = pdfFileName(title);
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(dl), 10000);
  } finally {
    frame.remove();
  }
}
