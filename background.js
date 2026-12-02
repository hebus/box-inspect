// Clic sur l'icône ou raccourci : injecte (ou bascule) le content script dans l'onglet actif.
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
  } catch (e) {
    chrome.action.setBadgeText({ tabId: tab.id, text: "!" });
    chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: "#b91c1c" });
  }
});

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type !== "inspect-state" || !sender.tab?.id) return;
  chrome.action.setBadgeText({ tabId: sender.tab.id, text: msg.active ? "ON" : "" });
  chrome.action.setBadgeBackgroundColor({ tabId: sender.tab.id, color: "#6366f1" });
});
