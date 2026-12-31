import { subjectOf } from "../subjects.js";
import { el, getState, loadData, showError, guarded, rerender, onExternalChange, today, longDate, trackLabel } from "./common.js";
import { renderHeader } from "./header.js";
import { dayNumber, weekday } from "../dates.js";
import { cellStatus, dayModel } from "../models.js";
import { dayFlow, doneTracks, started } from "../dayflow.js";
import { icon } from "./icons.js";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
// A past day's word, as Home's map counts it. Today, the days ahead and a skipped catch-up day have none.
const STATUS = { done: ["good", "Done"], partial: ["medium", "Partly done"], missed: ["warn", "Missed"] };

// One topic: its track named in words in its subject's colour, with a tick once its block is finished.
const topic = (s, done) =>
  el(
    "span",
    { class: `s-${subjectOf(s.track)}${done ? " is-done" : ""}` },
    done ? icon("check") : null,
    el("span", { class: "oday-track", text: trackLabel(s.track) }),
    ` ${s.topic}`,
    done ? el("span", { class: "sr-only", text: " (done)" }) : null,
  );

// One day: the whole row is the link to its page. `done` is the tracks finished so far, or null for a day ahead,
// which has nothing to mark. From 1100px the days are a calendar, and --wd is the day's weekday column.
const dayRow = (e, todayDay, status, done) => {
  const isToday = e.day === todayDay;
  const [tone, word] = STATUS[status] ?? [];
  return el(
    "li",
    { style: { "--wd": String(weekday(e.date)) } },
    el(
      "a",
      { class: `oday${isToday ? " is-today" : ""}${e.kind === "catchup" ? " is-catchup" : ""}${done ? " has-marks" : ""}${word ? ` is-${status}` : ""}`, href: `day.html?d=${e.day}`, "aria-current": isToday ? "date" : null },
      el(
        "span",
        { class: "oday-when" },
        el("b", { text: `Day ${e.day}` }),
        el("span", { class: "small", text: longDate(e.date) }),
        isToday ? el("span", { class: "oday-now", text: "Today" }) : null,
        word ? el("span", { class: `tag ${tone} oday-status` }, status === "done" ? icon("check") : null, word) : null,
      ),
      el("span", { class: "oday-plan" }, e.slots.map((s) => topic(s, done?.has(s.track) ?? false))),
    ),
  );
};

const month = (m, rows, hasCards, opened) =>
  el(
    "details",
    { class: "month", "data-k": `m${m}`, open: opened },
    el("summary", {}, el("span", { class: "month-t", text: `Month ${m}` }), el("span", { class: `tag${hasCards ? " good" : ""}`, text: hasCards ? "cards ready" : "cards not written yet" })),
    el("div", { class: "wdays", "aria-hidden": "true" }, WEEKDAYS.map((d) => el("span", { text: d }))),
    el("ol", { class: "odays" }, rows),
  );

const render = ({ outline, cardsByDay, schedule, problemsById, lessonIndex }) => {
  const now = today();
  const state = getState();
  const todayDay = dayNumber(now);
  // Only a day up to today can have work saved.
  const flows = new Map(outline.filter((e) => e.day <= todayDay).map((e) => [e.day, dayFlow(dayModel(e.day, outline, cardsByDay, schedule, problemsById, state, now, lessonIndex))]));
  const startedDays = new Set([...flows].filter(([, flow]) => started(flow)).map(([day]) => day));
  const months = [...new Set(outline.map((e) => e.month))];
  return el(
    "div",
    {},
    el("h1", { text: "Outline" }),
    el("p", { class: "small", text: "All 180 days at a glance. Day 0 is the baseline." }),
    months.map((m) => {
      const entries = outline.filter((e) => e.month === m);
      const rows = entries.map((e) => dayRow(e, todayDay, cellStatus(e, state, todayDay, startedDays), flows.has(e.day) ? doneTracks(flows.get(e.day)) : null));
      return month(m, rows, entries.some((e) => cardsByDay[e.day]), entries.some((e) => e.day === todayDay) || (m === 1 && todayDay < 1));
    }),
  );
};

renderHeader("outline.html");
loadData()
  .then((data) => {
    const app = document.getElementById("app");
    // A redraw (progress synced from another device) keeps the months the reader has open.
    onExternalChange(guarded(() => rerender(app, () => render(data))));
    app.replaceChildren(render(data));
  })
  .catch(showError);
