// Service worker: keep the toolbar action enabled only on talishar.net tabs,
// and gate the declarativeNetRequest ads ruleset on the storage.enabled flag.

const TALISHAR_URL = /^https:\/\/(?:[a-z0-9-]+\.)*talishar\.net(?:[/:?#]|$)/i;
const ADS_RULESET_ID = "ads";

async function syncAction(tabId, url) {
  if (url && TALISHAR_URL.test(url)) {
    await chrome.action.enable(tabId);
  } else {
    await chrome.action.disable(tabId);
  }
}

async function syncAllTabs() {
  await chrome.action.disable();
  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.map((t) => syncAction(t.id, t.url)));
}

async function syncAdsRuleset(enabled) {
  const current = await chrome.declarativeNetRequest.getEnabledRulesets();
  const isOn = current.includes(ADS_RULESET_ID);
  if (enabled && !isOn) {
    await chrome.declarativeNetRequest.updateEnabledRulesets({
      enableRulesetIds: [ADS_RULESET_ID]
    });
  } else if (!enabled && isOn) {
    await chrome.declarativeNetRequest.updateEnabledRulesets({
      disableRulesetIds: [ADS_RULESET_ID]
    });
  }
}

async function syncAdsRulesetFromStorage() {
  const { enabled = true } = await chrome.storage.local.get("enabled");
  await syncAdsRuleset(enabled);
}

chrome.runtime.onInstalled.addListener(async () => {
  await syncAllTabs();
  await syncAdsRulesetFromStorage();
});

chrome.runtime.onStartup.addListener(async () => {
  await syncAllTabs();
  await syncAdsRulesetFromStorage();
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === "loading") {
    syncAction(tabId, tab.url);
  }
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await chrome.tabs.get(tabId);
  syncAction(tabId, tab.url);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !("enabled" in changes)) return;
  syncAdsRuleset(changes.enabled.newValue !== false);
});
