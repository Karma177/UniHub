// UniHub Content Script (Chrome & Firefox MV3)
// Listens for extraction and scan requests from the UniHub extension panel

if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request && request.type === 'EXTRACT_PAGE_CONTENT') {
      try {
        const selection = window.getSelection() ? window.getSelection().toString().trim() : '';
        const bodyText = document.body ? document.body.innerText : '';
        
        // Prioritize highlighted text if user selected any text on the page
        const textToScan = selection.length > 5 ? selection : bodyText;

        sendResponse({
          success: true,
          url: window.location.href,
          title: document.title,
          selectedText: selection,
          pageText: textToScan
        });
      } catch (err) {
        sendResponse({
          success: false,
          error: err instanceof Error ? err.message : String(err)
        });
      }
    }
    return true; // Keep message channel open for async response
  });
}
