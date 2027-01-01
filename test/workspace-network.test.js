/**
 * H16 / H26 — workspace folder on a network drive: a failed read must never look like an
 * empty folder (the next autosave would overwrite real data), and a failed save must be reported.
 */
import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";

globalThis.window = globalThis.window || {};
const ws = await import("../src/js/workspace.js");

const err = (name) => Object.assign(new Error(name), { name });

function fakeDir({ main, mainError, backups = null, writeError }) {
  return {
    name: "Unit D data",
    async getFileHandle(name, opts) {
      if (name === "shift-manager-data.json" && opts && opts.create === false) {
        if (mainError) throw mainError;
        if (main == null) throw err("NotFoundError");
        return { getFile: async () => ({ text: async () => main }) };
      }
      if (writeError) throw writeError;
      return { createWritable: async () => ({ write: async () => {}, close: async () => {} }) };
    },
    async getDirectoryHandle(name, opts) {
      if (writeError) throw writeError;
      if (backups) return backups;
      if (opts && opts.create) {
        return {
          async getFileHandle() { return { createWritable: async () => ({ write: async () => {}, close: async () => {} }) }; },
          async *entries() {},
          async removeEntry() {}
        };
      }
      throw err("NotFoundError");
    }
  };
}

describe("H16 workspace read on a network drive", () => {
  beforeEach(() => ws.setWorkspaceHandleForTest(null));

  it("returns the file text when present", async () => {
    ws.setWorkspaceHandleForTest(fakeDir({ main: '{"a":1}' }));
    assert.equal(await ws.readWorkspaceData(), '{"a":1}');
  });

  it("returns null for a genuinely new folder (file and backups not found)", async () => {
    ws.setWorkspaceHandleForTest(fakeDir({ main: null }));
    assert.equal(await ws.readWorkspaceData(), null);
  });

  it("throws, not null, when the drive cannot be read", async () => {
    ws.setWorkspaceHandleForTest(fakeDir({ mainError: err("NotReadableError") }));
    await assert.rejects(() => ws.readWorkspaceData(), /NotReadableError/);
  });
});

describe("H26 workspace save failure is reported", () => {
  it("returns false and records the error name", async () => {
    ws.setWorkspaceHandleForTest(fakeDir({ main: "{}", writeError: err("NoModificationAllowedError") }));
    assert.equal(await ws.writeWorkspaceData("{}"), false);
    assert.equal(ws.lastWorkspaceError(), "NoModificationAllowedError");
  });

  it("clears the error after a good save", async () => {
    ws.setWorkspaceHandleForTest(fakeDir({ main: "{}" }));
    assert.equal(await ws.writeWorkspaceData("{}"), true);
    assert.equal(ws.lastWorkspaceError(), "");
  });
});
