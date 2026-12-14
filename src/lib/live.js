import { analyzePerformanceVitals, analyzeMediaAssets, analyzeMobileReadiness, parseResponseHeaders } from "./health.js";
import { analyzeIndexability, analyzePageSeo, analyzeSiteAudit, evaluateSocialPreview } from "./seo.js";
import { analyzeTracking, analyzeTypographyAndColors, detectTechAndPixels, parseWpAssetsFromUrls } from "./stack.js";

/** Turns a raw page scan into the findings the popup shows and the reports export. */
export function analyzeScan(scan) {
  if (!scan?.snapshot) return null;
  const { snapshot, siteFiles, main } = scan;
  const liveHeaders = parseResponseHeaders(scan.headers);
  const robotsText = siteFiles.robotsTxt.isHtml ? "" : siteFiles.robotsTxt.text;
  const inlineTagIds = scan.tracking.inlineText.match(/\bGTM-[A-Z0-9]{4,12}\b|\bG-[A-Z0-9]{6,12}\b/g) ?? [];
  return {
    url: snapshot.url,
    ...parseWpAssetsFromUrls(snapshot.assets, snapshot.protocol),
    stack: detectTechAndPixels({
      ...snapshot,
      globals: main.globals,
      htmlHints: [...snapshot.htmlHints, ...main.hints],
      urls: [...snapshot.urls, ...scan.tracking.resourceUrls, ...inlineTagIds],
    }),
    audit: analyzeSiteAudit(snapshot, siteFiles),
    indexability: analyzeIndexability(snapshot, siteFiles.robotsTxt, liveHeaders),
    social: evaluateSocialPreview(snapshot),
    sitemapHint: robotsText.match(/^[ \t]*sitemap[ \t]*:[ \t]*(https?:\/\/\S+)/im)?.[1] ?? "",
    seo: analyzePageSeo(snapshot),
    design: analyzeTypographyAndColors(scan.design),
    liveHeaders,
    vitals: analyzePerformanceVitals(scan.timings),
    responsive: analyzeMobileReadiness(scan.responsive),
    media: analyzeMediaAssets(snapshot.images, scan.bytesByUrl),
    tracking: analyzeTracking({ ...scan.tracking, runtime: main.runtime, dataLayer: main.dataLayer }),
  };
}
