/**
 * H87 — shift notes can be edited, hidden behind a small per-day button, written with bold / large / bullets,
 * and print under a "Notes" heading on the briefing sheet.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { stubLocalStorage, baseDoc } from "./helpers.js";

stubLocalStorage();
globalThis.window = globalThis.window || {};

const { S } = await import("../src/js/state.js");
const M = await import("../src/js/model.js");
const { migrateToV2, block, addNote, updateNote, notesForDay, NOTE_MAX } = M;
const { noteHTML, applyNoteFormat } = await import("../src/js/util.js");
const { buildDayBrief, dayBriefHTML } = await import("../src/js/snapshot.js");
const { vNote } = await import("../src/js/ui-kit.js");
const { actions } = await import("../src/js/screens/roster.js");

function load() {
  const doc = baseDoc({ people: [{ id: "p1", name: "Ann", active: true, fixedRoleId: null, employeeNo: "", shoulderNo: "" }] });
  doc.blocks.current.startDate = "2026-10-23";
  doc.blocks.current.shifts = ["Day", "Day", "Night", "Night"];
  S.data = migrateToV2(doc);
  S.dirty = false;
  S.ui.noteDlg = null;
}
beforeEach(() => { localStorage.clear(); load(); });

describe("H87 edit a note", () => {
  it("updateNote changes the text and date but keeps the id", () => {
    addNote("2026-10-23", "first");
    const id = block().notes[0].id;
    assert.equal(updateNote(id, "2026-10-24", "second"), true);
    assert.equal(block().notes.length, 1);
    assert.equal(block().notes[0].id, id);
    assert.equal(notesForDay(1)[0].text, "second");
    assert.equal(notesForDay(0).length, 0);
  });
  it("refuses empty text, an unknown id or a date outside the block", () => {
    addNote("2026-10-23", "first");
    const id = block().notes[0].id;
    assert.equal(updateNote(id, "2026-10-23", "  "), false);
    assert.equal(updateNote("nope", "2026-10-23", "x"), false);
    assert.equal(updateNote(id, "2027-01-01", "x"), false);
    assert.equal(block().notes[0].text, "first");
  });
  it("notes may now be up to 2000 characters", () => {
    assert.equal(NOTE_MAX, 2000);
    addNote("2026-10-23", "x".repeat(2500));
    assert.equal(block().notes[0].text.length, 2000);
  });
});

describe("H87 formatting", () => {
  it("renders bold, bullets and large lines, escaping everything else", () => {
    const h = noteHTML("# Title\nSome **bold** <i>x</i>\n- one\n- two\nend");
    assert.ok(h.includes('<div class="note-lg">Title</div>'));
    assert.ok(h.includes("<b>bold</b>"));
    assert.ok(h.includes("&lt;i&gt;x&lt;/i&gt;") && !h.includes("<i>"));
    assert.ok(h.includes('<ul class="note-ul"><li>one</li><li>two</li></ul>'));
    assert.ok(h.endsWith("<div>end</div>"));
  });
  it("an unmatched ** stays as typed", () => {
    assert.ok(noteHTML("a ** b").includes("a ** b"));
  });
  it("toolbar: bold wraps the selection; bullet and large toggle on the selected lines", () => {
    assert.deepEqual(applyNoteFormat("hello world", 6, 11, "bold").text, "hello **world**");
    assert.equal(applyNoteFormat("one\ntwo", 0, 7, "bullet").text, "- one\n- two");
    assert.equal(applyNoteFormat("- one\n- two", 0, 11, "bullet").text, "one\ntwo");
    assert.equal(applyNoteFormat("one\ntwo", 4, 4, "large").text, "one\n# two");
  });
});

describe("H87 briefing sheet and dialog", () => {
  it("prints notes under a Notes heading with the formatting", () => {
    addNote("2026-10-23", "**Ann** covers\n- Escort\n- Desk");
    const html = dayBriefHTML(buildDayBrief(0));
    assert.ok(html.includes(">Notes<"));
    assert.ok(html.includes("<b>Ann</b>") && html.includes("<li>Escort</li>"));
  });
  it("the day's notes dialog lists each note with Edit and Delete", () => {
    addNote("2026-10-23", "covered <x>");
    S.ui.noteDlg = { mode: "list", d: 0 };
    const h = vNote();
    assert.ok(h.includes("covered &lt;x&gt;"));
    assert.ok(h.includes('data-act="editNote"') && h.includes('data-act="delNote"') && h.includes('data-act="openNote"'));
  });
  it("editing a note opens the editor with its text, a large box and the formatting buttons", () => {
    addNote("2026-10-24", "keep me");
    actions.editNote({ id: block().notes[0].id });
    assert.equal(S.ui.noteDlg.mode, "edit");
    const h = vNote();
    assert.ok(h.includes("keep me"));
    assert.ok(h.includes('data-act="noteFmt"') && h.includes('data-k="bold"') && h.includes('data-k="bullet"') && h.includes('data-k="large"'));
    assert.ok(h.includes("note-editor"));
    assert.ok(h.includes('value="2026-10-24" selected'));
  });
});
