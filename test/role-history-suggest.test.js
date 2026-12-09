/**
 * H84 — Duty stats: pick a role and see who did it over the previous N shifts.
 * H85 — suggest up to three people for a role that is in the parking lot.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { stubLocalStorage, baseDoc } from "./helpers.js";

stubLocalStorage();
globalThis.window = globalThis.window || {};

const { S } = await import("../src/js/state.js");
const M = await import("../src/js/model.js");
const { migrateToV2, block, roleHistory, suggestForRole } = M;

const role = (id, name, sortOrder, extra = {}) => ({ id, name, groupId: "g1", usedAtDay: true, usedAtNight: true, hard: false, skillRestricted: false, essential: true, sortOrder, ...extra });
const person = (id, name) => ({ id, name, active: true, fixedRoleId: null });
const row = (date, personId, roleId) => ({ date, personId, roleId });

function entry(id, startDate, shifts, assignments, attendance = []) {
  return { id, startDate, savedAt: startDate + "T10:00:00Z", shifts, attendance, assignments, borrowed: [], holidays: [], overtime: {}, spareNotes: [], snap: { layout: "x" }, records: [] };
}

function load(opts = {}) {
  const ids = ["p1", "p2", "p3", "p4"];
  const doc = baseDoc({
    roles: [role("rA", "Alpha", 1), role("rB", "Beta", 2), role("rC", "Gamma", 3, { essential: false })],
    people: ids.map((id, i) => person(id, "P" + (i + 1))),
    personRoles: ids.flatMap((p) => ["rA", "rB", "rC"].map((r) => ({ personId: p, roleId: r })))
  });
  doc.blocks.current.startDate = "2026-10-23";
  doc.blocks.current.shifts = ["Day", "Day"];
  doc.blocks.current.assignments = opts.assignments || [];
  doc.blocks.current.generatedAt = "2026-10-20T00:00:00Z";
  doc.blocks.history = opts.history || [];
  S.data = migrateToV2(doc);
  S.dirty = false;
}

const HIST = () => [entry("h1", "2026-09-21", ["Day", "Day", "Night", "Night"], [
  row("2026-09-21", "p1", "rA"), row("2026-09-21", "p2", "rB"),
  row("2026-09-22", "p2", "rA"), row("2026-09-22", "p1", "rB"),
  row("2026-09-23", "p1", "rA"), row("2026-09-23", "p3", "rB"),
  row("2026-09-24", "p3", "rA"), row("2026-09-24", "p2", "rB")
])];

beforeEach(() => { localStorage.clear(); });

describe("H84 role history", () => {
  it("lists the last N shifts, most recent first, with who did the role", () => {
    load({ history: HIST() });
    const h = roleHistory("rA", 3, "2026-10-01");
    assert.deepEqual(h.shifts.map((s) => s.date), ["2026-09-24", "2026-09-23", "2026-09-22"]);
    assert.deepEqual(h.shifts.map((s) => s.people.join(",")), ["P3", "P1", "P2"]);
    assert.equal(h.shifts[0].shift, "Night");
  });

  it("counts per person within those shifts, including people who did not do it", () => {
    load({ history: HIST() });
    const h = roleHistory("rA", 30, "2026-10-01");
    const n = Object.fromEntries(h.people.map((x) => [x.person.id, x.n]));
    assert.deepEqual(n, { p1: 2, p2: 1, p3: 1, p4: 0 });
    assert.equal(h.people.find((x) => x.person.id === "p1").last, "2026-09-23");
    assert.equal(h.people.find((x) => x.person.id === "p4").last, null);
  });

  it("ignores shifts after today and a day someone was not Present", () => {
    load({ history: [entry("h1", "2026-09-21", ["Day", "Day"], [row("2026-09-21", "p1", "rA"), row("2026-09-22", "p2", "rA")],
      [{ date: "2026-09-22", personId: "p2", statusId: "sick_leave" }])] });
    const h = roleHistory("rA", 30, "2026-12-01");
    assert.deepEqual(h.shifts.map((s) => s.date), ["2026-09-21"]);
    assert.equal(roleHistory("rA", 30, "2026-09-21").shifts.length, 1);
    assert.equal(roleHistory("rA", 30, "2026-09-20").shifts.length, 0);
  });

  it("shows a shift with nobody on the role as empty", () => {
    load({ history: HIST() });
    const h = roleHistory("rC", 2, "2026-10-01");
    assert.deepEqual(h.shifts.map((s) => s.people.length), [0, 0]);
  });
});

describe("H85 suggestions", () => {
  it("never-done first, then longest ago", () => {
    load({ history: HIST() });                       /* Alpha: p1 last 23 Sep, p2 22 Sep, p3 24 Sep, p4 never */
    const s = suggestForRole(0, "rA");
    assert.deepEqual(s.map((x) => x.person.id), ["p4", "p2", "p1"]);
    assert.equal(s[0].lastDone, null);
    assert.equal(s[1].lastDone, "2026-09-22");
  });

  it("ties on date go to whoever has done it fewer times in 12 months", () => {
    load({ history: [entry("h1", "2026-09-21", ["Day", "Day", "Day"], [
      row("2026-09-21", "p1", "rA"), row("2026-09-22", "p1", "rA"), row("2026-09-23", "p1", "rA"), row("2026-09-23", "p2", "rA"),
      row("2026-09-21", "p3", "rA"), row("2026-09-22", "p3", "rA"), row("2026-09-23", "p3", "rA"), row("2026-09-21", "p4", "rA"), row("2026-09-22", "p4", "rA"), row("2026-09-23", "p4", "rA")
    ])] });
    const ids = suggestForRole(0, "rA", 4).map((x) => x.person.id);
    assert.equal(ids[0], "p2");                      /* 1 time, same last date as the others */
  });

  it("offers at most three, only Present and qualified people", () => {
    load({ history: HIST() });
    block().attendance = [{ date: "2026-10-23", personId: "p4", statusId: "sick_leave" }];
    M.D().personRoles = M.D().personRoles.filter((x) => !(x.personId === "p2" && x.roleId === "rA"));
    const ids = suggestForRole(0, "rA", 3).map((x) => x.person.id);
    assert.deepEqual(ids.sort(), ["p1", "p3"]);
  });

  it("prefers people with no role today, then those on an optional role, then those on an essential one", () => {
    load({
      history: HIST(),
      assignments: [row("2026-10-23", "p1", "rB"), row("2026-10-23", "p2", "rC")]    /* p3 and p4 are spare; Alpha is parked */
    });
    const s = suggestForRole(0, "rA", 4);
    assert.deepEqual(s.map((x) => x.person.id), ["p4", "p3", "p2", "p1"]);
    assert.deepEqual(s.map((x) => x.tier), [0, 0, 1, 2]);
  });

  it("counts earlier days of the same block as done", () => {
    load({ history: [], assignments: [row("2026-10-23", "p1", "rA")] });
    const s = suggestForRole(1, "rA", 4);
    assert.equal(s[s.length - 1].person.id, "p1");
    assert.equal(s[s.length - 1].lastDone, "2026-10-23");
  });
});
