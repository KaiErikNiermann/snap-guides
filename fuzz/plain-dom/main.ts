import { mountPlainDom } from "../../examples/plain-dom/plain-dom.js";
// The page the fuzz spec explores. ?sizing=border|content sets the boxes' CSS
// box-sizing (the example overrides it), ?border=N their border width in px,
// ?frac=1 fractional sizes and positions.
const params = new URLSearchParams(location.search);
const stage = document.querySelector<HTMLElement>("#stage");
document.documentElement.style.setProperty("--border", `${params.get("border") ?? "1"}px`);
document.documentElement.dataset.sizing = params.get("sizing") ?? "content";
const frac = params.get("frac") === "1";
const boxes = frac
  ? [
      { id: "a", x: 40.25, y: 40.5, width: 160.5, height: 90.25 },
      { id: "b", x: 280.75, y: 70.125, width: 121, height: 119.5 },
      { id: "c", x: 470.333, y: 30.666, width: 180.796875, height: 70.5 },
      { id: "d", x: 90.5, y: 230.5, width: 141, height: 61 },
      { id: "e", x: 360, y: 260.25, width: 200.5, height: 100.75 },
    ]
  : undefined;
if (stage) mountPlainDom(stage, boxes ? { boxes } : {});
