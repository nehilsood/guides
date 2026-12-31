import { el, zenButton } from "./common.js";
import { icon } from "./icons.js";
import { searchButton } from "./searchbox.js";
import { onStatus, getStatus, describe } from "./syncwire.js";

const NAV = [
  ["Home", "index.html", "home"],
  ["Today", "day.html", "today"],
  ["Revise", "revise.html", "revise"],
  ["Outline", "outline.html", "outline"],
];

// The site's header. From 1024px it is one bar across the top: four tabs, search, the sync status,
// Settings. Under that the tabs
// are a bar at the bottom, and a slim row at the top holds search and Settings, with the sync status as a mark on it. No title:
// the browser's tab names the site.
export const renderHeader = (active) => {
  const here = (href) => (href === active ? "page" : null);
  const tabs = el(
    "nav",
    { class: "tabs", "aria-label": "Main" },
    NAV.map(([label, href, name]) => el("a", { href, "aria-current": here(href) }, icon(name), el("span", { text: label }))),
  );
  const { word, mark, about } = syncStatus();
  const settings = el("a", { class: "icon-btn", href: "settings.html", "aria-label": "Settings", "aria-describedby": about.id, "aria-current": here("settings.html") }, icon("settings"), mark);
  // On the day page, Zen is in the header under 1100px; from there it sits on the reading panel (day.js).
  const zen = active === "day.html" ? zenButton() : null;
  if (zen) document.addEventListener("keydown", (e) => e.key === "Escape" && zen.getAttribute("aria-pressed") === "true" && zen.click());
  const header = document.getElementById("site-header");
  header.append(el("a", { class: "skip-link", href: "#app", text: "Skip to content" }), tabs, searchButton(), el("div", { class: "site-tools" }, word, zen, settings, about));

  // Safari leaves a control that takes focus where it is when it is already in the window, even under a bar pinned at
  // the top (the page's scroll-padding only counts when Safari has to scroll). Bring it out from under the bar.
  document.addEventListener("focusin", ({ target }) => {
    const bar = document.querySelector(".sticky:not([hidden])") ?? (getComputedStyle(header).position === "sticky" ? header : null);
    if (!bar || target.closest(".sticky, .reader-top, .site-header")) return;
    const under = bar.getBoundingClientRect().bottom - target.getBoundingClientRect().top;
    if (under > 0) scrollBy({ top: -under - 8, behavior: "instant" });
  });
};

const SYNC_WORDS = { off: "Sync off", syncing: "Saving", synced: "Synced", error: "Not synced" };

// The status as a word beside Settings (from 1024px), and as a mark on Settings with the same words as its description
// (under that).
const syncStatus = () => {
  const text = el("span");
  const word = el("a", { class: "sync-dot", href: "settings.html" }, el("span", { class: "dot", "aria-hidden": "true" }), text);
  const mark = el("span", { class: "sync-mark", "aria-hidden": "true" });
  const about = el("span", { id: "sync-about", hidden: true });
  // The name starts with the visible word, so "click Sync off" works by voice: "Sync off. Sync not set up…", "Synced at 10:02".
  const paint = (st) => {
    const shown = SYNC_WORDS[st.kind] ?? "";
    const long = describe(st);
    word.dataset.kind = mark.dataset.kind = st.kind;
    word.title = about.textContent = long;
    word.setAttribute("aria-label", long.startsWith(shown) ? long : `${shown}. ${long}`);
    text.textContent = shown;
  };
  onStatus(paint);
  paint(getStatus());
  return { word, mark, about };
};
