import { esc, STAT, SBG, fmt, iso } from "../util.js";
import { D, activePeopleBySurname, personById, statusLabel, plannedList, addPlanned, deletePlanned } from "../model.js";
import { ph, noPeople } from "../ui-kit.js";
import { logAudit } from "../audit.js";
import { touch, toast } from "../state.js";

/* H86: record in advance who will be away; Attendance is pre-filled from this when a block is set up. */
export function vPlanner() {
  if (!D().people.length) return noPeople();
  const today = iso(new Date());
  const people = activePeopleBySurname();
  const reasons = STAT.filter((x) => x !== "Present");
  const rows = plannedList().map((e) => {
    const p = personById(e.personId);
    const label = statusLabel(e.statusId);
    const dates = e.from === e.to ? esc(fmt(e.from)) : esc(fmt(e.from)) + " – " + esc(fmt(e.to));
    return `<tr class="${e.to < today ? "opacity-50" : ""}"><td class="font-medium whitespace-nowrap">${esc(p ? p.name : "(removed)")}</td><td class="whitespace-nowrap">${dates}</td><td><span class="att-away-chip" style="background:${SBG[label] || "#BBDEFB"}">${esc(label)}</span></td><td>${esc(e.note || "")}</td><td class="plan-del"><button type="button" class="btn btn-ghost btn-xs" data-act="delPlanned" data-id="${esc(e.id)}" aria-label="Remove ${esc(p ? p.name : "entry")}, ${esc(e.from)}">×</button></td></tr>`;
  }).join("");
  return `${ph("Planner", "Record in advance when someone will be away (training, court, leave). When you set the block start date on Attendance, those days are already marked, and anything you set by hand on Attendance is never overwritten.")}
   <div class="card bg-base-100 shadow-sm border border-base-300"><div class="card-body plan-form">
     <label class="form-control"><span class="label-text text-xs mb-1">Person</span><select id="planPerson" class="select select-bordered select-sm">${people.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select></label>
     <label class="form-control"><span class="label-text text-xs mb-1">From</span><input id="planFrom" type="date" class="input input-bordered input-sm"></label>
     <label class="form-control"><span class="label-text text-xs mb-1">To (leave empty for one day)</span><input id="planTo" type="date" class="input input-bordered input-sm"></label>
     <label class="form-control"><span class="label-text text-xs mb-1">Reason</span><select id="planStatus" class="select select-bordered select-sm">${reasons.map((x) => `<option${x === "Duty away" ? " selected" : ""}>${esc(x)}</option>`).join("")}</select></label>
     <label class="form-control plan-note"><span class="label-text text-xs mb-1">Description (carried to Attendance for Duty away)</span><input id="planNote" class="input input-bordered input-sm" maxlength="60" placeholder="e.g. CPD training" autocomplete="off"></label>
     <button type="button" class="btn btn-primary btn-sm" data-act="addPlanned">Add</button>
   </div></div>
   <div class="card bg-base-100 shadow-sm border border-base-300 mt-4"><div class="overflow-x-auto"><table class="table"><thead><tr><th>Person</th><th>Dates</th><th>Reason</th><th>Description</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="opacity-60">Nothing planned yet.</td></tr>'}</tbody></table></div></div>`;
}

export const actions = {
  addPlanned: () => {
    const v = (id) => { const el = document.getElementById(id); return el ? el.value : ""; };
    const pid = v("planPerson"); const from = v("planFrom"); const to = v("planTo");
    if (!from) { toast("Choose the From date."); return; }
    if (to && to < from) { toast("The To date is before the From date."); return; }
    if (!addPlanned(pid, from, to, v("planStatus"), v("planNote"))) { toast("That entry could not be saved."); return; }
    const p = personById(pid);
    logAudit("PLANNER_ADDED", (p ? p.name : pid) + " " + from + (to ? " to " + to : "") + " " + v("planStatus"));
    touch();
  },
  delPlanned: (a) => { deletePlanned(a.id); logAudit("PLANNER_REMOVED", ""); touch(); }
};
