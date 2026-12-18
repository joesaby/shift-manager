import { esc, fmt, fmtLong, STAT, SBG, icon, applyNoteFormat } from "../util.js";
import { S, toast, askConfirm, render, touch } from "../state.js";
import {
  D, block, hasRoster, isStale, roleColor,
  personById, isPresent, qual, roleOfPerson, rosterDays, vacatedEssential, openRolesForDay, unassignedReason,
  unitName, activePeople, statusCountsForDay, canRegenerate, isFilesRole, lastFilesDate,
  addBorrowed, removeBorrowed, setOvertime, setOvertimeDay, overtimeDaysOf, overtimeTickDates,
  addNote, updateNote, deleteNote, notesForDay, dayLabels, setWaived, waivedRolesForDay, essentialOn, dateOf, roleById
} from "../model.js";
import { buildSnapshot, overtimeLabel, saveRoster as persistRoster, isRosterUnsaved, printFitStyle, buildDayBrief, dayBriefHTML, headerBlock, shiftLabel } from "../snapshot.js";
import { generate as generateRoster, swapPeople, assignRoleToPerson, assignParkedRole, unassignPerson, canTakeParkedRole, canDropPersonOnPerson } from "../generator.js";
import { ph, noPeople, printBorders, setPrintBorders, tallyLabels, toggleTallyLabel } from "../ui-kit.js";
import { logAudit } from "../audit.js";
import { exportPdf } from "../pdfexport.js";
import { LOGO_DATA_URI } from "../../assets/logo.js";

export function rosterWarn(d, rid, pid) {
  const p = personById(pid); if (!p) return "Person removed";
  if (!isPresent(p, d)) return "Not present";
  if (!qual(p, rid)) return "Not qualified";
  if (p.fixedRoleId && p.fixedRoleId !== rid) return "Only does another role";
  return "";
}

const headerHTML = headerBlock;

/** Interactive person × day roster (unified former Print + Roster). */
/** Unfilled roles this person can take on day d (essential first), as a screen-only "Add role" select. */
const NO_OPTION_HINT = {
  "none-open": "No unfilled role left for anyone today",
  "not-eligible": "Not marked Present today",
  "not-qualified": "Not qualified for the roles still open today"
};

/** H80: screen-only OT ticks for a team member — on Sundays (and any day already ticked); the printed tag then reads "Overtime Sunday". */
function otTicks(pid, days) {
  const on = overtimeDaysOf(pid);
  const show = overtimeTickDates(pid);
  if (!show.length) return "";
  return `<span class="team-ot no-print" title="Tick if this person is on overtime — prints Overtime and the day beside the name">OT ${days.filter((d) => show.includes(d.iso)).map((d) => `<label class="borrowed-ot" title="Overtime on ${esc(d.label)}"><input type="checkbox" data-act="toggleOvertimeDay" data-p="${pid}" data-date="${d.iso}"${on.includes(d.iso) ? " checked" : ""} aria-label="Overtime on ${esc(d.label)}">${esc(d.label.slice(0, 3))}</label>`).join("")}</span>`;
}

function addRoleSelect(d, pid, borrowed) {
  const open = openRolesForDay(d).filter((r) => canTakeParkedRole(d, r.id, pid));
  /* H76: a borrowed person is blank, not "Unassigned", on days they are not used. */
  const label = borrowed ? "Add role" : "Unassigned";
  if (!open.length) {
    if (borrowed) return `<span class="spare-empty no-print" title="${esc(NO_OPTION_HINT["none-open"])}">—</span>`;
    const hint = NO_OPTION_HINT[unassignedReason(d, pid)] || "";
    return `<span class="spare-empty" title="${esc(hint)}">Unassigned</span>`;
  }
  const opts = open
    .sort((a, b) => (essentialOn(a, dateOf(d)) ? 0 : 1) - (essentialOn(b, dateOf(d)) ? 0 : 1))
    .map((r) => `<option value="${r.id}">${esc(r.name)}${essentialOn(r, dateOf(d)) ? "" : " (optional)"}</option>`).join("");
  return `<select class="select select-bordered select-xs no-print" data-ch="addRole" data-d="${d}" data-p="${pid}" aria-label="Add a role for this day"><option value="">${label}</option>${opts}</select>${borrowed ? "" : '<span class="spare-empty role-print-only">Unassigned</span>'}`;
}

