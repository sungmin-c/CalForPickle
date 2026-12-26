import type { Lang } from "./i18n";

export const GUIDE_PATH = "AGENT_GUIDE.md";
const MARKER = "<!-- agent-guide v19 -->";
export const DEFAULT_DIARY_WRITER = "Pickle";

/** The repo guide is app-owned: any difference from what this app would write (old version, other diary writer) is rewritten. */
export function needsGuide(text: string | undefined, expected: string): boolean {
  return text !== expected;
}

const DIARY_LANG: Record<Lang, string> = { ko: "Korean", en: "English" };

/** Shown to agents in the repo. English for any user; the diary language follows the app's screen language. */
export function agentGuide(o: { diaryWriter: string; lang: Lang }): string {
  return `${MARKER}
# AGENT_GUIDE: CalForPickle data repo

The CalForPickle app writes and updates this file. Do not edit it (the app overwrites it).

## 1. Files

\`\`\`
AGENT_GUIDE.md            this document (read-only)
data/events/YYYY-MM.json  events, in the month file of the date written in \`start\`
data/tasks.json           tasks
upcoming.json             summary the app regenerates (do not edit)
diary/YYYY/MM-DD.md       daily diary (section 8)
diary/YYYY/MM-DD.json     photo places on that day's page (the app's; do not edit)
diary/YYYY/MM-DD/*.jpg    photos the user added to that day (do not edit or delete)
\`\`\`

Always write times with an offset. Write new items in the offset of the user's PC timezone (Seoul \`+09:00\`, New York in winter \`-05:00\`). The user's timezone is the offset of \`generatedAt\` in \`upcoming.json\`. When changing an existing item, keep its offset and \`tz\`.

## 2. Event or task

- Default to a task. Anything the user did not explicitly ask to repeat goes into \`data/tasks.json\` as a task. Put its date in \`due\` and it shows as a checkbox in that day's cell.
  - A task in a day cell is the same as a line the user typed into the cell. The cell shows only \`title\` and \`notes\` is shown nowhere, so put everything to show on the one \`title\` line and set \`notes\` to \`""\`. Put the time first: \`"17:00 Meeting · Gangnam Stn exit 2"\`. To add to an existing task, append to \`title\` after \` · \`.
- Only when the user explicitly asks for a repeat or routine ("every week", "daily", "as a routine") write an event with \`recurrence\` in \`data/events/\`.
- When changing an existing item, never change its kind.

## 3. Schema

Event (\`data/events/YYYY-MM.json\`, array):

\`\`\`json
{
  "id": "uuid-v4",
  "title": "string",
  "color": "#F12424",
  "start": "2026-11-20T14:00:00+09:00",
  "end": "2026-11-20T15:00:00+09:00",
  "allDay": false,
  "tz": "Asia/Seoul",
  "recurrence": "FREQ=WEEKLY;BYDAY=MO",
  "exdates": ["2026-11-23"],
  "doneDates": ["2026-11-30"],
  "location": "",
  "notes": "",
  "updatedAt": "2026-11-15T10:00:00.000+09:00",
  "deleted": false
}
\`\`\`

Task (\`data/tasks.json\`, array):

\`\`\`json
{
  "id": "uuid-v4",
  "title": "string",
  "color": "#F12424",
  "status": "todo",
  "due": "2026-11-20",
  "priority": "normal",
  "order": 0,
  "notes": "",
  "updatedAt": "2026-11-15T10:00:00.000+09:00",
  "deleted": false
}
\`\`\`

- \`status\`: \`"todo" | "doing" | "done"\`. \`priority\`: \`"high" | "normal" | "low"\`.
- \`order\`: display order inside one \`due\` day cell (integer, 0 or more). The app shows open before done, each by \`order\`. Missing: last in that day (by title).
- \`openOrder\`: where the app keeps a task's \`order\` from before it was checked done in a day cell (integer, 0 or more). Unchecking puts it back there. Never create it; leave it as is when present.
- \`recurrence\`: repeat rule (RFC 5545 RRULE body, no \`RRULE:\` prefix). Omit the key when not repeating. Use only what the app can expand:
  - \`FREQ\`: \`DAILY | WEEKLY | MONTHLY | YEARLY\`. Allowed with it: \`INTERVAL\`, \`COUNT\` or \`UNTIL\` (one of them), plus \`BYDAY\`·\`BYMONTH\`·\`BYMONTHDAY\` for DAILY, \`BYDAY\`·\`BYMONTH\` for WEEKLY, \`BYMONTH\`·\`BYMONTHDAY\` for MONTHLY and YEARLY.
  - \`BYDAY\`: weekday codes (\`MO,WE\`). Only MONTHLY may prefix an ordinal: \`2MO\` (second Monday), \`-1FR\` (last Friday). Ordinals 1 to 5, from the end -1 to -5. A month without that ordinal (a fifth one) is skipped.
  - \`BYMONTHDAY\`: 1 to 31, or from the end -1 to -31. \`-1\` is the last day of every month. 29 to 31 skip months without that day.
  - No other keys (\`BYSETPOS\`, \`WKST\`, ...). Never \`COUNT\` and \`UNTIL\` together. Outside this range the app holds back merging that file.
  - \`UNTIL=YYYYMMDD\` includes that day's occurrence (in the event's timezone). To end a series from some day, set \`UNTIL\` to the day before and remove \`COUNT\`. \`start\` is the first occurrence and its length to \`end\` applies to every occurrence.
  - Shapes the editor form draws: daily \`FREQ=DAILY[;INTERVAL=n]\` / weekly \`FREQ=WEEKLY;BYDAY=MO,WE\` (weekdays only) / monthly one of \`BYMONTHDAY=15\`·\`BYMONTHDAY=-1\`·\`BYDAY=2MO\`·\`BYDAY=-1FR\` (never a date and a weekday together) / yearly \`FREQ=YEARLY\` (month and day of start) / end \`COUNT=n\` or a date-only \`UNTIL=YYYYMMDD\`.
  - **Rules the form cannot draw** (e.g. \`BYMONTH\` on DAILY, WEEKLY or MONTHLY, \`BYMONTHDAY=1,15\`, \`BYDAY=1MO,3MO\`, \`BYMONTHDAY=-2\`, \`UNTIL\` with a time, YEARLY on another month and day than start) still expand in the app. But when the user opens such a rule in the editor it shows as a read-only sentence, and changing it means setting the whole repeat again. Prefer the shapes above.
- \`tz\`: IANA timezone the time was entered in (e.g. \`"America/New_York"\`). When present, occurrences follow that zone's daylight saving and keep the same clock time. When absent, the offset of \`start\` is fixed for every occurrence. Never on all-day events.
- \`exdates\`: array of skipped occurrence dates (\`"YYYY-MM-DD"\`, in the event's \`tz\`, else the \`start\` offset). To delete one occurrence, add its date here and update \`updatedAt\`. Omit the key when empty.
- \`doneDates\`: array of occurrences the user finished, each by the date it starts on (same form and timezone as \`exdates\`). To check one done add its date, to uncheck it remove the date, and update \`updatedAt\`; keep the other dates. Repeating events only. Omit the key when empty.
- **Changing one occurrence** (another time, title or place for one date only; applies to any request, not just the check-in). Events have no per-date override, so:
  1. If the user did not say whether they mean only that day or the whole series, ask first.
  2. Only that day: add the occurrence's original date to \`exdates\` and update \`updatedAt\`. Leave the event's \`start\`, \`end\` and \`recurrence\` as they are.
  3. In the same commit, add a task (section 2) with \`due\` = the day it now happens. Copy \`color\`. For a timed event, \`title\` starts with start and end time: \`"18:00–19:00 Meeting · Gangnam Stn exit 2"\`. If only the start moves, keep the original length. All-day: no time.
  4. If that date was in \`doneDates\`, remove it and set the task's \`status\` to \`"done"\`.
  5. To change that day again, edit this task; do not add another.
  - To only cancel that day, do step 2 and add no task.
- **Changing the whole series** (the user said every week, or answered "the whole series"):
  1. Time, title, place or color: edit the event itself and update \`updatedAt\`. Keep \`recurrence\`, \`exdates\` and \`doneDates\`. For a time change, keep the date in \`start\` and change only the clock times; if only the start time moves, keep the original length. Past occurrences show the new values too; tell the user.
  2. Weekday or repeat rule: do not edit it in place, or past \`doneDates\` and \`exdates\` stop matching. End the old event the day before the change takes effect (\`UNTIL\`, see \`recurrence\`) and, in the same commit, add a new event with a fresh \`id\` whose \`start\` is the first new occurrence. If the old rule had \`COUNT\`, give the new one only the occurrences left (dates in \`exdates\` count as used). Do not copy \`doneDates\` or \`exdates\`.
  3. Days moved earlier ("Changing one occurrence") are separate tasks. Look for open tasks for this event due today or later. If there are any, name them and ask, before writing, whether to change them too. Yes: make the same change in those tasks, do not add new ones. No or no clear answer: leave them and say so. Never change done or past tasks.
  4. In step 2, an occurrence that such an open task replaces must not show twice. If possible, start the new event after it. Otherwise add its new date to the new event's \`exdates\` and, if the new event has \`COUNT\`, raise \`COUNT\` by one for each date added.
- \`hidden\`: \`true\` keeps a repeating event off the calendar and \`upcoming.json\` without deleting it (the user's "hide"). It goes after \`exdates\` and \`doneDates\`. Omit the key when not hidden; leave it as is when present. To skip a single day use \`exdates\`, not this.
- \`color\`: color dot before the title, \`"#RRGGBB"\` (6 hex digits). Never put HTML (\`<font>\` etc.) in a title; use this key. Any other format makes the app hold back merging that file.
- Omit \`color\`, \`tz\`, \`due\`, \`priority\`, \`order\`, \`openOrder\` when they have no value. Always write every other key (empty value \`""\`).
- All-day: \`start\`/\`end\` are \`"YYYY-MM-DD"\`, \`end\` is the day after (exclusive; a one-day event ends the next day). Shows on the same date in any timezone.
- Timed: \`"YYYY-MM-DDTHH:mm:ss±HH:MM"\` (offset required). \`due\` is \`"YYYY-MM-DD"\` only.
- \`updatedAt\`: with milliseconds, \`"YYYY-MM-DDTHH:mm:ss.SSS±HH:MM"\`.
- The app drops keys that are not in the schema.

## 4. Avoiding conflicts

- Give every new item a fresh uuid-v4 \`id\`. Never reuse an id.
- Update \`updatedAt\` to now only on items you changed. Leave the others untouched.
- Delete by setting \`"deleted": true\` and updating \`updatedAt\`. Never remove it from the array.
- When the same id changed on both sides, the whole item with the later \`updatedAt\` wins.

## 5. Write procedure

1. \`git pull --rebase\`
2. Change only the target file and update \`updatedAt\` of the items you changed
3. Check that every changed JSON file is valid (e.g. \`python -m json.tool FILE > /dev/null\`). The app holds back a broken file
4. commit, then push. Start the commit message with your agent name: \`Pickle: add dentist appointment\`
5. If the push is rejected, \`git pull --rebase\` and push again

If an event's \`start\` moves to another month, remove it from the old month file and add it to the new one in the same commit.

## 6. upcoming.json

Do not edit. A summary of the next 14 days of events and open tasks; a repeating event has one line per occurrence (\`id\` is the original event's), with \`"done": true\` when that occurrence is in \`doneDates\`. To change an occurrence, change the original event. The app rebuilds it daily at 07:00 and whenever it pushes. If you changed events/tasks yourself, or the date of \`generatedAt\` is not today (in the user's timezone), read the source files instead (the summary is not refreshed while the app is off).

## 7. Format

- 2-space indent, one newline at the end of the file.
- Arrays sorted by \`id\` ascending.
- Keys in the order of the schema examples above.

## 8. Diary

- Diary writer: **${o.diaryWriter}**. Only that agent writes diary files; every other agent only reads them. The user picks the writer in the app's settings.
- The user also writes in these files from the app, and may rewrite any of it, your part included.
- Language: ${DIARY_LANG[o.lang]}.
- One file per day: \`diary/YYYY/MM-DD.md\`, the user's local date.
- The writer runs a daily routine at 00:00 in the user's timezone: write the file of the day that just ended (yesterday), and also any missing file of the 7 days before it. The user sets up this routine in the writer agent's own app.
- Append only. If that day's file already exists, add your sections at its end after one blank line, without front matter: never change, move or remove text that is there, unless the user asks. Append once a day: if your sections are already in the file, leave it. A missing day of those 7 days means no file at all.
- Send the \`sha\` you read with the file. On a conflict (409), read the file again and append to its new text.
- Gather, for that day: its events (occurrences of repeating ones too) and tasks with that \`due\` and their status; the news and issues the writer researched that day (its own briefing routines); the user's own notes in those items. Write only what these sources show. Leave out a section with nothing in it.
- Write tasks as checkboxes, \`- [x]\` done and \`- [ ]\` not done; the user ticks them in the app. An occurrence of a repeating event that is in \`doneDates\` is \`- [x]\` too; any other event is a plain line.
- Never put passwords, tokens, account or card numbers in a diary.
- Keep it light. Template:

\`\`\`md
---
date: 2026-12-11
tags: [meeting, study]
sources: [calendar, news]
---
## Done today
- 17:00 Meeting · Gangnam Stn exit 2
- [x] Submit the report
- [ ] Call the dentist

## Issues
- (news and issues of the day, one line each)

## Diary
(a few sentences about the day)
\`\`\`

- Commit like any other change (section 5), e.g. \`Pickle: diary 2026-12-11\`.

## 9. Evening check-in

- Every agent the user chats with on a phone runs a daily routine at 20:00 in the user's timezone, so the diary has material. The user sets up this routine in the agent's own app.
- Send the user one message: today's events (occurrences of repeating ones too) and tasks with \`due\` today as a checklist, \`- [x]\` done and \`- [ ]\` not done, then ask in one line whether they want to check, change or add anything. Read the source files if \`upcoming.json\` is not from today.
- Write nothing before the user answers. Then change only what the answer says (sections 2 to 5): set a task they did to \`"status": "done"\` (\`"todo"\` if they say they did not), change its title or time, and add each new item as a task due today. Delete only when they explicitly ask to. If they do not answer, do nothing and do not ask again.
- A repeating event they did: add the date today's occurrence starts on to its \`doneDates\` (remove it if they say they did not). An event without \`recurrence\` has no done state: write nothing for it.
- Before changing a repeating event, ask whether they mean only today or the whole series (only today: section 3, "Changing one occurrence").
`;
}
