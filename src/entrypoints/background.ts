export default defineBackground(() => {
  chrome.action.onClicked.addListener(async () => {
    const url = chrome.runtime.getURL('studio.html');
    const [t] = await chrome.tabs.query({ url });
    if (t?.id) {
      chrome.tabs.update(t.id, { active: true });
      chrome.windows.update(t.windowId, { focused: true });
    } else chrome.tabs.create({ url });
  });
});