export function vRos() {
  if (!D().people.length) return noPeople();
  if (!hasRoster()) {
    return `${ph("2. Roster", "")}<div role="alert" class="alert"><span>No roster yet.</span><button class="btn btn-sm btn-primary" data-act="generate">Generate roster</button></div>`;
  }

  const snap = buildSnapshot();
  const ros = rosterDays();
  const sel = S.ui.sel;
  if (S.ui.rowSel && !snap.people.some((p) => p.id === S.ui.rowSel)) S.ui.rowSel = null;
  const rowSel = S.ui.rowSel;
  const dragPid = S.ui.dragPid || null;
  const dragRole = S.ui.dragRole || null;
  const dragDay = S.ui.dragDay;

  const vacatedCount = (snap.vacated || []).reduce((n, day) => n + day.length, 0);
  const unfBits = snap.days.map((d, i) => (snap.unfilled[i] && snap.unfilled[i].length) ? `${d.label}: ${snap.unfilled[i].join(", ")}` : "").filter(Boolean);
  const unsaved = isRosterUnsaved();

  const regenOk = canRegenerate();
  const genBtn = regenOk
    ? `<button class="btn btn-ghost btn-sm" data-act="askRegenerate" title="Reshuffles everyone and discards manual edits">Start over / Regenerate</button>`
    : `<span class="badge badge-neutral no-print" title="This block has passed. Cells can be corrected, but the roster can't be regenerated.">Past roster · corrections only</span>`;
  const unsavedBadge = unsaved ? `<span class="badge badge-unsaved no-print" title="This roster is not saved to the Log yet — press Save roster">Unsaved changes</span>` : `<span class="badge badge-ghost no-print">Saved</span>`;
  const printBtn = unsaved
    ? `<button class="btn btn-sm btn-primary" data-act="saveAndPrint">Save &amp; print</button>`
    : `<button class="btn btn-sm btn-primary" data-act="print">Print in colour</button>`;
  const pdfBtn = `<button class="btn btn-sm btn-outline btn-primary" data-act="savePdf" title="Save the roster as a PDF file, no printer needed">Save as PDF</button>`;
  const bordersToggle = `<label class="label cursor-pointer gap-2 py-0" title="Print black grid lines around every cell"><input type="checkbox" class="checkbox checkbox-sm" data-act="togglePrintBorders"${printBorders() ? " checked" : ""}><span class="label-text text-sm">Black borders</span></label>`;
  const tally = tallyLabels();
  const tallyMenu = `<span class="tally-wrap"><button type="button" class="btn btn-sm btn-outline" data-act="toggleTallyMenu" aria-expanded="${!!S.ui.tallyOpen}">Tally${tally.length ? " (" + tally.length + ")" : ""} ▾</button>${S.ui.tallyOpen
    ? `<div id="tallyMenu" class="tally-menu" role="group" aria-label="Attendance counts to show under each day">${STAT.map((l) =>
      `<label class="label cursor-pointer justify-start gap-2 py-1"><input type="checkbox" class="checkbox checkbox-sm" data-act="toggleTally" data-l="${esc(l)}"${tally.indexOf(l) >= 0 ? " checked" : ""}><span class="label-text text-sm">${esc(l)}</span></label>`).join("")}</div>`
    : ""}</span>`;
  const tallyRow = tally.length
    ? `<tfoot><tr class="tally-row"><td class="p-2 text-xs font-semibold stickycol">Tally</td><td class="numcol" colspan="2"></td>${snap.days.map((day, d) => {
      const c = Object.fromEntries(statusCountsForDay(d).map((x) => [x.label, x.n]));
      return `<td class="p-1 text-center text-xs">${tally.map((l) => `<div class="tally-line" style="background:${SBG[l]}"><span>${esc(l)}</span> <b>${c[l] || 0}</b></div>`).join("")}</td>`;
    }).join("")}</tr></tfoot>`
    : "";
  const actionsBar = `${unsavedBadge}${genBtn}<button class="btn btn-sm btn-outline btn-primary" data-act="saveRoster">Save roster</button>${tallyMenu}${bordersToggle}${pdfBtn}${printBtn}`;

  const unit = (unitName() || "").trim();
  const firstDay = snap.days[0]; const lastDay = snap.days[snap.days.length - 1];
  const toolbar = `<div class="roster-toolbar no-print"><h1 class="text-xl font-bold tracking-tight">Roster</h1>${unit
    ? `<span class="text-sm font-semibold">${esc(unit)}</span>`
    : '<span class="text-sm opacity-60">No unit name — set it on <a class="link link-primary" data-act="nav" data-s="start">Home</a></span>'}<span class="text-sm opacity-70">${esc(fmt(firstDay.iso))} – ${esc(fmtLong(lastDay.iso))}</span><span class="roster-toolbar-actions">${actionsBar}</span></div>`;

  const head = snap.days.map((d) =>
    `<th class="bg-neutral text-neutral-content text-center p-2 align-bottom"><div>${esc(d.label)}</div><div class="font-normal opacity-80 text-xs">${esc(shiftLabel(d.shift))}</div></th>`
  ).join("");

  /* H59: outside the sticky/clipped day header so Print day is always visible. */
  const dayPrintBar = `<div class="no-print day-print-bar" role="group" aria-label="Print day briefing"><span class="day-print-bar-label">Briefing sheet</span>${snap.days.map((d, i) =>
    `<button type="button" class="btn btn-sm btn-outline btn-primary day-print-btn" data-act="printDay" data-d="${i}" title="Print ${esc(d.label)} sorted by role">Print ${esc(d.label)}</button><button type="button" class="btn btn-sm btn-ghost day-print-btn" data-act="pdfDay" data-d="${i}" title="Save ${esc(d.label)} briefing sheet as a PDF file">PDF</button>${notesForDay(i).length ? `<button type="button" class="btn btn-sm btn-ghost day-notes-btn" data-act="dayNotes" data-d="${i}" title="${notesForDay(i).length} note${notesForDay(i).length === 1 ? "" : "s"} for ${esc(d.label)}: view or edit" aria-label="Notes for ${esc(d.label)}">${icon("note")}<span>${notesForDay(i).length}</span></button>` : ""}`
  ).join("")}<button type="button" class="btn btn-sm btn-outline day-note-btn" data-act="openNote" title="Add a note to a shift — shown on that day's briefing sheet, not on the printed roster">Create note</button></div>`;
  const parkingRow = `<tr class="unalloc-row parking-row no-print"><td class="p-2 text-xs font-semibold stickycol"><span class="opacity-70">Parking lot</span></td><td class="numcol p-1" colspan="2"></td>${snap.days.map((day, d) => {
    const items = vacatedEssential(d);
    /* H83: roles marked not essential for this shift only, with a way back. */
    const waivedBits = waivedRolesForDay(d).map((r) => `<span class="parking-waived">${esc(r.name)} <button type="button" class="btn btn-ghost btn-xs" data-act="unwaive" data-d="${d}" data-r="${r.id}" title="Make ${esc(r.name)} essential again for this shift">Make essential</button></span>`).join("");
    const waivedNote = waivedBits ? `<div class="no-print parking-waived-row"><span class="opacity-70">Not essential this shift:</span> ${waivedBits}</div>` : "";
    if (!items.length) {
      return `<td class="p-1 unalloc-cell parking-empty" data-drop-day="${d}"><span class="parking-ok">All essential roles covered</span>${waivedNote}</td>`;
    }
    const chips = items.map((it) => {
      const role = D().roles.find((r) => r.id === it.roleId);
      const color = roleColor(role);
      const was = it.wasName ? ` — was: ${esc(it.wasName)}` : "";
      const selRole = sel && sel.kind === "role" && +sel.d === d && sel.r === it.roleId;
      return `<button type="button" class="unalloc-chip ${selRole ? "unalloc-chip-sel" : ""}" style="border-left:4px solid ${color}" draggable="true" data-drag-role="${it.roleId}" data-drag-day="${d}" data-act="pickRole" data-d="${d}" data-r="${it.roleId}" title="Drag onto a person to assign">${esc(it.name)}${was}</button><button type="button" class="btn btn-ghost btn-xs parking-waive" data-act="askWaive" data-d="${d}" data-r="${it.roleId}" title="Do not require ${esc(it.name)} on this shift" aria-label="Not essential this shift: ${esc(it.name)}">Not needed</button><button type="button" class="btn btn-ghost btn-xs parking-waive" data-act="suggest" data-d="${d}" data-r="${it.roleId}" title="Suggest who could fill ${esc(it.name)}" aria-label="Suggest someone for ${esc(it.name)}">Suggest</button>`;
    }).join(" ");
    return `<td class="p-1 unalloc-cell" data-drop-day="${d}"><div class="parking-chips">${chips}</div>${waivedNote}</td>`;
  }).join("")}</tr>`;

  const lastSupIdx = snap.people.reduce((m, p, i) => (p.supervisor ? i : m), -1);
  const rows = snap.people.map((p, pi) => {
    const cells = snap.cells[pi].map((c, d) => {
      const myRole = ros ? roleOfPerson(ros[d], p.id) : null;
      const selected = sel && sel.kind === "person" && sel.p === p.id && +sel.d === d;
      const personHot = dragPid && +dragDay === d && dragPid !== p.id && canDropPersonOnPerson(d, dragPid, p.id);
      const chipHot = dragRole && +dragDay === d && canTakeParkedRole(d, dragRole, p.id);
      const selHot = sel && sel.kind === "person" && +sel.d === d && sel.p !== p.id && canDropPersonOnPerson(d, sel.p, p.id);
      const chipSelHot = sel && sel.kind === "role" && +sel.d === d && canTakeParkedRole(d, sel.r, p.id);
      const hot = personHot || chipHot || selHot || chipSelHot;
      const dimChip = dragRole && +dragDay === d && !canTakeParkedRole(d, dragRole, p.id);
      const dimPerson = dragPid && +dragDay === d && dragPid !== p.id && !canDropPersonOnPerson(d, dragPid, p.id);

      if (c.kind === "supervision") {
        return `<td class="p-2 text-center text-sm font-medium" style="background:${c.color};color:#1f2937">${esc(c.text)}</td>`;
      }

      if (c.kind === "status") {
        return `<td class="p-2 text-center text-sm font-medium ${dimChip || dimPerson ? "drop-dim" : ""}" style="background:${c.color};color:#1f2937">${esc(c.text)}${c.wasRole ? `<div class="text-xs font-normal opacity-70 no-print">was: ${esc(c.wasRole)}</div>` : ""}</td>`;
      }

      if (c.kind === "spare") {
        return `<td class="p-1 text-center rostercell ${selected ? "cell-sel" : ""} ${hot ? "drop-hot" : ""} ${dimChip || dimPerson ? "drop-dim" : ""}" data-drop-person="${p.id}" data-drop-day="${d}" style="background:#ffffff">
          <div class="roster-cell-inner">
            <button type="button" class="drag-handle no-print" draggable="true" data-drag-person="${p.id}" data-drag-day="${d}" data-act="pickPerson" data-d="${d}" data-p="${p.id}" title="Drag or click to swap" aria-label="Select ${esc(p.name)}">⋮⋮</button>
            ${addRoleSelect(d, p.id, p.borrowed)}
          </div>
        </td>`;
      }

      const w = myRole ? rosterWarn(d, myRole, p.id) : "";
      /* H74: when this person last had Files — screen only, never printed or saved. */
      const lastF = isFilesRole(c.roleId) ? lastFilesDate(p.id, d) : undefined;
      const filesLast = lastF === undefined ? "" : `<div class="files-last no-print">${lastF ? "last: " + esc(fmt(lastF)) : "first time"}</div>`;
      return `<td class="p-1 text-center rostercell ${selected ? "cell-sel" : ""} ${hot ? "drop-hot" : ""} ${dimChip || dimPerson ? "drop-dim" : ""}" data-drop-person="${p.id}" data-drop-day="${d}" style="background:${c.color};color:#1f2937">
        <div class="roster-cell-inner">
          <button type="button" class="drag-handle role-drag no-print" draggable="true" data-drag-person="${p.id}" data-drag-day="${d}" data-act="pickPerson" data-d="${d}" data-p="${p.id}" title="Drag or click to swap" aria-label="Select ${esc(p.name)}">${esc(c.text)}${w ? " !" : ""}</button>
          <span class="role-print-only">${esc(c.text)}</span>
          <button type="button" class="unassign-btn no-print" data-act="unassign" data-d="${d}" data-p="${p.id}" title="Unassign" aria-label="Unassign ${esc(p.name)}">×</button>
        </div>${filesLast}
      </td>`;
    }).join("");
    return `<tr class="${p.id === rowSel ? "row-sel" : ""}">
      <td class="p-2 font-semibold whitespace-nowrap stickycol rowpick" data-act="pickRow" data-p="${p.id}" title="Click to highlight this row; ↑ ↓ change row, Esc or click again to clear" aria-selected="${p.id === rowSel}">${esc(p.name)}${p.overtime ? `<span class="overtime-tag role-print-only">${esc(overtimeLabel(p))}</span>` : ""}${p.borrowed || p.supervisor ? "" : otTicks(p.id, snap.days)}</td>
      ${p.borrowed
    ? `<td class="numcol numcol-e borrowed-ctl-cell"><span class="role-print-only">${esc(p.employeeNo || "")}</span><span class="borrowed-ctl no-print"><span class="borrowed-tag no-print"${p.employeeNo || p.shoulderNo ? ` title="${esc([p.employeeNo ? "Employee no. " + p.employeeNo : "", p.shoulderNo ? "Shoulder no. " + p.shoulderNo : ""].filter(Boolean).join(" · "))}"` : ""}>Borrowed</span><label class="borrowed-ot no-print" title="Print Overtime beside this name"><input type="checkbox" data-act="toggleOvertime" data-p="${p.id}"${p.overtime ? " checked" : ""}> Overtime</label><button type="button" class="borrowed-remove no-print" data-act="removeBorrowed" data-p="${p.id}" title="Remove ${esc(p.name)} from this roster" aria-label="Remove ${esc(p.name)} from this roster">×</button></span></td>
      <td class="numcol numcol-s"><span class="role-print-only">${esc(p.shoulderNo || "")}</span></td>`
    : `<td class="numcol numcol-e">${esc(p.employeeNo || "")}</td>
      <td class="numcol numcol-s">${esc(p.shoulderNo || "")}</td>`}
      ${cells}
    </tr>${pi === lastSupIdx && pi < snap.people.length - 1 ? `<tr class="sup-gap"><td colspan="${snap.days.length + 3}"></td></tr>` : ""}`;
  }).join("");

  const hint = sel && sel.kind === "role"
    ? `<div role="status" class="alert alert-info no-print roster-alert"><span>Parking lot — click a <b>Present</b> person on the same day to assign this role.</span><button class="btn btn-sm" data-act="clearSel">Cancel</button></div>`
    : sel && sel.kind === "person"
      ? `<div role="status" class="alert alert-info no-print roster-alert"><span>Selected — click another person on the <b>same day</b> to swap.</span><button class="btn btn-sm" data-act="clearSel">Cancel</button></div>`
      : `<div class="text-sm opacity-70 no-print mb-2">Drag a parking-lot chip onto a person to fill a vacated essential role (or click chip, then person). Drag people to swap. × unassigns.</div>`;

  /* H76: screen-only; borrowed people appear as extra rows at the bottom of the table. */
  const borrowBar = `<div class="borrow-bar no-print"><label for="newBorrowed" class="text-sm opacity-70">Short-staffed? Add someone borrowed from another unit</label><input id="newBorrowed" class="input input-bordered input-sm w-48" maxlength="40" placeholder="Name" autocomplete="off"><input id="newBorrowedEmp" class="input input-bordered input-sm borrowed-num" maxlength="20" placeholder="Employee no." inputmode="numeric" autocomplete="off" aria-label="Employee number (optional)"><input id="newBorrowedShldr" class="input input-bordered input-sm borrowed-num" maxlength="20" placeholder="Shoulder no." inputmode="numeric" autocomplete="off" aria-label="Shoulder number (optional)"><label class="borrowed-sup text-sm" title="Tick for a Sergeant from another unit: listed with the supervisors as Supervision"><input type="checkbox" id="newBorrowedSup"> Supervisor</label><button type="button" class="btn btn-sm btn-outline" data-act="addBorrowed">Add to roster</button></div>`;

  return `${toolbar}
    ${isStale() ? `<div role="alert" class="alert alert-warning no-print roster-alert"><span>Roles or Day/Night setup changed since this roster was generated. Manual edits are kept until you Start over / Regenerate (that reshuffles everyone).</span></div>` : ""}
    ${vacatedCount ? `<div role="alert" class="alert alert-warning no-print roster-alert"><span>${vacatedCount} essential role${vacatedCount === 1 ? "" : "s"} in the parking lot — drag a chip onto someone to fill.</span></div>` : ""}
    ${unfBits.length ? `<div role="alert" class="alert alert-error no-print roster-alert"><span>Unfilled essential — ${esc(unfBits.join(" · "))}</span></div>` : ""}
    ${hint}
    ${dayPrintBar}
    <div class="overflow-x-auto">
      <div id="printArea" class="bg-white text-black border border-base-300 rounded-box p-2 shadow-sm min-w-[40rem]" style="${printFitStyle(snap.people.length)}">
        <div class="print-only">${headerHTML(snap)}</div>
        ${unfBits.length ? `<div class="print-only text-xs text-error mb-1">Unfilled — ${esc(unfBits.join(" · "))}</div>` : ""}
        <div class="printScroll roster-scroll"><table class="rota rota-freeze roster-compact">
          <thead>
            <tr>
              <th class="bg-neutral text-neutral-content text-left p-2 stickycol">Person</th>
              <th class="bg-neutral text-neutral-content numcol numcol-e">Employee no.</th>
              <th class="bg-neutral text-neutral-content numcol numcol-s">Shoulder no.</th>
              ${head}
            </tr>
            ${parkingRow}
          </thead>
          <tbody>${rows}</tbody>
          ${tallyRow}
        </table></div>
      </div>
    </div>
    ${borrowBar}`;
}

