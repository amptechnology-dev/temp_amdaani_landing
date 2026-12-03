// utils/watermark.js
// Invoice + Purchase template er shared watermark builder.
// Return: { css, html }. Text khali hole dutoi empty string.

const ORIENTATIONS = ["diagonal", "horizontal", "vertical"];
const ANGLES = { diagonal: -30, horizontal: 0, vertical: -90 };

const escapeHtml = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * @param {object} storedata  - storedata.settings.watermarkText / watermarkOrientation
 * @param {object} opts
 *   boxW, boxH : page-er approx size px e (font size hishab korar jonno)
 *   position   : "fixed" (har print page e repeat hoy) | "absolute" (parent er bhitore)
 */
export function buildWatermark(
  storedata,
  { boxW = 748, boxH = 1077, position = "fixed" } = {},
) {
  const text = String(storedata?.settings?.watermarkText ?? "")
    .trim()
    .slice(0, 40);
  if (!text) return { css: "", html: "" };

  const o = storedata?.settings?.watermarkOrientation;
  const orientation = ORIENTATIONS.includes(o) ? o : "diagonal";
  const angle = ANGLES[orientation];

  // Text-er line ta page er bhitore koto lomba hote parbe
  let avail;
  if (orientation === "horizontal") avail = boxW * 0.85;
  else if (orientation === "vertical") avail = boxH * 0.85;
  else
    avail = Math.min(
      (boxW * 0.9) / Math.cos(Math.PI / 6),
      (boxH * 0.9) / Math.sin(Math.PI / 6),
    );

  const fontPx = Math.round(
    Math.max(14, Math.min(avail / (text.length * 0.75), 90)),
  );
  const fontVw = ((fontPx / boxW) * 100).toFixed(2);

  const css = `
    .wm-mark {
      position: ${position}; inset: 0; display: flex; align-items: center; justify-content: center;
      pointer-events: none; z-index: 1; overflow: hidden;
    }
    .wm-mark span {
      font-family: Arial, sans-serif; font-weight: 800; line-height: 1; letter-spacing: 0.05em;
      font-size: min(${fontPx}px, ${fontVw}vw);
      color: rgba(0,0,0,0.07); transform: rotate(${angle}deg);
      white-space: nowrap; user-select: none;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
  `;

  const html = `<div class="wm-mark"><span>${escapeHtml(text)}</span></div>`;
  return { css, html };
}