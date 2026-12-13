/* ------------------------------------------------------------------ formatting + id helpers */
export const STAT = ["Present", "Annual leave", "Sick leave", "Paternity leave", "Duty away", "Rest day"];
/* Present = green; every other attendance status = same blue (unavailable). Used by Attendance + Print. */
export const SBG = { "Present": "#EAF4EC", "Annual leave": "#BBDEFB", "Sick leave": "#BBDEFB", "Paternity leave": "#BBDEFB", "Duty away": "#BBDEFB", "Rest day": "#BBDEFB" };
/** How far to scroll so a row [top, bottom] sits inside the visible band [viewTop, viewBottom]; 0 if it already does. */
export const revealDelta = (top, bottom, viewTop, viewBottom) => (top < viewTop ? top - viewTop : bottom > viewBottom ? bottom - viewBottom : 0);
/** Pixels to scroll per tick while dragging at pointer y: negative = up, positive = down, 0 mid-table. */
export const edgeScrollSpeed = (y, top, bottom, zone, max) => {
  if (y < top + zone) return -max * Math.min(1, (top + zone - y) / zone);
  if (y > bottom - zone) return max * Math.min(1, (y - (bottom - zone)) / zone);
  return 0;
};
export const LKEY = "shiftManager.v2";
export const LKEY_LEGACY = "shiftManager.v1";

export const uid = () => Math.random().toString(36).slice(2, 9);
export const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
export const addDays = (s, n) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return iso(d); };
export const fmt = (s) => new Date(s + "T12:00:00").toLocaleDateString("en-IE", { weekday: "short", day: "numeric", month: "short" });
export const fmtLong = (s) => new Date(s + "T12:00:00").toLocaleDateString("en-IE", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

/* ------------------------------------------------------------------ nav + icons */
export const NAV = [["start", "Home", "Guide"], ["att", "1. Attendance", "Each block"], ["ros", "2. Roster", ""], ["plan", "Planner", ""], ["ppl", "People", "Set up"], ["rol", "Roles and groups", ""], ["log", "Log", "Records"], ["stats", "Duty stats", ""]];

export const ICON = {
  start: '<path d="M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 115 0c0 1.5-2.5 2-2.5 4"/><path d="M12 17h.01"/>',
  att: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  plan: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M9 15l2 2 4-4"/>',
  ros: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
  prt: '<rect x="6" y="3" width="12" height="6"/><rect x="3" y="9" width="18" height="8" rx="2"/><rect x="7" y="14" width="10" height="7"/>',
  ppl: '<circle cx="9" cy="8" r="3"/><path d="M3 20c0-3 3-5 6-5s6 2 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14c3 0 5 2 5 5"/>',
  rol: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  log: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 001 1h12a1 1 0 001-1V9M10 13h4"/>',
  note: '<path d="M5 3h10l4 4v14H5z"/><path d="M14 3v5h5M8 12h8M8 16h6"/>',
  hist: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 14h3M13 14h3M8 17h8"/>',
  stats: '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>'
};
export const icon = (k) => `<svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

/* ------------------------------------------------------------------ H87: shift-note formatting
   Notes stay plain text. A few markers give Word-like emphasis and are turned into HTML only after escaping,
   so a note can never inject markup: **bold**, a line starting "- " (bullet), a line starting "# " (large). */
export function noteHTML(text) {
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  const out = []; let list = false;
  const close = () => { if (list) { out.push("</ul>"); list = false; } };
  String(text == null ? "" : text).split(/\r?\n/).forEach((line) => {
    if (/^- /.test(line)) { if (!list) { out.push('<ul class="note-ul">'); list = true; } out.push("<li>" + inline(line.slice(2)) + "</li>"); return; }
    close();
    if (/^# /.test(line)) out.push('<div class="note-lg">' + inline(line.slice(2)) + "</div>");
    else if (!line.trim()) out.push('<div class="note-gap"></div>');
    else out.push("<div>" + inline(line) + "</div>");
  });
  close();
  return out.join("");
}
/** Toolbar edit on a note's text for the selection [a, b]: kind "bold" | "large" | "bullet". Returns { text, a, b }. */
export function applyNoteFormat(text, a, b, kind) {
  if (kind === "bold") {
    const sel = text.slice(a, b);
    return { text: text.slice(0, a) + "**" + sel + "**" + text.slice(b), a: a + 2, b: b + 2 };
  }
  const mark = kind === "large" ? "# " : "- ";
  const start = text.lastIndexOf("\n", a - 1) + 1;
  let end = text.indexOf("\n", b); if (end < 0) end = text.length;
  const lines = text.slice(start, end).split("\n");
  const all = lines.every((l) => l.startsWith(mark));
  const next = lines.map((l) => (all ? l.slice(mark.length) : l.startsWith(mark) ? l : mark + l));
  const joined = next.join("\n");
  return { text: text.slice(0, start) + joined + text.slice(end), a: start, b: start + joined.length };
}
