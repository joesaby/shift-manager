import { esc, icon } from "../util.js";
import { S } from "../state.js";
import { D, hasRoster, unitName, filesRole, qual } from "../model.js";
import { ph } from "../ui-kit.js";
import { hasWorkspace, workspaceName, supportsWorkspace } from "../workspace.js";
import { getSessionUser } from "../audit.js";
import { RULES, helpHtml, LOOKBACK_MONTHS } from "../rules.js";

function setupStep(done, label, screen, hint) {
  const go = screen ? `type="button" data-act="nav" data-s="${screen}"` : "";
  const tag = screen ? "button" : "div";
  return `<${tag} ${go} class="home-step ${done ? "is-done" : ""}">
    <span class="home-step-mark">${done ? "✓" : "·"}</span>
    <span class="min-w-0">
      <span class="block font-semibold text-sm leading-tight">${label}</span>
      <span class="block text-xs opacity-60 mt-0.5">${hint}</span>
    </span>
  </${tag}>`;
}

/* H73: optional step — Files only works once a role is ticked Files role and people are ticked for it. */
export function filesStep() {
  const fr = filesRole();
  if (!fr) return setupStep(false, "Files role", "rol", "Optional — tick Files role on Roles");
  const n = D().people.filter((p) => p.active !== false && qual(p, fr.id)).length;
  return n ? setupStep(true, "Files role", "rol", n + (n === 1 ? " person can" : " people can") + " do Files")
    : setupStep(false, "Files role", "ppl", "Tick Files for people on People (Select all)");
}

function blockCard(n, key, title, caption, screen) {
  return `<button type="button" data-act="nav" data-s="${screen}" class="home-block">
    <div class="home-block-top">
      <span class="home-block-num">${n}</span>
      <span class="opacity-70">${icon(key)}</span>
    </div>
    <div>
      <div class="font-semibold text-lg leading-tight">${title}</div>
      <p class="text-sm opacity-70 mt-1 mb-0">${caption}</p>
    </div>
    <div class="text-sm text-primary font-medium">Open →</div>
  </button>`;
}

