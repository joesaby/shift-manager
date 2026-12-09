/**
 * H83 — a role can be marked "not essential" for one shift only: it is not flagged as unfilled or sitting
 * in the parking lot that day, nor written as unfilled on the printed roster. Other days are unchanged.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { stubLocalStorage, baseDoc } from "./helpers.js";

stubLocalStorage();
globalThis.window = globalThis.window || {};

const { S } = await import("../src/js/state.js");
const M = await import("../src/js/model.js");
const { migrateToV2, block, setWaived, isWaived, waivedRolesForDay, essentialRolesForDay, vacatedEssential, rosterDays, snapshotBlockForHistory, upsertHistoryEntry, loadHistoryForEdit, history } = M;
const { generate } = await import("../src/js/generator.js");
const { buildSnapshot, isRosterUnsaved, saveRoster } = await import("../src/js/snapshot.js");

const role = (id, name, sortOrder) => ({ id, name, groupId: "g1", usedAtDay: true, usedAtNight: true, hard: false, skillRestricted: false, essential: true, sortOrder });
const person = (id, name) => ({ id, name, active: true, fixedRoleId: null });

function load() {
  const doc = baseDoc({
    roles: [role("rB", "Beat", 1), role("rA", "Alpha", 2)],
    people: [person("p1", "Ann")],
    personRoles: [{ personId: "p1", roleId: "rA" }, { personId: "p1", roleId: "rB" }]
  });
  doc.blocks.current.startDate = "2026-10-23";
  doc.blocks.current.shifts = ["Day", "Day"];
  S.data = migrateToV2(doc);
  S.dirty = false;
}

beforeEach(() => { localStorage.clear(); load(); });

describe("H83 not essential for one shift", () => {
  it("an old file with no waivers opens with an empty list", () => {
    assert.deepEqual(block().waived, []);
  });

  it("drops the role from that day's essential roles only", () => {
    setWaived(0, "rB", true);
    assert.equal(isWaived("rB", "2026-10-23"), true);
    assert.deepEqual(essentialRolesForDay(0).map((r) => r.id), ["rA"]);
    assert.deepEqual(essentialRolesForDay(1).map((r) => r.id).sort(), ["rA", "rB"]);
    assert.deepEqual(waivedRolesForDay(0).map((r) => r.id), ["rB"]);
  });

  it("is not flagged unfilled or parked that day, but still is the other day", () => {
    generate();                       /* one person, two essential roles: one is always left over */
    setWaived(0, "rA", true); setWaived(0, "rB", true);
    assert.deepEqual(vacatedEssential(0), []);
    assert.deepEqual(buildSnapshot().unfilled[0], []);
    assert.equal(buildSnapshot().unfilled[1].length, 1);
    assert.equal(vacatedEssential(1).length, 1);
  });

  it("Generate treats it as optional that day, so the real essential role is filled first", () => {
    setWaived(0, "rB", true);          /* Beat comes first in the list, but is optional on day 0 */
    generate();
    assert.equal(rosterDays()[0].assign.rA, "p1");
    assert.equal(rosterDays()[1].assign.rB, "p1");   /* day 1 unchanged: Beat is first */
  });

  it("can be put back", () => {
    setWaived(0, "rB", true);
    setWaived(0, "rB", false);
    assert.equal(isWaived("rB", "2026-10-23"), false);
    assert.equal(block().waived.length, 0);
  });

  it("ignores a date outside the block", () => {
    block().startDate = "2026-10-23";
    assert.equal(isWaived("rB", "2027-01-01"), false);
  });

  it("is saved with the roster and comes back when it is reopened", () => {
    setWaived(1, "rA", true);
    const entry = snapshotBlockForHistory({ days: [], records: [] });
    assert.deepEqual(entry.waived, [{ date: "2026-10-24", roleId: "rA" }]);
    upsertHistoryEntry(entry);
    block().waived = [];
    assert.equal(loadHistoryForEdit(history()[0].id), true);
    assert.equal(isWaived("rA", "2026-10-24"), true);
  });

  it("counts as an unsaved change even when nothing on the printed roster moves", () => {
    generate();
    saveRoster();
    assert.equal(isRosterUnsaved(), false);
    setWaived(0, "rB", true);
    const printedBefore = JSON.stringify(buildSnapshot().cells);
    assert.equal(isRosterUnsaved(), true);
    saveRoster();
    assert.equal(isRosterUnsaved(), false);
    assert.equal(JSON.stringify(buildSnapshot().cells), printedBefore);
  });
});
