/**
 * H2 — a newly created role starts with everyone ticked as qualified; the manager unticks
 * the few who cannot do it (rather than ticking everyone who can).
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { stubLocalStorage, baseDoc } from "./helpers.js";

stubLocalStorage();

const { S } = await import("../src/js/state.js");
const M = await import("../src/js/model.js");
const { migrateToV2, D, qual, personById } = M;
const { actions: roleActions } = await import("../src/js/screens/roles.js");
const { actions: appActions } = await import("../src/js/app-actions.js");

const person = (id, name, extra = {}) => ({ id, name, active: true, fixedRoleId: null, ...extra });

function load() {
  S.data = migrateToV2(baseDoc({
    roles: [{ id: "r0", name: "Existing", groupId: "g1", usedAtDay: true, usedAtNight: true, hard: false, skillRestricted: false, essential: true, sortOrder: 1 }],
    people: [person("p1", "Ann"), person("p2", "Bob"), person("p3", "Cy", { active: false })],
    personRoles: [{ personId: "p1", roleId: "r0" }]
  }));
  S.dirty = false;
}

function typeRoleName(v) {
  globalThis.document = { getElementById: (id) => (id === "newRole" ? { value: v } : null) };
}

beforeEach(() => { localStorage.clear(); load(); });

describe("H2 new role defaults to everyone qualified", () => {
  it("Add role ticks every person for the new role", () => {
    typeRoleName("Escort");
    roleActions.addRole();
    const r = D().roles.find((x) => x.name === "Escort");
    assert.ok(r);
    for (const id of ["p1", "p2", "p3"]) assert.equal(qual(personById(id), r.id), true, id);
  });

  it("does not change anyone's ticks on existing roles", () => {
    typeRoleName("Escort");
    roleActions.addRole();
    assert.equal(qual(personById("p1"), "r0"), true);
    assert.equal(qual(personById("p2"), "r0"), false);
  });

  it("Paste many also ticks everyone for each new role", () => {
    globalThis.document = { getElementById: (id) => (id === "bulkText" ? { value: "Alpha\nBeta" } : null) };
    S.ui.bulk = { k: "roles" };
    appActions.doBulk();
    for (const n of ["Alpha", "Beta"]) {
      const r = D().roles.find((x) => x.name === n);
      assert.ok(r, n);
      for (const id of ["p1", "p2", "p3"]) assert.equal(qual(personById(id), r.id), true, n + id);
    }
  });
});