export function vStart() {
  const nR = D().roles.length, nP = D().people.length;
  const unit = (D().meta && D().meta.unitName) || "";
  const hasUnit = !!unit.trim();
  const rosterOk = hasRoster();
  const ws = hasWorkspace();
  const wsLabel = ws ? workspaceName() : null;
  const manager = getSessionUser() || "";

  let folderBit;
  if (ws) {
    folderBit = `<div class="flex flex-wrap items-center gap-2">
      <span class="badge badge-ghost gap-1">Folder connected</span>
      <span class="font-semibold">${esc(wsLabel)}</span>
      <button type="button" class="btn btn-xs btn-ghost" data-act="changeFolder">Change folder</button>
    </div>`;
  } else if (S.ui.wsStatus === "reconnect") {
    folderBit = `<div class="flex flex-wrap items-center gap-2">
      <span class="badge badge-warning gap-1">Folder needs reconnect</span>
      <button type="button" class="btn btn-xs btn-warning" data-act="reconnectFolder">Reconnect</button>
    </div>`;
  } else if (supportsWorkspace()) {
    folderBit = `<div class="flex flex-wrap items-center gap-2">
      <span class="badge badge-ghost gap-1">No folder yet</span>
      <button type="button" class="btn btn-xs btn-primary" data-act="chooseFolder">Choose folder</button>
      <button type="button" class="btn btn-xs btn-ghost" data-act="open">Open file</button>
    </div>`;
  } else {
    folderBit = `<div class="flex flex-wrap items-center gap-2">
      <span class="badge badge-ghost gap-1">Use Open / Save file</span>
      <button type="button" class="btn btn-xs btn-ghost" data-act="open">Open file</button>
      <button type="button" class="btn btn-xs btn-primary" data-act="save">Save file</button>
    </div>`;
  }

  const badges = [
    `<span class="badge badge-ghost badge-sm">${hasUnit ? "Unit set" : "No unit"}</span>`,
    `<span class="badge badge-ghost badge-sm">${nR} role${nR === 1 ? "" : "s"}</span>`,
    `<span class="badge badge-ghost badge-sm">${nP} people</span>`,
    `<span class="badge badge-ghost badge-sm">${rosterOk ? "Roster ready" : "No roster"}</span>`
  ].join(" ");

  const statusStrip = `<div class="card bg-base-100 shadow-sm border border-base-300">
    <div class="card-body gap-3 py-3">
      <div class="home-status">
        <div class="home-status-main">
          <div class="text-xs font-semibold uppercase tracking-wide opacity-50">This workspace</div>
          ${folderBit}
          <div class="flex flex-wrap gap-1.5">${badges}</div>
          ${hasUnit
            ? `<div id="unitShowingAs" class="text-sm opacity-70">Showing as <b>${esc(unitName())}</b> on roster and print.</div>`
            : `<div id="unitShowingAs" class="text-sm opacity-70">Set a unit name so printed rotas show which station this is.</div>`}
        </div>
        <div class="home-status-fields">
          <label class="form-control home-status-unit">
            <span class="label-text font-semibold">Station name</span>
            <input id="stationName" class="input input-bordered w-full" placeholder="e.g. Cedar Quay" value="${esc((D().meta && D().meta.stationName) || "")}" data-ch="stationName" autocomplete="organization">
          </label>
          <label class="form-control home-status-unit">
            <span class="label-text font-semibold">Unit name</span>
            <input id="unitName" class="input input-bordered w-full" placeholder="e.g. Cedar Quay" value="${esc(unit)}" data-ch="unitName" autocomplete="organization">
          </label>
          <div class="form-control home-status-unit">
            <span class="label-text font-semibold">Manager name</span>
            <div class="flex gap-2">
              <input id="managerNameDisplay" class="input input-bordered w-full" value="${esc(manager)}" placeholder="Not set" readonly>
              <button type="button" class="btn btn-outline shrink-0" data-act="editManagerName">${manager ? "Change" : "Set"}</button>
            </div>
            <span class="label-text-alt opacity-60 mt-1">Audit log + new Save roster. Past rotas keep the name they were saved with.</span>
          </div>
        </div>
      </div>
    </div>
  </div>`;

  const thisBlock = `<div>
    <h2 class="text-lg font-semibold tracking-tight mb-1">This block</h2>
    <p class="text-sm opacity-70 mb-3">Every four days — work left to right.</p>
    <div class="home-blocks">
      ${blockCard(1, "att", "Attendance", "Dates, Day/Night, who is Present.", "att")}
      ${blockCard(2, "ros", "Roster", "Generate once, then edit the person × day view (swap, Save roster, print).", "ros")}
    </div>
  </div>`;

  const setup = `<div>
    <h2 class="text-lg font-semibold tracking-tight mb-1">Set up this unit</h2>
    <p class="text-sm opacity-70 mb-3">Once per unit folder. Tick marks update as you go.</p>
    <div class="home-steps">
      ${setupStep(hasUnit, "Unit name", null, hasUnit ? esc(unitName()) : "Type it on the right")}
      ${setupStep(ws || !supportsWorkspace(), "Folder", null, ws ? esc(wsLabel) : "Choose folder (top bar)")}
      ${setupStep(nR > 0, "Roles", "rol", nR ? nR + " defined" : "Add duty roles")}
      ${setupStep(nP > 0, "People", "ppl", nP ? nP + " on the team" : "Add the team")}
      ${filesStep()}
      ${setupStep(rosterOk, "First roster", "att", rosterOk ? "Generated" : "Generate from Attendance")}
    </div>
  </div>`;

  const folders = `<div class="card bg-base-100 shadow-sm border border-base-300">
    <div class="card-body gap-3">
      <h2 class="card-title text-base">Folders = units</h2>
      <div class="home-folders">
        <div class="home-folders-tree">
          <div class="opacity-60">rotas/</div>
          <div class="pl-4 mt-1">├── <span class="font-semibold text-primary">cedar-quay</span> <span class="opacity-50">← this unit’s data</span></div>
          <div class="pl-4">└── <span class="font-semibold text-primary">harbour-bridge</span> <span class="opacity-50">← other unit</span></div>
        </div>
        <div class="home-folders-copy space-y-2">
          <p class="mb-0"><b>One folder per unit.</b> People, roles, unit name, and rotas all live in that folder.</p>
          <p class="mb-0">To switch units: finish saving, then <b>Change folder</b> (or Open the other file). Do not mix two units in one folder.</p>
        </div>
      </div>
    </div>
  </div>`;

  const collapses = `<div>
    <details class="home-details">
      <summary>How generate works</summary>
      <div class="home-details-body">
        <ol class="list-decimal ml-5 space-y-2">
          ${RULES.map((r) => `<li>${helpHtml(r.help)}</li>`).join("\n          ")}
        </ol>
        <p class="text-xs opacity-60 mt-2 mb-0">Over time the counts on <b>Duty stats</b> even out. Leave and sickness mean they won't always match exactly. Only rosters saved to the Log in the last ${LOOKBACK_MONTHS} months are counted, so press <b>Save roster</b> every block.</p>
      </div>
    </details>
    <details class="home-details">
      <summary>Keeping the data on a shared drive or SharePoint</summary>
      <div class="home-details-body">
        <p class="mb-2">Keep Shift Manager itself on this computer (the Desktop is fine) and put only the <b>data folder</b> in the shared place. Choose folder can't open a web address, and the browser refuses drive or site "roots" with <i>"contains system files"</i>.</p>
        <ol class="list-decimal ml-5 space-y-2">
          <li><b>Give the shared folder a drive letter.</b> In File Explorer click <b>This PC</b>, then the three dots <b>(…)</b> and <b>Map network drive</b>. Pick a letter (for example Z:), paste the folder's path and click <b>Finish</b>.</li>
          <li><b>SharePoint or Teams library instead?</b> Open the library in the browser and click <b>Sync</b>. It then appears in File Explorer under <b>OneDrive - your organisation</b>. Right-click the folder and choose <b>Always keep on this device</b>.</li>
          <li><b>Network folder already in Windows?</b> Look at the address bar in File Explorer. If it starts with <code>\\\\</code> (two backslashes, e.g. <code>\\\\server@SSL\\…</code>) the browser can refuse it with <i>"contains system files"</i>, even for a sub-folder. Give that same folder a drive letter (step 1 above, using that path) and choose the folder through the letter (for example <code>Z:\\Unit D data</code>). If it is still refused, use <b>Save file</b> and <b>Open file</b>.</li>
          <li>Inside that drive or synced folder, <b>make a new folder for the unit</b> (for example <i>Unit D data</i>) and click <b>Choose folder</b> on that new folder, not on the drive or library itself.</li>
          <li>Still refused? Use <b>Save file</b> and <b>Open file</b> and save into the shared folder instead.</li>
        </ol>
        <p class="text-xs opacity-60 mt-2 mb-0">Only one person should use a unit's data at a time, or you can end up with two conflicting copies. Microsoft's help: search "map a network drive in Windows" and "sync SharePoint files" on support.microsoft.com.</p>
      </div>
    </details>
    <details class="home-details">
      <summary>Tips</summary>
      <div class="home-details-body">
        <ul class="list-disc ml-5 space-y-2 mb-0">
          <li><b>Clear everything</b> wipes in-app data and the browser backup — not a JSON file already saved elsewhere.</li>
          <li>Older data files open fine; the app upgrades them on open.</li>
          <li>Chrome or Edge is best for Choose folder. Open / Save file works in other modern browsers.</li>
          <li>No printer or "Print to PDF"? Use <b>Save as PDF</b> beside Print on Roster and in the Log, or <b>PDF</b> beside a day's briefing sheet. The file goes to your Downloads folder.</li>
          <li>Opening the HTML by double-click (<code>file://</code>) is fine; use Choose folder or Open file for data.</li>
          <li>Workspace saves also write under <code>backups/</code>. Keep the folder on a shared drive that is already backed up.</li>
        </ul>
      </div>
    </details>
  </div>`;

  const footer = `<div class="flex flex-wrap items-center gap-2 pt-2" style="border-top:1px solid oklch(var(--bc)/.12)">
    <button type="button" class="btn btn-outline btn-error btn-sm" data-act="askClear">Clear everything</button>
    <span class="text-xs opacity-50 ml-auto">Nothing is sent over the internet.</span>
  </div>`;

  return `${ph("Home", "Set up a unit folder once. Run Attendance → Roster → Print every block.")}
    <div class="home-stack">
      ${statusStrip}
      ${thisBlock}
      ${setup}
      ${folders}
      ${collapses}
      ${footer}
    </div>`;
}

export const actions = {};

export const changes = {
  stationName: (v) => {
    if (!D().meta) D().meta = {};
    D().meta.stationName = String(v || "");
  },
  unitName: (v) => {
    if (!D().meta) D().meta = {};
    D().meta.unitName = String(v || "");
  }
};
