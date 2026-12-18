import { esc, fmtLong } from "../util.js";
import { S } from "../state.js";
import { history, canEditHistory, canDeleteHistory, historyStart } from "../model.js";
import { rotaHTML, csvOf, editSavedRoster, deleteSavedRoster } from "../snapshot.js";
import { ph } from "../ui-kit.js";
import { download, askConfirm, toast } from "../state.js";

/** H68: Edit reopens the saved roster in the Roster editor; older-format entries are view-only. */
function editBtn(e, size) {
  return canEditHistory(e)
    ? `<button class="btn ${size}" data-act="editLog" data-l="${e.id}" title="Open this roster in the Roster editor">Edit</button>`
    : `<button class="btn ${size}" disabled title="Older saved format — view only">Edit</button>`;
}

/** H77: Delete only for forward-facing entries; historic rosters get no button. */
function deleteBtn(e) {
  return canDeleteHistory(e)
    ? ` <button class="btn btn-xs btn-outline btn-error" data-act="delLog" data-l="${e.id}" title="Remove this planned roster from the Log">Delete</button>`
    : "";
}

export function vLog() {
  const log = history();
  if (S.ui.viewLog) {
    const e = log.find((x) => x.id === S.ui.viewLog);
    if (e && e.snap) {
      const snap = e.snap.savedBy || !e.savedBy ? e.snap : { ...e.snap, savedBy: e.savedBy };
      const sub = e.savedBy ? `Saved by ${esc(e.savedBy)}` : "";
      return `${ph("Saved rota", sub, `<button class="btn btn-outline" data-act="backLog">Back to log</button>${editBtn(e, "btn-outline")}<button class="btn btn-primary" data-act="print">Print in colour</button><button class="btn btn-outline btn-primary" data-act="savePdf" title="Save as a PDF file, no printer needed">Save as PDF</button>`)}<div class="overflow-x-auto">${rotaHTML(snap)}</div>`;
    }
  }
  const rows = log.slice().reverse().map((e) => {
    const by = e.savedBy || (e.snap && e.snap.savedBy) || "";
    return `<tr><td>${esc(fmtLong(e.startDate || e.start))}</td><td>${esc(new Date(e.savedAt).toLocaleString("en-IE"))}</td><td>${esc(by || "—")}</td><td class="whitespace-nowrap"><button class="btn btn-xs" data-act="viewLog" data-l="${e.id}">View</button> ${editBtn(e, "btn-xs")} <button class="btn btn-xs" data-act="csvLog" data-l="${e.id}">CSV</button>${deleteBtn(e)}</td></tr>`;
  }).join("");
  return `${ph("Log", 'Every rota you saved with "Save to log". Export to CSV to open in Excel.', `<button class="btn btn-outline" data-act="csvLog" data-l="" ${log.length ? "" : "disabled"}>Export all as CSV</button>`)}
   <div class="card bg-base-100 shadow-sm border border-base-300 overflow-x-auto"><table class="table"><thead><tr><th>Block starting</th><th>Saved</th><th>Manager</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="opacity-70">Nothing saved yet.</td></tr>'}</tbody></table></div>`;
}

export const actions = {
  viewLog: (a) => { S.ui.viewLog = a.l; },
  backLog: () => { S.ui.viewLog = null; },
  editLog: (a) => editSavedRoster(a.l),
  delLog: (a) => {
    const e = history().find((x) => x.id === a.l);
    if (!e || !canDeleteHistory(e)) { toast("A roster whose dates have passed can't be deleted."); return; }
    askConfirm("Delete this roster?", "The saved roster for the block starting " + historyStart(e) + " will be removed from the Log. This can't be undone.", "Delete", () => {
      if (deleteSavedRoster(a.l)) toast("Roster deleted from the Log.");
    });
  },
  csvLog: (a) => {
    const log = history();
    const es = a.l ? log.filter((e) => e.id === a.l) : log;
    download("shift-log.csv", csvOf(es), "text/csv");
  }
};
