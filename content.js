// Content script (isolated world): injects CSS and mirrors the enable state
// onto a <html> dataset attribute so page-hook.js (MAIN world) can respect it.
const STYLE_ID = "tes-injected-styles";
const CSS = `
  /* Hide "Support Us!" button in the header (NavLink to /premium). */
  nav li:has(> a[href="/premium"]) { display: none !important; }

  /* Hide "Support us on Metafy" buttons wherever they appear. */
  a[href*="metafy.gg"] { display: none !important; }

  /* Hide the Rust Counter panel. Vite preserves CSS-module local names as
     class prefixes (_panel_<hash>, _helpWrapper_<hash>, _helpIcon_<hash>).
     helpWrapper and helpIcon are declared only in RustCounterPanel.module.css,
     so a class-substring match on either is unique to this panel.
     Each rule is split out so a parse issue in one can't invalidate the others. */

  /* Walk up from the helpWrapper <span> to the panel root <div>: panel >
     titleRow(div) > helpWrapper(span). Child combinators only, so the match
     is anchored at the panel and cannot travel further up the tree. */
  div:has(> div > span[class*="_helpWrapper_"]) { display: none !important; }

  /* Fallbacks via the counter sprite and the clear-ad button (counters > 0). */
  div:has(> div > span > img[src$="rust-counter.webp"]) { display: none !important; }
  div:has(> div > #clearRust) { display: none !important; }

  /* Hide the "Ad Blocker Detected" popup. Structural signature: container
     div has a child div containing both a Metafy link inside a <p> and a
     dismiss <button> — unique to AdBlockingRecovery in Talishar-FE. */
  div:has(> div > p > a[href*="metafy.gg"]):has(> div > button) {
    display: none !important;
  }
`;

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  (document.head || document.documentElement).appendChild(style);
}

function removeStyles() {
  document.getElementById(STYLE_ID)?.remove();
}

function setEnabledMarker(enabled) {
  document.documentElement.dataset.tesEnabled = enabled ? "true" : "false";
}

// Optimistic default: enabled. Adjust once storage resolves.
setEnabledMarker(true);
injectStyles();

chrome.storage.local.get("enabled").then(({ enabled = true }) => {
  setEnabledMarker(enabled);
  if (!enabled) removeStyles();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !("enabled" in changes)) return;
  const enabled = changes.enabled.newValue !== false;
  setEnabledMarker(enabled);
  if (enabled) injectStyles();
  else removeStyles();
});
