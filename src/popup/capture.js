import { callPage, extApi } from "../lib/browser.js";
import { download, fileSlug, UserError } from "./dom.js";
import { requireTab, state } from "./state.js";

const MAX_PAGE_HEIGHT = 12_000;
// Browsers allow about two captures a second.
const CAPTURE_GAP_MS = 560;
// Taller canvases come out blank in some browsers.
const MAX_CANVAS_HEIGHT = 16_384;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function captureVisible(tab) {
  const dataUrl = await extApi.tabs.captureVisibleTab(tab.windowId, { format: "png" });
  if (!dataUrl) throw new Error("Empty capture");
  const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: "image/png" });
}

export async function copyScreenshot() {
  const blob = await captureVisible(await requireTab());
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return "Screenshot copied. Paste it anywhere.";
  } catch {
    // Some browsers only allow copying text from a popup.
    download(blob, `cmh-${fileSlug(state.domain)}.png`);
    return "Screenshot saved to your downloads.";
  }
}

export async function saveScreenshot() {
  download(await captureVisible(await requireTab()), `cmh-${fileSlug(state.domain)}.png`);
  return "Screenshot saved to your downloads.";
}

async function stitch(frames, page) {
  const scale = frames[0].image.width / page.viewportWidth;
  const cssHeight = Math.min(frames.at(-1).y + page.viewportHeight, MAX_PAGE_HEIGHT);
  const shrink = Math.min(1, MAX_CANVAS_HEIGHT / (cssHeight * scale));
  const canvas = new OffscreenCanvas(Math.round(frames[0].image.width * shrink), Math.round(cssHeight * scale * shrink));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas available");
  for (const { y, image } of frames) {
    ctx.drawImage(image, 0, Math.round(y * scale * shrink), Math.round(image.width * shrink), Math.round(image.height * shrink));
    image.close();
  }
  return canvas.convertToBlob({ type: "image/png" });
}

/** Scrolls through the page, captures each screenful, and saves one tall image. */
export async function saveFullPage() {
  const tab = await requireTab();
  const page = await callPage(tab.id, "tools", "startCapture");
  const height = Math.min(page.height, MAX_PAGE_HEIGHT);
  const frames = [];
  try {
    for (let y = 0; y < height; y += page.viewportHeight) {
      const actual = await callPage(tab.id, "tools", "captureScroll", y);
      if (actual === null) throw new UserError("The capture was interrupted. Please try again.");
      await wait(CAPTURE_GAP_MS);
      // Without this, switching tabs mid-way would capture a different site.
      await requireTab();
      frames.push({ y: actual, image: await createImageBitmap(await captureVisible(tab)) });
      if (actual + page.viewportHeight >= height) break;
    }
  } finally {
    await callPage(tab.id, "tools", "endCapture").catch(() => {});
  }
  download(await stitch(frames, page), `cmh-${fileSlug(state.domain)}-full.png`);
  return page.height > MAX_PAGE_HEIGHT
    ? { text: `Saved the first ${MAX_PAGE_HEIGHT.toLocaleString("en-US")} pixels. The page is longer than that.`, tone: "warn" }
    : "Full page saved to your downloads.";
}
