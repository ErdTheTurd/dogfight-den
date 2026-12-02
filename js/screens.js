/**
 * Screen changes for the title, the sortie, the hangar, and the debrief.
 * Pure: no DOM, so a bad path can be tested without a browser.
 * shopFrom is the screen Back returns to, and it is only ever title, dead, or debrief.
 */

function stay(phase, shopFrom) {
  const from = shopFrom === "dead" || shopFrom === "debrief" ? shopFrom : "title";
  return { phase, shopFrom: from, launch: "" };
}

export function stepScreen(phase, shopFrom, action, held) {
  const cur = stay(phase, shopFrom);
  if (action === "takeoff") {
    if (phase !== "title") return null;
    return { phase: "play", shopFrom: cur.shopFrom, launch: "sortie" };
  }
  if (action === "fly") {
    if (phase !== "debrief") return null;
    return { phase: "play", shopFrom: cur.shopFrom, launch: "sortie" };
  }
  if (action === "respawn") {
    if (phase !== "dead") return null;
    return { phase: "play", shopFrom: cur.shopFrom, launch: "respawn" };
  }
  if (action === "end") {
    if (phase !== "play" && phase !== "dead" && phase !== "pause") return null;
    return { phase: "debrief", shopFrom: cur.shopFrom, launch: "ground" };
  }
  if (action === "hangar") {
    if (phase !== "title" && phase !== "dead" && phase !== "debrief") return null;
    return { phase: "shop", shopFrom: phase, launch: "" };
  }
  if (action === "back") {
    if (phase !== "shop") return null;
    return { phase: cur.shopFrom, shopFrom: cur.shopFrom, launch: "" };
  }
  if (action === "pause") {
    if (phase !== "play" && phase !== "dead") return null;
    return { phase: "pause", shopFrom: cur.shopFrom, launch: "", held: phase };
  }
  if (action === "resume") {
    if (phase !== "pause") return null;
    return { phase: held === "dead" ? "dead" : "play", shopFrom: cur.shopFrom, launch: "" };
  }
  if (action === "escape") {
    if (phase === "shop") return { phase: cur.shopFrom, shopFrom: cur.shopFrom, launch: "" };
    if (phase === "play" || phase === "dead") return { phase: "pause", shopFrom: cur.shopFrom, launch: "", held: phase };
    if (phase === "pause") return { phase: held === "dead" ? "dead" : "play", shopFrom: cur.shopFrom, launch: "" };
    if (phase === "debrief") return { phase: "title", shopFrom: "title", launch: "ground" };
    return null;
  }
  return null;
}
