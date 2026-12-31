// The view: which parts around what is being read are put away. "no-list" hides the day's list on a wide window;
// "zen" leaves only what is being read, on the day page. Kept on this device, never synced.

export const VIEW_KEY = "sde2:v1:view";
export const VIEW_PARTS = ["no-list", "zen"];

// The saved view (its parts, space-separated) with one part put away or brought back. A part the site no
// longer has is dropped.
export const flipView = (view, part) => {
  const away = new Set(view.split(" ").filter((p) => VIEW_PARTS.includes(p)));
  if (!away.delete(part)) away.add(part);
  return [...away].join(" ");
};
