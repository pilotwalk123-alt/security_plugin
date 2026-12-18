// Service workers can't create blob: URLs, so the background asks this
// hidden offscreen page to make them for chrome.downloads.
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.target !== 'offscreen' || msg.type !== 'makeBlobUrl') return false;
  const blob = new Blob([msg.text], { type: `${msg.mime};charset=utf-8` });
  sendResponse({ url: URL.createObjectURL(blob) });
  return false;
});