function runGenerate() {
  if (!canRegenerate()) { toast("This block has passed — you can correct it but not regenerate it."); return; }
  if (!activePeople().length || !D().roles.length) { toast("Add roles and people first."); return; }
  generateRoster(); S.ui.screen = "ros"; S.ui.sel = null;
  logAudit("ROSTER_GENERATED", "block_start=" + block().startDate);
}

/* Briefing-sheet print swaps the page for a portrait sheet; this puts the roster back. Called from afterprint
   (fires when the print dialog / preview closes) and before any other print. No timer: a print preview can stay
   open for minutes, and redrawing under it would blank the preview. */
let endDayBriefPrint = null;
async function runPdf(html, landscape) {
  if (!html) { toast("Nothing to save as PDF here."); return; }
  const unit = (unitName() || "").trim();
  try {
    await exportPdf(html, { landscape, title: (unit ? unit + " " : "") + "duty detail " + new Date().toISOString().slice(0, 10) });
    toast("PDF saved to your Downloads folder");
  } catch (e) { toast("Could not make the PDF. Use Print instead."); }
}
function finishDayBriefPrint() {
  if (endDayBriefPrint) endDayBriefPrint();
}

export const actions = {
  generate: () => runGenerate(),
  askRegenerate: () => {
    askConfirm(
      "Start over / Regenerate?",
      "This reshuffles everyone and discards manual edits for this block, including any borrowed people you added.",
      "Regenerate",
      () => runGenerate()
    );
  },
  print: () => { finishDayBriefPrint(); window.print(); },
  /* H89: Save as PDF from the current #printArea (Roster, Log view); no print dialog needed. */
  savePdf: () => {
    finishDayBriefPrint();
    if (isRosterUnsaved() && S.ui.screen === "ros") { persistRoster(); toast("Roster saved"); }
    setTimeout(() => runPdf(document.getElementById("printArea") && document.getElementById("printArea").outerHTML, true), 50);
  },
  pdfDay: (a) => {
    const brief = buildDayBrief(+a.d);
    if (!brief.rows.length) { toast("Nobody assigned for that day."); return; }
    runPdf(dayBriefHTML(brief), false);
  },
  printDay: (a) => {
    const d = +a.d;
    const brief = buildDayBrief(d);
    if (!brief.rows.length) {
      toast("Nobody assigned for that day.");
      return;
    }
    finishDayBriefPrint();
    /* main.js re-renders after the action; swap #printArea once the grid is back. */
    setTimeout(() => {
      const el = document.getElementById("printArea");
      if (!el) return;
      el.outerHTML = dayBriefHTML(brief);
      document.body.classList.add("print-day-brief");
      /* @page cannot be scoped by a body class — inject a temporary rule for portrait. */
      let pageStyle = document.getElementById("dayBriefPageStyle");
      if (!pageStyle) {
        pageStyle = document.createElement("style");
        pageStyle.id = "dayBriefPageStyle";
        document.head.appendChild(pageStyle);
      }
      pageStyle.textContent = "@page{size:A4 portrait;margin:10mm}";
      const restore = () => {
        endDayBriefPrint = null;
        document.body.classList.remove("print-day-brief");
        if (pageStyle.parentNode) pageStyle.parentNode.removeChild(pageStyle);
        window.removeEventListener("afterprint", restore);
        render();
      };
      endDayBriefPrint = restore;
      window.addEventListener("afterprint", restore);
      window.print();
    }, 0);
  },
  saveRoster: () => {
    persistRoster();
    toast("Roster saved");
  },
  saveAndPrint: () => {
    finishDayBriefPrint();
    persistRoster();
    toast("Roster saved");
    /* Remount so #printArea reflects the saved state, then print. */
    setTimeout(() => window.print(), 50);
  },
  /* Alias kept for any leftover data-act="saveLog" */
  saveLog: () => {
    persistRoster();
    toast("Roster saved");
  },
  pickPerson: (a) => {
    const d = +a.d; const p = a.p;
    const sel = S.ui.sel;
    if (sel && sel.kind === "person" && +sel.d === d && sel.p !== p) {
      swapPeople(d, sel.p, p);
      S.ui.sel = null;
      return;
    }
    if (sel && sel.kind === "role" && +sel.d === d) {
      assignParkedRole(d, sel.r, p);
      S.ui.sel = null;
      return;
    }
    S.ui.sel = { kind: "person", d, p };
  },
  pickRole: (a) => {
    const d = +a.d; const r = a.r;
    const sel = S.ui.sel;
    if (sel && sel.kind === "person" && +sel.d === d) {
      assignRoleToPerson(d, r, sel.p);
      S.ui.sel = null;
      return;
    }
    S.ui.sel = { kind: "role", d, r };
  },
  unassign: (a) => { unassignPerson(+a.d, a.p); S.ui.sel = null; },
  addBorrowed: () => {
    const el = document.getElementById("newBorrowed");
    const n = el ? el.value.trim() : "";
    if (!n) { toast("Type the person's name first."); return; }
    const val = (id) => { const e = document.getElementById(id); return e ? e.value : ""; };
    const supEl = document.getElementById("newBorrowedSup");
    const p = addBorrowed(n, val("newBorrowedEmp"), val("newBorrowedShldr"), !!(supEl && supEl.checked));
    if (!p) { toast(n + " is already on this roster."); return; }
    S.ui.rowSel = p.id;
    logAudit("BORROWED_ADDED", n);
    touch();
    /* The table scrolls on its own: bring the new row into view once the grid is redrawn. */
    setTimeout(() => { const row = document.querySelector("tr.row-sel"); if (row && row.scrollIntoView) row.scrollIntoView({ block: "nearest" }); }, 0);
  },
  toggleOvertime: (a) => { const p = personById(a.p); setOvertime(a.p, !(p && p.overtime)); touch(); },
  toggleOvertimeDay: (a) => { setOvertimeDay(a.p, a.date, !overtimeDaysOf(a.p).includes(a.date)); touch(); },
  removeBorrowed: (a) => {
    const p = personById(a.p);
    if (!p) return;
    const del = () => { removeBorrowed(a.p); if (S.ui.rowSel === a.p) S.ui.rowSel = null; S.ui.sel = null; logAudit("BORROWED_REMOVED", p.name); touch(); };
    const holds = block().assignments.some((x) => x.personId === a.p);
    if (holds) askConfirm("Remove " + p.name + "?", "Their duties on this roster go back to unfilled.", "Remove", del);
    else del();
  },
  clearSel: () => { S.ui.sel = null; },
  pickRow: (a) => { S.ui.rowSel = S.ui.rowSel === a.p ? null : a.p; },
  toggleTallyMenu: () => { S.ui.tallyOpen = !S.ui.tallyOpen; },
  toggleTally: (a) => toggleTallyLabel(a.l),
  togglePrintBorders: () => setPrintBorders(!printBorders()),
  closeSel: () => { S.ui.sel = null; },
  suggest: (a) => { S.ui.suggest = { d: +a.d, r: a.r }; },
  closeSuggest: () => { S.ui.suggest = null; },
  assignSuggested: (a) => { assignRoleToPerson(+a.d, a.r, a.p); S.ui.suggest = null; },
  askWaive: (a) => {
    const d = +a.d; const role = roleById(a.r); if (!role) return;
    askConfirm(
      "Not essential this shift?",
      role.name + " will not be required on " + dayLabels()[d].label + " (" + dayLabels()[d].shift + ") only: it will not be flagged as unfilled or printed as unfilled for that shift. Other shifts are unchanged. Continue?",
      "Yes, not essential",
      () => { setWaived(d, a.r, true); logAudit("ROLE_NOT_ESSENTIAL", role.name + " " + dateOf(d)); touch(); }
    );
  },
  unwaive: (a) => { const role = roleById(a.r); setWaived(+a.d, a.r, false); logAudit("ROLE_ESSENTIAL_AGAIN", (role ? role.name : "") + " " + dateOf(+a.d)); touch(); },
  openNote: (a) => { S.ui.noteDlg = { mode: "edit", d: +((a && a.d) || 0), text: "" }; },
  dayNotes: (a) => { S.ui.noteDlg = { mode: "list", d: +a.d }; },
  editNote: (a) => {
    const n = (block().notes || []).find((x) => x.id === a.id); if (!n) return;
    const d = dayLabels().findIndex((x) => x.iso === n.date);
    S.ui.noteDlg = { mode: "edit", d: Math.max(d, 0), id: n.id, text: n.text };
  },
  closeNote: () => { S.ui.noteDlg = null; },
  noteFmt: (a) => {
    const dlg = S.ui.noteDlg; const ta = document.getElementById("noteText"); if (!dlg || !ta) return;
    const r = applyNoteFormat(ta.value, ta.selectionStart, ta.selectionEnd, a.k);
    const dateEl = document.getElementById("noteDate");
    const d = dateEl ? dayLabels().findIndex((x) => x.iso === dateEl.value) : dlg.d;
    S.ui.noteDlg = { ...dlg, d: Math.max(d, 0), text: r.text };
    setTimeout(() => { const el = document.getElementById("noteText"); if (el) { el.focus(); el.setSelectionRange(r.a, r.b); } }, 0);
  },
  saveNote: () => {
    const dateEl = document.getElementById("noteDate"); const textEl = document.getElementById("noteText");
    const text = textEl ? textEl.value.trim() : "";
    const id = S.ui.noteDlg && S.ui.noteDlg.id;
    if (!text) { toast("Type the note first."); return; }
    const ok = id ? updateNote(id, dateEl ? dateEl.value : "", text) : addNote(dateEl ? dateEl.value : "", text);
    if (!ok) { toast("That note could not be saved."); return; }
    S.ui.noteDlg = null;
    logAudit(id ? "NOTE_EDITED" : "NOTE_ADDED", dateEl ? dateEl.value : "");
    touch();
  },
  delNote: (a) => {
    deleteNote(a.id); logAudit("NOTE_DELETED", "");
    const dlg = S.ui.noteDlg;
    if (dlg && dlg.mode === "list" && !notesForDay(dlg.d || 0).length) S.ui.noteDlg = null;
    touch();
  },
  assign: (a) => { assignRoleToPerson(+a.d, a.r, a.p || null); S.ui.sel = null; }
};

export const changes = {
  addRole: (v, ds) => { if (v) assignRoleToPerson(+ds.d, v, ds.p); }
};
