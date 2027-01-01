import { uid, LKEY } from "./util.js";
import { navCollapsed, setNavCollapsed } from "./ui-kit.js";
import { S, touch, toast, askConfirm, openFile, saveFile, applyLoaded } from "./state.js";
import { D, emptyData, qualifyEveryone } from "./model.js";
import { pickWorkspace, reconnectWorkspace, hasWorkspace, readWorkspaceData, disconnectWorkspace } from "./workspace.js";
import { setSessionUser, getSessionUser, logAudit } from "./audit.js";

export const actions = {
  toggleNav: () => { setNavCollapsed(!navCollapsed()); },
  nav: (a) => { S.ui.screen = a.s === "help" ? "start" : (a.s === "prt" ? "ros" : a.s); S.ui.sel = null; S.ui.viewLog = null; },
  open: () => { openFile(); },
  save: () => { saveFile(); },
  askClear: () => askConfirm("Clear everything?", "This removes all people, roles and saved rotas from the app. A data file you saved earlier is not affected.", "Clear everything", () => {
    S.data = emptyData(); S.handle = null; S.dirty = false;
    try { localStorage.removeItem(LKEY); } catch (e) { /* ignore */ }
    S.ui.screen = "start";
  }),

  bulk: (a) => { S.ui.bulk = { k: a.k }; },
  closeBulk: () => { S.ui.bulk = null; },
  doBulk: () => {
    const lines = (document.getElementById("bulkText").value || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    if (S.ui.bulk.k === "people") lines.forEach((n) => D().people.push({ id: uid(), name: n, active: true, fixedRoleId: null, employeeNo: "", shoulderNo: "" }));
    else lines.forEach((n) => {
      const role = {
        id: uid(), name: n, groupId: D().groups[0] ? D().groups[0].id : "",
        color: "#BFDBFE", usedAtDay: true, usedAtNight: true, hard: false, skillRestricted: false, essential: true, sortOrder: D().roles.length + 1
      };
      D().roles.push(role);
      qualifyEveryone(role.id);
    });
    S.ui.bulk = null; touch(); toast(lines.length + " added");
  },

  closeConfirm: () => { S.ui.confirm = null; },
  doConfirm: () => { const c = S.ui.confirm; S.ui.confirm = null; c.fn(); },

  /* First-run or explicit folder pick. If we don't know who's using the app yet,
     stash what to do next and show the name prompt first - submitSessionUser()
     below picks this back up once a name is entered. */
  chooseFolder: async () => {
    try {
      await pickWorkspace();
      if (!getSessionUser()) { S.ui.namePrompt = { pending: "connect" }; return; }
      await afterWorkspaceConnected();
    } catch (e) { if (e && e.name !== "AbortError") toast("Could not open that folder (" + (e.name || "Error") + "). Try a new sub-folder inside it, not the drive itself."); }
  },
  changeFolder: async () => {
    try {
      await pickWorkspace();
      await afterWorkspaceConnected();
    } catch (e) { if (e && e.name !== "AbortError") toast("Could not open that folder (" + (e.name || "Error") + "). Try a new sub-folder inside it, not the drive itself."); }
  },
  reconnectFolder: async () => {
    const ok = await reconnectWorkspace();
    if (!ok) { toast("Could not reconnect. Choose the folder again."); return; }
    if (!getSessionUser()) { S.ui.namePrompt = { pending: "connect" }; return; }
    await afterWorkspaceConnected();
  },
  submitSessionUser: async () => {
    const el = document.getElementById("sessionUserInput"); const n = el && el.value.trim();
    if (!n) return;
    setSessionUser(n);
    const pending = S.ui.namePrompt && S.ui.namePrompt.pending;
    S.ui.namePrompt = null;
    if (pending === "edit") { toast("Manager name updated"); return; }
    if (pending === "connect" && hasWorkspace()) await afterWorkspaceConnected();
  },
  editManagerName: () => { S.ui.namePrompt = { pending: "edit" }; },
  closeNamePrompt: () => { S.ui.namePrompt = null; }
};

async function afterWorkspaceConnected() {
  S.ui.wsStatus = "connected";
  let text = null;
  try { text = await readWorkspaceData(); }
  catch (e) {
    /* Unreadable (drive offline, no access): stay disconnected so nothing is overwritten. */
    disconnectWorkspace();
    S.ui.wsStatus = "none";
    toast("Could not read that folder (" + ((e && e.name) || "Error") + "). Check the drive is connected and you can open it in File Explorer, then choose it again. Nothing was changed.");
    return;
  }
  if (text) {
    applyLoaded(text, null, "workspace data file");
  } else {
    touch();
    logAudit("DATA_OPENED", "workspace connected (new, empty folder)");
  }
  toast("Workspace folder connected");
}
