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
     is anchored at the panel and cannot travel further up the tree. The
     helpWrapper is rendered in every non-supporter variant of the panel. */
  div:has(> div > span[class*="_helpWrapper_"]) { display: none !important; }

  /* Hide all ads and their wrapper containers. AdUnit renders
     <div class="ad-unit" data-ad="..."> inside a dedicated sidebar/row
     wrapper (aside.rightRail, aside.leftRail, div.mobileAd, div.adRow —
     all CSS-module-hashed, each holds the ad as its sole child). Hiding
     just the ad-unit leaves the wrapper as an empty box, so :has() the
     parent too. [data-reviq-sticky-ad] is the bottom-right anchor. */
  :has(> .ad-unit),
  .ad-unit,
  [data-reviq-sticky-ad] { display: none !important; }

  /* Lobby deck-selection screen has its own LobbyAd component (grid-area:
     lobbyad) rendered inside a .gridLayoutWithAd grid that adds a dedicated
     third row for the ad. Hide the component and collapse the grid back to
     the ad-free template so .deckSelectorContainer (grid-area: weapons)
     gets that row's vertical space back. Class prefixes _lobbyAd_ and
     _gridLayoutWithAd_ are unique to Talishar-FE's Lobby module CSS. */
  [class*="_lobbyAd_"] { display: none !important; }
  [class*="_gridLayoutWithAd_"] {
    grid-template-columns: minmax(300px, 0.6fr) 2fr 260px !important;
    grid-template-rows: 240px 1fr !important;
    grid-template-areas:
      "hero weapons matchups"
      "chat weapons matchups" !important;
  }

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

// Auto-decline the cookie-consent banner (analytics opt-out). Talishar-FE's
// CookieConsent component only shows the banner when localStorage.cookieConsent
// is unset, and only loads Google Analytics when it equals "accepted". Writing
// "declined" at document_start suppresses the banner and keeps GA out. Also
// clears any _ga* cookies that may have been set during a previous visit when
// the user had accepted (mirrors clearAnalyticsCookies in privacyPreferences.ts).
function declineCookieConsent() {
  try {
    if (localStorage.getItem("cookieConsent") !== "declined") {
      localStorage.setItem("cookieConsent", "declined");
      localStorage.setItem("cookieConsentDate", new Date().toISOString());
    }
  } catch {}
  try {
    const expiry = "expires=Thu, 01 Jan 1970 00:00:00 GMT";
    for (const raw of document.cookie.split(";")) {
      const name = raw.split("=")[0].trim();
      if (name !== "_ga" && !name.startsWith("_ga_")) continue;
      document.cookie = `${name}=; ${expiry}; path=/`;
      document.cookie = `${name}=; ${expiry}; path=/; domain=.${location.hostname}`;
    }
  } catch {}
}

// Optimistic default: enabled. Adjust once storage resolves.
setEnabledMarker(true);
injectStyles();
declineCookieConsent();

chrome.storage.local.get("enabled").then(({ enabled = true }) => {
  setEnabledMarker(enabled);
  if (!enabled) removeStyles();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !("enabled" in changes)) return;
  const enabled = changes.enabled.newValue !== false;
  setEnabledMarker(enabled);
  if (enabled) {
    injectStyles();
    declineCookieConsent();
  } else {
    removeStyles();
  }
});
