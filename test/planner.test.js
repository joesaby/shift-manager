/**
 * H86 — Planner: record in advance that someone will be away (training, court, leave). When a block is
 * set up (or the block start date is changed), those days are already marked on Attendance; manual
 * choices are never overwritten.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { stubLocalStorage, baseDoc } from "./helpers.js";

stubLocalStorage();
globalThis.window = globalThis.window || {};

const { S } = await import("../src/js/state.js");
const M = await import("../src/js/model.js");
const { migrateToV2, block, getStatus, dutyAwayNote, setStatus, addPlanned, deletePlanned, plannedList, applyPlanner, cleanPlanned, removePersonEverywhere } = M;
const { changes } = await import("../src/js/screens/attendance.js");
const { vPlanner } = await import("../src/js/screens/planner.js");

const person = (id, name) => ({ id, name, active: true, fixedRoleId: null, employeeNo: "", shoulderNo: "" });

function load() {
  const doc = baseDoc({ people: [person("p1", "Ann"), person("p2", "Bob")] });
  doc.blocks.current.startDate = "2026-10-23";
  doc.blocks.current.shifts = ["Day", "Day", "Night", "Night"];
  S.data = migrateToV2(doc);
  S.dirty = false;
}

beforeEach(() => { localStorage.clear(); load(); });

describe("H86 planner", () => {
  it("an old file with no planner opens with an empty list", () => {
    assert.deepEqual(S.data.planner, []);
    assert.deepEqual(plannedList(), []);
  });

  it("adding an entry for dates inside the current block marks those days at once", () => {
    assert.equal(addPlanned("p1", "2026-10-24", "2026-10-25", "Duty away", "CPD training"), true);
    assert.equal(getStatus("p1", 0), "Present");
    assert.equal(getStatus("p1", 1), "Duty away");
    assert.equal(getStatus("p1", 2), "Duty away");
    assert.equal(getStatus("p1", 3), "Present");
    assert.equal(dutyAwayNote("p1", 1), "CPD training");
    assert.equal(getStatus("p2", 1), "Present");
  });

  it("dates outside the block are kept and applied when the block start date changes", () => {
    addPlanned("p1", "2026-11-20", "2026-11-20", "Duty away", "Court");
    assert.equal(getStatus("p1", 0), "Present");
    changes.start("2026-11-19");
    assert.equal(getStatus("p1", 0), "Present");
    assert.equal(getStatus("p1", 1), "Duty away");
    assert.equal(dutyAwayNote("p1", 1), "Court");
  });

  it("a single date needs no To date; the list is sorted by date", () => {
    addPlanned("p2", "2026-12-05", "", "Annual leave", "");
    addPlanned("p1", "2026-11-01", "2026-11-03", "Rest day", "");
    const l = plannedList();
    assert.equal(l.length, 2);
    assert.equal(l[0].from, "2026-11-01");
    assert.equal(l[1].to, "2026-12-05");
  });

  it("never overwrites a day already set on Attendance, and a day set back to Present by hand stays when nothing re-applies", () => {
    setStatus("p1", 1, "Sick leave");
    addPlanned("p1", "2026-10-24", "2026-10-25", "Duty away", "Course");
    assert.equal(getStatus("p1", 1), "Sick leave");
    assert.equal(getStatus("p1", 2), "Duty away");
    setStatus("p1", 2, "Present");
    assert.equal(getStatus("p1", 2), "Present");
  });

  it("the note only travels with Duty away; other reasons just mark the day", () => {
    addPlanned("p1", "2026-10-23", "2026-10-23", "Annual leave", "Holiday");
    assert.equal(getStatus("p1", 0), "Annual leave");
    assert.equal(block().attendance.find((a) => a.personId === "p1").note, undefined);
  });

  it("rejects Present, an unknown person, a bad date or a To date before From", () => {
    assert.equal(addPlanned("p1", "2026-10-24", "", "Present", ""), false);
    assert.equal(addPlanned("nobody", "2026-10-24", "", "Duty away", ""), false);
    assert.equal(addPlanned("p1", "", "", "Duty away", ""), false);
    assert.equal(addPlanned("p1", "2026-10-25", "2026-10-24", "Duty away", ""), false);
    assert.deepEqual(S.data.planner, []);
  });

  it("deleting an entry removes it from the list; it no longer applies to later blocks", () => {
    addPlanned("p1", "2026-11-20", "", "Duty away", "Court");
    const id = plannedList()[0].id;
    deletePlanned(id);
    assert.deepEqual(plannedList(), []);
    changes.start("2026-11-19");
    assert.equal(getStatus("p1", 1), "Present");
  });

  it("removing a person also removes their planned entries", () => {
    addPlanned("p1", "2026-11-20", "", "Duty away", "Court");
    removePersonEverywhere("p1");
    assert.deepEqual(plannedList(), []);
  });

  it("cleanPlanned drops malformed rows and trims the note", () => {
    const out = cleanPlanned([
      { id: "a", personId: "p1", from: "2026-11-01", to: "2026-11-02", statusId: "duty_away", note: "  x ".padEnd(100, "y") },
      { personId: "p1", from: "bad", to: "", statusId: "duty_away" },
      { personId: "p1", from: "2026-11-01", to: "2026-11-02", statusId: "present" },
      null
    ]);
    assert.equal(out.length, 1);
    assert.ok(out[0].note.length <= 60);
  });

  it("applyPlanner returns how many days it marked", () => {
    S.data.planner = cleanPlanned([{ id: "a", personId: "p1", from: "2026-10-23", to: "2026-10-26", statusId: "duty_away", note: "" }]);
    assert.equal(applyPlanner(), 4);
    assert.equal(applyPlanner(), 0);
  });

  it("the Planner screen lists entries, escapes text, and has the form", () => {
    addPlanned("p1", "2026-11-20", "", "Duty away", "<b>x</b>");
    const html = vPlanner();
    assert.ok(html.includes("&lt;b&gt;x&lt;/b&gt;"));
    assert.ok(!html.includes("<b>x</b>"));
    assert.ok(html.includes('id="planPerson"') && html.includes('id="planFrom"') && html.includes('data-act="addPlanned"'));
    assert.ok(!/id="planStatus"[^>]*>[\s\S]*?<option>Present<\/option>[\s\S]*?<\/select>/.test(html));
  });
});
