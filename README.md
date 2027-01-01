# Shift Manager

Offline duty-rota app for a four-day block. Open one HTML file in a browser — nothing is sent over the internet.

Built for An Garda Síochána shift managers. See [`SECURITY.md`](SECURITY.md), [`TERMS.md`](TERMS.md), and [`docs/THIRD_PARTY.md`](docs/THIRD_PARTY.md).

## Run

1. Download the latest **`shift-manager-offline-vX.Y.Z.zip`** from [Releases](https://github.com/joesaby/shift-manager/releases).
2. Unzip and open `shift-manager.html` in **Chrome** or **Edge** (Firefox works for most features; **Choose folder** needs Chromium).
3. On **Home**, set **Unit name** and **Manager name**, then **Choose folder** — one folder per unit.

**No printer or "Print to PDF"?** Use **Save as PDF** beside **Print in colour** on Roster and in the Log, or **PDF** beside a day's briefing **Print** button. It makes the same page as the print layout, saved to your Downloads folder, with no print dialog and nothing sent anywhere. The text in these PDFs is a picture, so it can't be selected or searched.

Data stays in that folder (`shift-manager-data.json`, `backups/`, `logs/`). You can also use **Save file** / **Open file**; the browser keeps a local backup.

### Shared drives, SharePoint and document libraries

Keep `shift-manager.html` on the laptop (for example the Desktop), not inside the shared location, and keep the **data folder** in the shared location.

- **Choose folder** needs a real folder on the computer. It cannot open a web address (`https://…`) or a `\\server@SSL\…` WebDAV path typed in, and Edge/Chrome refuse some locations with "Can't open this folder because it contains system files" (drive or share roots, and Documents/Desktop-type folders).
- **Network folder already in Windows?** If File Explorer's address bar shows a path starting with two backslashes (for example `\\server@SSL\...`), Edge/Chrome can refuse it with "contains system files", even for a sub-folder (Chromium rejects network paths whose server name has characters a real host name can't, like `@`). Map that same path to a drive letter (first point above) and choose the folder through the letter, for example `Z:\Unit D data`. The app itself cannot accept a pasted path or link (browser rule). If it is still refused, use **Save file** / **Open file**.
- **Give the library a drive letter first.** In File Explorer choose **This PC → Map network drive**, pick a letter, and paste the library folder's path. Then **Choose folder** from that drive letter.
- **SharePoint / Teams library:** click **Sync** in the library so it appears under `OneDrive - <your organisation>` in Explorer, then right-click the folder and choose **Always keep on this device**.
- Either way, create a sub-folder for the unit (for example `Unit D data`) and choose **that sub-folder**, not the drive, library or its top folder.
- If the browser still refuses the folder, use **Save file** / **Open file** on the shared folder instead. This does not use the folder picker.
- Only one person should edit a unit's data at a time. If two people save, the shared drive or OneDrive may create a conflicted copy of `shift-manager-data.json`.

## Setup (once per unit)

