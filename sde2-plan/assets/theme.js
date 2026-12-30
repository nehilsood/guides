/* Applies the saved colour theme before first paint: light, dark, or (no key) follow the device.
   Settings > Appearance writes the key. */
(function () {
  var KEY = "sde2:v1:theme";
  var value = null;
  try { value = window.localStorage.getItem(KEY); } catch (e) { /* storage blocked: follow the device */ }
  if (value === "light" || value === "dark") document.documentElement.setAttribute("data-theme", value);
})();

/* Applies the saved view before first paint: the menu or the day's list put away, or Zen. The top bar's buttons
   write the key (js/view.js). */
(function () {
  var value = null;
  try { value = window.localStorage.getItem("sde2:v1:view"); } catch (e) { /* storage blocked: show everything */ }
  if (value) document.documentElement.setAttribute("data-view", value);
})();

/* Moving between pages crossfades (plan.css) with the tab bar held still. That only reads well when the new page's
   first frame already has its tab bar, which a browser that holds the first frame for the page script gives. In
   one that does not, skip the crossfade and load as before. */
window.addEventListener("pagereveal", function (e) {
  if (e.viewTransition && !document.querySelector(".tabs")) e.viewTransition.skipTransition();
});
