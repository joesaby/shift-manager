/**
 * H82 — notes for a shift: typed against a date in the block, shown on the day's briefing sheet,
 * never on the printed roster. They are saved with the roster and reopen with it.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { stubLocalStorage, baseDoc } from "./helpers.js";

stubLocalStorage();
globalThis.window = globalThis.window || {};

const { S } = await import("../src/js/state.js");
const M = await import("../src/js/model.js");
const { migrateToV2, block, addNote, deleteNote, notesForDay, snapshotBlockForHistory, loadHistoryForEdit, upsertHistoryEntry, history } = M;
const { buildDayBrief, dayBriefHTML, buildSnapshot } = await import("../src/js/snapshot.js");

const role = (id, name, sortOrder) => ({ id, name, groupId: "g1", usedAtDay: true, usedAtNight: true, hard: false, skillRestricted: false, essential: true, sortOrder });
const person = (id, name) => ({ id, name, active: true, fixedRoleId: null, employeeNo: "", shoulderNo: "" });

function load(extra = {}) {
  const doc = baseDoc({
    roles: [role("r1", "Escort", 1)],
    people: [person("p1", "Ann"), person("p2", "Bob")],
    personRoles: [{ personId: "p1", roleId: "r1" }, { personId: "p2", roleId: "r1" }],
    ...extra
  });
  doc.blocks.current.startDate = "2026-10-23";
  doc.blocks.current.shifts = ["Day", "Day", "Night", "Night"];
  S.data = migrateToV2(doc);
  S.dirty = false;
}

beforeEach(() => { localStorage.clear(); load(); });

describe("H82 shift notes", () => {
  it("an old file with no notes opens with an empty list", () => {
    assert.deepEqual(block().notes, []);
  });

  it("a note belongs to one date and is trimmed; empty notes are ignored", () => {
    assert.equal(addNote("2026-10-23", "  Ann covers Escort 14:00-15:00  "), true);
    assert.equal(addNote("2026-10-23", "   "), false);
    assert.deepEqual(notesForDay(0).map((n) => n.text), ["Ann covers Escort 14:00-15:00"]);
    assert.deepEqual(notesForDay(1), []);
  });

  it("a note for a date outside the block is refused", () => {
    assert.equal(addNote("2026-12-25", "nope"), false);
    assert.equal(block().notes.length, 0);
  });

  it("a long note is cut to 2000 characters (H87)", () => {
    addNote("2026-10-23", "x".repeat(2500));
    assert.equal(notesForDay(0)[0].text.length, 2000);
  });

  it("a note can be deleted", () => {
    addNote("2026-10-23", "one");
    addNote("2026-10-23", "two");
    const id = notesForDay(0)[0].id;
    deleteNote(id);
    assert.deepEqual(notesForDay(0).map((n) => n.text), ["two"]);
  });

  it("appears at the bottom of that day's briefing sheet, escaped", () => {
    addNote("2026-10-23", "Bob covers <b>Escort</b> for an hour");
    const html = dayBriefHTML(buildDayBrief(0));
    assert.ok(html.includes("Bob covers &lt;b&gt;Escort&lt;/b&gt; for an hour"));
    assert.ok(!html.includes("<b>Escort</b>"));
    assert.ok(!dayBriefHTML(buildDayBrief(1)).includes("Bob covers"));
  });

  it("a day with no notes has no Notes section", () => {
    assert.ok(!dayBriefHTML(buildDayBrief(0)).includes("Notes"));
  });

  it("never appears in the printed roster snapshot", () => {
    addNote("2026-10-23", "secret-covering-note");
    assert.ok(!JSON.stringify(buildSnapshot()).includes("secret-covering-note"));
  });

  it("is saved with the roster and comes back when it is reopened", () => {
    addNote("2026-10-24", "kept");
    const entry = snapshotBlockForHistory({ days: [], records: [] });
    assert.deepEqual(entry.notes.map((n) => n.text), ["kept"]);
    upsertHistoryEntry(entry);
    block().notes = [];
    assert.equal(loadHistoryForEdit(history()[0].id), true);
    assert.deepEqual(notesForDay(1).map((n) => n.text), ["kept"]);
  });
});

describe("H82 shift notes and the Unsaved changes badge", () => {
  it("adding or deleting a note after saving shows Unsaved changes; saving again clears it", async () => {
    const { isRosterUnsaved, saveRoster } = await import("../src/js/snapshot.js");
    const { generate } = await import("../src/js/generator.js");
    generate();
    saveRoster();
    assert.equal(isRosterUnsaved(), false);
    addNote("2026-10-23", "Ann covered Escort");
    assert.equal(isRosterUnsaved(), true);
    saveRoster();
    assert.equal(isRosterUnsaved(), false);
    deleteNote(notesForDay(0)[0].id);
    assert.equal(isRosterUnsaved(), true);
  });

  it("a roster saved by an older build (no notes field) is not flagged unsaved", async () => {
    const { isRosterUnsaved, saveRoster } = await import("../src/js/snapshot.js");
    const { generate } = await import("../src/js/generator.js");
    generate();
    saveRoster();
    delete history()[0].notes;
    assert.equal(isRosterUnsaved(), false);
  });
});
