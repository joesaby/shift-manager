/**
 * H88 — Supervisors (Sergeants): ticked on People, never given roles by Generate, left out of Duty stats and
 * the Tally, listed first (with a gap) on the roster and briefing sheet as "Supervision"; away days show the
 * Attendance status like anyone else.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { stubLocalStorage, baseDoc } from "./helpers.js";

stubLocalStorage();
globalThis.window = globalThis.window || {};

const { S } = await import("../src/js/state.js");
const M = await import("../src/js/model.js");
const { migrateToV2, addBorrowed, block, setStatus, setDutyAwayNote, setSupervisor, activePeople, supervisorsBySurname, statusCountsForDay, rosterDays, teamLoadForRange, SUPERVISION_COLOR } = M;
const { generate } = await import("../src/js/generator.js");
const { buildSnapshot, buildDayBrief, dayBriefHTML, rotaHTML } = await import("../src/js/snapshot.js");

const role = (id, name, so) => ({ id, name, groupId: "g1", usedAtDay: true, usedAtNight: true, hard: false, skillRestricted: false, essential: true, sortOrder: so });
const person = (id, name, extra = {}) => ({ id, name, active: true, fixedRoleId: null, employeeNo: "E" + id, shoulderNo: "S" + id, ...extra });

function load() {
  const doc = baseDoc({
    roles: [role("r1", "Escort", 1), role("r2", "Desk", 2)],
    people: [person("p1", "Ann Adams"), person("p2", "Bob Brown"), person("p3", "Cat Clark"), person("s1", "Sam Sergeant", { supervisor: true })],
    personRoles: ["p1", "p2", "p3", "s1"].flatMap((p) => ["r1", "r2"].map((r) => ({ personId: p, roleId: r })))
  });
  doc.blocks.current.startDate = "2026-10-23";
  doc.blocks.current.shifts = ["Day", "Day"];
  S.data = migrateToV2(doc);
  S.dirty = false;
}
beforeEach(() => { localStorage.clear(); load(); });

describe("H88 supervisors", () => {
  it("are not part of the team lists, tally or Generate", () => {
    assert.deepEqual(activePeople().map((p) => p.id), ["p1", "p2", "p3"]);
    assert.deepEqual(supervisorsBySurname().map((p) => p.id), ["s1"]);
    assert.equal(statusCountsForDay(0).find((c) => c.label === "Present").n, 3);
    generate();
    assert.ok(!block().assignments.some((a) => a.personId === "s1"));
  });

  it("are left out of Duty stats", () => {
    generate();
    const rows = teamLoadForRange({ from: "2026-01-01", to: "2026-12-31" });
    assert.ok(!rows.some((r) => r.person.id === "s1"));
  });

  it("ticking Supervisor drops the person's current roles; unticking returns them to the team", () => {
    generate();
    assert.ok(block().assignments.some((a) => a.personId === "p1"));
    setSupervisor("p1", true);
    assert.ok(!block().assignments.some((a) => a.personId === "p1"));
    assert.equal(S.data.people.find((p) => p.id === "p1").supervisor, true);
    setSupervisor("p1", false);
    assert.equal("supervisor" in S.data.people.find((p) => p.id === "p1"), false);
  });

  it("the roster snapshot lists supervisors first, as Supervision when Present, else the Attendance status", () => {
    generate();
    setStatus("s1", 1, "Duty away"); setDutyAwayNote("s1", 1, "Court");
    const snap = buildSnapshot();
    assert.equal(snap.people[0].id, "s1");
    assert.equal(snap.people[0].supervisor, true);
    assert.equal(snap.cells[0][0].text, "Supervision");
    assert.equal(snap.cells[0][0].color, SUPERVISION_COLOR);
    assert.equal(snap.cells[0][1].text, "Court");
    assert.equal(snap.cells[0][1].kind, "status");
    assert.ok(!snap.people.slice(1).some((p) => p.supervisor));
  });

  it("the printed roster puts a gap row after the last supervisor", () => {
    generate();
    const html = rotaHTML(buildSnapshot());
    assert.equal((html.match(/class="sup-gap"/g) || []).length, 1);
    assert.ok(html.indexOf("Sam Sergeant") < html.indexOf("sup-gap") && html.indexOf("sup-gap") < html.indexOf("Ann Adams"));
  });

  it("no supervisors: no gap row and the snapshot is unchanged in shape", () => {
    setSupervisor("s1", false);
    generate();
    assert.equal((rotaHTML(buildSnapshot()).match(/sup-gap/g) || []).length, 0);
  });

  it("the briefing sheet lists supervisors first as Supervision, with a gap", () => {
    generate();
    const brief = buildDayBrief(0);
    assert.equal(brief.rows[0].personName, "Sam Sergeant");
    assert.equal(brief.rows[0].roleName, "Supervision");
    const html = dayBriefHTML(brief);
    assert.equal((html.match(/brief-sup-gap/g) || []).length, 1);
    assert.ok(html.indexOf("Sam Sergeant") < html.indexOf("brief-sup-gap") && html.indexOf("brief-sup-gap") < html.indexOf("Escort"));
  });

  it("a supervisor on leave shows in the briefing away rows like anyone else", () => {
    generate();
    setStatus("s1", 0, "Annual leave");
    const brief = buildDayBrief(0);
    assert.ok(!brief.rows.some((r) => r.personName === "Sam Sergeant"));
    assert.ok(brief.away.some((a) => a.personName === "Sam Sergeant" && a.status === "Annual leave"));
  });

  it("a file saved before supervisors existed opens with nobody a supervisor", () => {
    assert.ok(!S.data.people.some((p) => p.id !== "s1" && p.supervisor));
  });

  it("a supervisor from another unit can be added for this block; listed with the supervisors as Supervision", () => {
    generate();
    const v = addBorrowed("Visiting Sgt", "77", "88", true);
    assert.equal(v.supervisor, true);
    const snap = buildSnapshot();
    assert.deepEqual(snap.people.slice(0, 2).map((p) => p.name), ["Sam Sergeant", "Visiting Sgt"]);
    assert.equal(snap.people[1].borrowed, true);
    assert.equal(snap.cells[1][0].text, "Supervision");
    assert.equal((rotaHTML(snap).match(/class="sup-gap"/g) || []).length, 1);
    assert.ok(rotaHTML(snap).indexOf("Visiting Sgt") < rotaHTML(snap).indexOf("sup-gap"));
  });

  it("a borrowed supervisor is on the briefing sheet among the supervisors and never given a role", () => {
    generate();
    addBorrowed("Visiting Sgt", "77", "88", true);
    const brief = buildDayBrief(0);
    assert.deepEqual(brief.rows.slice(0, 2).map((r) => r.personName), ["Sam Sergeant", "Visiting Sgt"]);
    assert.ok(brief.rows.slice(0, 2).every((r) => r.roleName === "Supervision"));
    assert.ok(!block().assignments.some((a) => a.personId === block().borrowed[0].id));
  });

  it("an ordinary borrowed person still goes at the bottom", () => {
    generate();
    addBorrowed("Visiting Cst", "", "");
    const snap = buildSnapshot();
    assert.equal(snap.people[snap.people.length - 1].name, "Visiting Cst");
    assert.ok(!snap.people[snap.people.length - 1].supervisor);
  });
});
