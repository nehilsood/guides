// Search over the plan, in the browser: an index of what the pages have already loaded, and the words typed matched
// against it. Pure: pages/searchbox.js draws it, the tests check it.
//
// Solve-first holds here too. A coding block gives only its title, and a problem only its name: the help and the
// explanation the day page hides until a problem is solved are never put in the index. A lesson gives its text, named
// field by field in lessonText, and never the answers to its questions.

import { dayModel } from "./models.js";
import { subjectOf } from "./subjects.js";
import { plain } from "./format.js";

// Text as it is matched: lower case, no accents, and one space for every run of signs, so "cache-aside" is two words.
// "+" and "#" stay, for C++ and C#.
const words = (text) => text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").match(/[\p{L}\p{N}+#]+/gu) ?? [];
const DAY = /\bday\s+(?=\d)/gi; // "day 4" is one word, so it does not find a "mock 4" on another day
const keyOf = (text) => words(text).map((w) => ` ${w}`).join("");

const NOTHING_SAVED = { days: {}, items: {}, stories: {} };
const BEFORE_THE_PLAN = "2000-01-01"; // no day is today, so no day has a row that comes and goes

// "Find Peak Element (Medium) · cold…" -> the problem's name and how hard it is. A task that is not a problem has none.
const NAMED = /^([^·:]+?) \((Easy|Medium|Hard)\b/;

const lessonText = (b) =>
  [b.why, ...(b.goals ?? []), ...b.lesson.flatMap((step) => [step.lead, step.text]), ...(b.mistakes ?? [])]
    .filter(Boolean)
    .flatMap((t) => t.split(/\n{2,}/))
    .map((t) => plain(t).replace(/\s+/g, " ").trim());

export const buildIndex = (data) => {
  const lessons = [];
  const passages = [];
  const problems = new Map(); // by name: the day it is first set, not the days it is solved again
  const addProblem = (title, difficulty, day, row) => problems.set(title, { title, difficulty, day, row, subject: "code", key: keyOf(title) });
  const days = data.outline.map((entry) => dayModel(entry.day, data.outline, data.cardsByDay, data.schedule, data.problemsById, NOTHING_SAVED, BEFORE_THE_PLAN));
  for (const { day, blocks } of days)
    for (const b of blocks) {
      const title = plain(b.title);
      lessons.push({ title, day, row: b.key, subject: subjectOf(b.track), key: `${keyOf(title)} day${day} ${day}` });
      if (b.lesson) passages.push({ title, day, row: b.key, subject: subjectOf(b.track), text: lessonText(b) });
      for (const p of b.problems) addProblem(p.title, p.difficulty, day, b.key);
    }
  for (const { day, blocks } of days)
    for (const b of blocks)
      for (const t of b.tasks) {
        const known = t.linked ? data.problemsById[t.flagId.slice(2)] : null; // a task can spell a problem's name its own way
        const [, name, difficulty] = known ? [null, known.title, known.difficulty] : t.text.match(NAMED) ?? [];
        if (name && !problems.has(name)) addProblem(name, difficulty, day, b.key);
      }
  const guides = Object.values(data.lessonIndex).map(({ title, label, url, track }) => ({ title, label, url, subject: subjectOf(track), key: keyOf(title) }));
  return { lessons, problems: [...problems.values()], guides, passages };
};

// A typed word as a pattern for text as it is written.
const pattern = (w) => w.replaceAll("+", "\\+") + (/^\d+$/.test(w) ? "(?![\\p{L}\\p{N}])" : "");

// Every word typed has to start a word of the entry; a number has to be the whole of one, so "day 4" is not Day 41.
const isNumber = (w) => /^(day)?\d+$/.test(w);
const matches = (key, typed) => typed.every((w) => `${key} `.includes(isNumber(w) ? ` ${w} ` : ` ${w}`));

// What was typed, as typed, at the start of a title; then anywhere in it; then its words apart. Ties stay in plan order.
const rank = (key, phrase) => (key.startsWith(phrase) ? 0 : key.includes(phrase) ? 1 : 2);

// The words typed, together and in order, whatever signs or spaces are between them in the text.
const GAP = "[^\\p{L}\\p{N}+#]+";
const inText = (typed) => new RegExp(`(?<![\\p{L}\\p{N}])${typed.map(pattern).join(GAP)}`, "iu");

// `text` cut at words to SNIPPET characters or fewer around the match.
const SNIPPET = 140;
const LEAD = 40;
const snippet = (text, at) => {
  if (text.length <= SNIPPET) return text;
  const from = at <= LEAD ? 0 : text.lastIndexOf(" ", at - LEAD) + 1;
  const room = SNIPPET - (from ? 1 : 0) - 1;
  const to = text.length - from <= room ? text.length : text.lastIndexOf(" ", from + room);
  return `${from ? "…" : ""}${text.slice(from, to)}${to < text.length ? "…" : ""}`;
};

// `days` is the saved progress by day: notes are read as they are now, so they are not in the index.
export const search = (index, query, days = {}) => {
  const typed = words(query.replace(DAY, "day"));
  const phrase = keyOf(query);
  const find = (entries) => (typed.length ? entries.filter((e) => matches(e.key, typed)).sort((a, b) => rank(a.key, phrase) - rank(b.key, phrase)) : []);
  const lessons = find(index.lessons);
  const listed = new Set(lessons.map((l) => l.row));
  const found = typed.join("").length > 1 ? inText(typed) : null; // one letter is in every lesson
  const mention = ({ text, ...where }) => {
    for (const t of text) {
      const at = t.search(found);
      if (at >= 0) return [{ ...where, snippet: snippet(t, at) }];
    }
    return [];
  };
  const notes = Object.entries(days).filter(([, d]) => d.notes).map(([day, d]) => ({ title: `Day ${day}`, day: Number(day), row: "close", subject: "gen", text: [d.notes.replace(/\s+/g, " ").trim()] }));
  return {
    lessons,
    problems: find(index.problems),
    guides: find(index.guides),
    mentions: found ? (index.passages ?? []).filter((p) => !listed.has(p.row)).flatMap(mention) : [],
    notes: found ? notes.flatMap(mention) : [],
  };
};

// `text` in parts, those the query matched marked.
export const marks = (text, query) => {
  const typed = [...new Set(words(query))].sort((a, b) => b.length - a.length);
  if (!typed.length) return [{ text, hit: false }];
  const any = typed.map(pattern).join("|");
  const parts = text.split(new RegExp(`(?<![\\p{L}\\p{N}])(${any})`, "giu"));
  return parts.map((t, i) => ({ text: t, hit: i % 2 === 1 })).filter((p) => p.text);
};
