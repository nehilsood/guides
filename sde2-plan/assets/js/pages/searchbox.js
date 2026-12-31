// Search on every page: the header's button, "/" or Ctrl/Cmd+K opens a window over the page. The field keeps the
// focus; the arrows move through what is found and Enter opens it.
import { el, getState, loadData, safeHref } from "./common.js";
import { icon } from "./icons.js";
import { buildIndex, search, marks } from "../search.js";

const FIRST = 6; // results shown in a group before "Show all"

const GROUPS = [
  ["lessons", "Lessons", (r) => `Day ${r.day}`],
  ["problems", "Problems", (r) => `${r.difficulty}, Day ${r.day}`],
  ["guides", "Guides", (r) => r.label],
  ["notes", "Your notes", (r) => r.title],
  ["mentions", "Mentioned in", (r) => `Day ${r.day}`],
];

const dayHref = (r) => `day.html?d=${r.day}&row=${encodeURIComponent(r.row)}`;

let index = null;
let all = new Set(); // the groups shown whole, for the words typed now

// Not type="search": Chrome gives that field its own Escape, which empties it and leaves the window open.
const input = el("input", {
  type: "text", name: "search", class: "search-in", role: "combobox", "aria-label": "Search lessons, problems, guides and your notes", "aria-expanded": "false", "aria-controls": "search-list", "aria-autocomplete": "list",
  autocomplete: "off", autocapitalize: "off", spellcheck: "false", enterkeyhint: "go", inputmode: "search", placeholder: "Topic, problem or day",
});
const list = el("div", { class: "search-list", id: "search-list", role: "listbox", "aria-label": "Results" });
const note = el("div", { class: "search-note" });
const count = el("p", { class: "search-count", role: "status" }); // under the list, so a list that runs on past the window says so
const dialog = el(
  "dialog",
  { class: "search", "aria-label": "Search" },
  el("div", { class: "search-top" }, icon("search"), input, el("button", { type: "button", class: "btn search-close", onclick: () => dialog.close(), text: "Close" })),
  note,
  list,
  count,
);

const options = () => [...list.querySelectorAll("[role=option]")];
const active = () => list.querySelector('[aria-selected="true"]');
const select = (node) => {
  active()?.setAttribute("aria-selected", "false");
  node?.setAttribute("aria-selected", "true");
  if (node) input.setAttribute("aria-activedescendant", node.id);
  else input.removeAttribute("aria-activedescendant");
};

const marked = (text) => marks(text, input.value).map((p) => (p.hit ? el("mark", { text: p.text }) : p.text));

// A note is its own words; a mention is a lesson's title with the line that holds the words under it.
const result = (key, r, id, meta) => {
  const guide = key === "guides";
  return el(
    "a",
    { id, role: "option", tabindex: "-1", "aria-selected": "false", class: `search-r s-${r.subject}`, href: guide ? safeHref(r.url) : dayHref(r), target: guide ? "_blank" : null, rel: guide ? "noopener" : null, onclick: () => dialog.close() },
    el("i", { "aria-hidden": "true" }),
    el("span", { class: "search-b" }, el("span", { class: "search-t" }, key === "mentions" ? r.title : marked(key === "notes" ? r.snippet : r.title)), key === "mentions" ? el("span", { class: "search-s" }, marked(r.snippet)) : null),
    el("span", { class: "search-m" }, meta, guide ? icon("external") : null),
  );
};

const group = (found) => ([key, name, meta]) => {
  const rows = found[key];
  if (!rows.length) return null;
  const shown = all.has(key) ? rows : rows.slice(0, FIRST);
  const more = () => {
    all.add(key);
    draw();
    select(document.getElementById(`search-${key}-${FIRST}`));
  };
  return el(
    "div",
    { role: "group", "aria-labelledby": `search-h-${key}` },
    el("p", { class: "search-h", id: `search-h-${key}`, text: name }),
    shown.map((r, i) => result(key, r, `search-${key}-${i}`, meta(r))),
    shown.length < rows.length ? el("div", { id: `search-${key}-more`, role: "option", "aria-selected": "false", class: "search-r search-more", onclick: more, text: `Show all ${rows.length}` }) : null,
  );
};

const draw = () => {
  const typed = input.value.trim();
  const found = index && search(index, typed, getState().days);
  const total = found ? GROUPS.reduce((n, [key]) => n + found[key].length, 0) : 0;
  list.toggleAttribute("aria-busy", !index);
  // What was typed is the whole name of something ("two sum"): its group comes first, so Enter opens it.
  const named = ([key]) => found[key][0]?.title.toLowerCase() === typed.toLowerCase();
  list.replaceChildren(...(total ? [...GROUPS].sort((a, b) => named(b) - named(a)).map(group(found)).filter(Boolean) : []));
  input.setAttribute("aria-expanded", String(total > 0));
  select(options()[0]);
  note.hidden = total > 0;
  if (!index) note.replaceChildren(el("p", { text: "Loading the plan…" }));
  else if (!typed) note.replaceChildren(el("p", { text: "Try “cache”, “two sum” or “day 41”. The guides and your notes are searched too." }));
  else if (!total) note.replaceChildren(el("p", {}, `Nothing matches “${typed}”. Try fewer words, or look through `, el("a", { href: "outline.html", text: "the outline" }), "."));
  count.textContent = index && typed ? `${total} result${total === 1 ? "" : "s"}` : "";
};

const load = async () => {
  if (index) return draw();
  draw();
  try {
    index = buildIndex(await loadData());
    draw();
  } catch {
    note.replaceChildren(el("p", { text: "The plan did not load. Check your connection, then try again." }), el("button", { type: "button", class: "btn search-retry", onclick: () => (input.focus(), load()), text: "Try again" }));
  }
};

const openSearch = () => {
  if (dialog.open) return;
  input.value = "";
  all = new Set();
  dialog.showModal();
  input.focus();
  load();
};

const STEP = { ArrowDown: 1, ArrowUp: -1 };

input.addEventListener("input", () => {
  all = new Set();
  list.scrollTop = 0;
  draw();
});
dialog.addEventListener("keydown", (e) => {
  if (e.key === "Escape") return e.stopPropagation(); // it closes search, and leaves Zen on under it
  if (e.target !== input || e.isComposing) return;
  if (STEP[e.key]) {
    e.preventDefault();
    const rows = options();
    const next = rows[(rows.indexOf(active()) + STEP[e.key] + rows.length) % rows.length];
    select(next);
    next?.scrollIntoView({ block: "nearest" });
  } else if (e.key === "Enter") {
    e.preventDefault();
    active()?.click();
  }
});
list.addEventListener("pointermove", (e) => {
  const row = e.target.closest("[role=option]");
  if (row && row !== active()) select(row);
});
// The window's own padding is none, so a click on the dialog itself is one on the page behind it.
dialog.addEventListener("click", (e) => e.target === dialog && dialog.close());

export const searchButton = () => {
  document.body.append(dialog);
  document.addEventListener("keydown", (e) => {
    const typing = e.target.closest?.("input, textarea, select, [contenteditable]");
    const slash = e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && !typing;
    const k = e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey;
    if (!slash && !k) return;
    e.preventDefault();
    openSearch();
  });
  return el(
    "button",
    { type: "button", class: "find", "aria-haspopup": "dialog", "aria-keyshortcuts": "/ Control+K Meta+K", onclick: openSearch },
    icon("search"),
    el("span", { class: "find-t" }, "Search", el("span", { class: "find-more", text: " lessons and problems" })),
    el("kbd", { "aria-hidden": "true", text: "/" }),
  );
};