| Step | Where |
| --- | --- |
| Unit + manager names, workspace folder | Home |
| Duty roles, print colours, day/night flags, hard roles, the **Files role** (Up / Down set the order) | Roles and groups |
| People, qualifications (tick every role each person can do — **Select all**, then untick the one or two they can't), optional fixed role (on a day they are taken off it, they can be given Files or another role on Roster), optional **Probationer** tick (two Probationers are not put in the same **probationer group** — set up on Roles and groups — on the same day where it can be avoided) | People |

On **People**, tick **Supervisor** for a Sergeant: they are listed first on the roster and briefing sheet (with a small gap before the rest) as **Supervision** in light gold, never given a role by Generate, and left out of Duty stats and the Tally. Set leave, sick or Duty away for them on **Attendance** as for anyone else, and that shows instead of Supervision for the day. Untick **Active** on People when someone leaves. For a long sickness, tick **Long-term sick** on that person (with a From date and an optional To date): every Attendance day in that period is Sick leave automatically, in every block. Change a single day on Attendance to override it.

## Each block

1. **Attendance** — block start date, Day/Night per day, status per person (Present = green; Annual leave / Sick leave / Paternity leave / Duty away / Rest day = blue / unavailable; for **Duty away** a box appears to type the exact reason, which is shown on the roster, print and briefing sheet while still counting as Duty away; tick **AL** beside a name for annual leave on all days), then **Generate roster** once. Generate gives each role to whoever has done it least, as a share of their own duties, over the last 12 months of rosters saved to the Log (only days they were Present count), so **Save roster** every block to keep Duty stats even. If one role is ticked **Files role**, everyone still free after the other roles gets Files (any number a day), and who ends up spare is rotated by how often each person has had Files.
2. **Roster** — person × day layout. Drag a **parking-lot** chip onto a person to fill a vacated essential role; drag people to swap. Non-essential roles vacated by sick silently drop for that day. **Save roster** (the badge beside it is bright red **Unsaved changes** until the roster is saved to the Log, then grey **Saved**; the top-left badge is separate and tracks the data file), then **Print** (or **Save & print** if unsaved). Above the grid, **Briefing sheet** has **Print Thu** / **Print Fri** / … — a one-page briefing sheet for that day only, in the same order as Roles and groups (name + employee / shoulder numbers), for parade use, headed **Briefing sheet** with the date, with anyone on annual leave, sick, rest day or duty away listed at the bottom; it does not change the saved roster order. **Create note** (same bar) records a note against a shift, such as who covered a role for an hour or two; it prints at the bottom of that day's briefing sheet, is never on the printed roster, and is saved with the roster. A small notes button (with a count) then appears beside that day's **Print** button: open it to read, **Edit** or delete the day's notes. The note box is large and has **B** (bold), **Large** and **List** buttons for selected text or lines; the notes print under a **Notes** heading, continuing onto a second page if long. In the toolbar, **Tally ▾** adds an attendance-count row under each day (Present, leave, sick, …) that prints with the roster, and **Black borders** prints black cell lines instead of light grey (both are remembered in this browser). **Suggest** beside a parking-lot chip offers up to three people for that role (people with no role first, then whoever did it longest ago and fewest times); press **Assign** to use one. If an essential role is deliberately left unfilled on one shift, click **Not needed** beside its parking-lot chip and confirm: it is then not flagged as unfilled, nor printed as unfilled, for that shift only (**Make essential** undoes it). Click a name to highlight a row and use ↑ / ↓ to move the highlight. Each Files cell shows when that person last had Files (screen only, not printed), to help pick who to move into an essential role at short notice. On **Attendance**, each day's header shows who is away by type.

**Short-staffed and borrowed someone from another unit? (For a Sergeant from another unit, tick **Supervisor** beside **Add to roster**: they are listed with your supervisors as Supervision, for this block only.)** On **Roster**, type their name (and their employee and shoulder numbers, if you have them) under the table and press **Add to roster**: they get an extra row at the bottom, tagged *Borrowed*, and the numbers print in the Employee / Shoulder columns like everyone else's. Drag a parking-lot chip onto them (or pick from their **Add role** list) so the duty shows on the printed duty detail and briefing sheet. They are not on People, are not counted in Attendance or Duty stats, and are never touched by Generate. They can't take the Files role. Tick **Overtime** beside their name if they are in on overtime: the word *Overtime* then prints next to their name on the roster. Use × on their row to remove them; **Start over / Regenerate** also removes them. They are saved with the roster, so reopening it from the Log shows them.

Free-text spare notes are gone: anyone with no role shows **Unassigned**. Notes typed in an older version are cleared from the current block when the file is opened; rotas already saved to the Log keep theirs.

On **Roles and groups**, tick **Weekday day only** for a duty that does not exist on a Day shift at weekends or bank holidays (it is still used at night); tick **Bank holiday** under a day's shift on **Attendance** for those days (weekends are automatic). On **Roster**, tick **OT** under a Sunday for someone from your own unit who is in on overtime: *Overtime Sunday* then prints next to their name. On **Roles and groups**, tick **Essential** for duties that must be filled; leave it unticked for spare work (e.g. Files 1–5). List order among non-essential roles is fill priority. For a once-off duty that several people need on the same day, tick **Many people** on that role, then give it to each person from the **Add role** list on Roster (Generate never fills it). A newly added role starts with everyone ticked as qualified on People; untick anyone who cannot do it.

**Log** (sidebar) holds saved rotas, past and planned. **View** shows one, **Edit** reopens it on the Roster screen to correct it (you are asked to save your current roster first if it has unsaved changes), and Save roster then replaces that entry. A roster whose four days have passed can be corrected but not regenerated or deleted; one whose dates are still ahead has a **Delete** button (with a confirmation). Folder `logs/` is the file audit trail (not shown in the UI).

## Screens

| Screen | Purpose |
| --- | --- |
| Home | Unit, manager, folder, this-block path |
| 1. Attendance | Dates, shifts, who is working |
| 2. Roster | Generate once, edit, Save roster, print; Print day per column |
| Planner | Record in advance that someone will be away (training, court, leave): person, one date or a range, reason and, for Duty away, a description. When you set the block start date on Attendance those days are already marked; days you set by hand are never overwritten |
| People / Roles and groups | Team setup (Essential flag on roles) |
| Log | Saved rotas, View / Edit, CSV |
| Duty stats | Person × role counts over any period (default: everything up to today) — ▲ ▼ on a column sorts it (e.g. ▼ on a role, to see who did it most); tallies at the end. Click a name for a printable report on just that person, with role counts and attendance (sick, annual leave, …) **Role history** (below the table): pick a role to see who did it over the previous 30 shifts (or a number you choose), and who did not. |

## Develop

```bash
npm install
npm run build
npm run mock-data   # writes data/shift-manager-data.json (fictional demo unit)
```

Produces `dist/shift-manager.html`, `dist/shift-manager-offline.zip`, and `dist/shift-manager-offline-vX.Y.Z.zip`. Locally it also writes `../shift-manager.html`.

**Load the local demo:** open `dist/shift-manager.html`, then **Open file** and choose `data/shift-manager-data.json` (12 people, 10 roles — all fictional). Or serve the repo over `http` so the app can auto-load `data/shift-manager-data.json` when the browser has no saved unit yet.

Every push to `main` publishes a patch release and keeps only the **latest 3** GitHub Releases (current, n−1, n−2). Older releases and tags are deleted. Use `#minor` / `#major` in the commit message to bump those; `[skip release]` to skip.

## Docs

| Doc | Contents |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) / [`CLAUDE.md`](CLAUDE.md) | Guidance for coding agents |
| [`.cursor/skills/`](.cursor/skills/), [`.agents/skills/`](.agents/skills/), [`.claude/skills/`](.claude/skills/) | architect / tdd / verify (same content) |
| [`.cursor/hooks.json`](.cursor/hooks.json) / [`.claude/settings.json`](.claude/settings.json) | Architect gate: Mode A before edits; Mode B on stop after feature work |
| [`SECURITY.md`](SECURITY.md) | Offline posture, data stores, deployment |
| [`TERMS.md`](TERMS.md) | Plain-language use terms; AGPL-3.0-or-later / no warranty |
| [`docs/THIRD_PARTY.md`](docs/THIRD_PARTY.md) | Tailwind, DaisyUI, esbuild |
| [`docs/Shift_Manager_PRD.md`](docs/Shift_Manager_PRD.md) | Product requirements (shift-manager stories) |
| [`docs/Shift_Manager_Spec.md`](docs/Shift_Manager_Spec.md) | Technical / design spec the PRD points to |
| [`docs/PRD_Deprecated.md`](docs/PRD_Deprecated.md) | Retired / superseded requirements |
| [`LICENSE`](LICENSE) | GNU AGPL v3 or later |
