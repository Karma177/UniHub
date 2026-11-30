// UniHub Background Service Worker (Chrome & Firefox MV3)

// Cross-browser API bridge
const browserAPI = typeof browser !== 'undefined' ? browser : (typeof chrome !== 'undefined' ? chrome : null);

// Helper to open the sidebar / side panel
function openSidebar(tabId) {
  // Firefox sidebarAction
  if (browserAPI && browserAPI.sidebarAction && typeof browserAPI.sidebarAction.open === 'function') {
    browserAPI.sidebarAction.open().catch((err) => {
      console.log('[UniHub] Note on open sidebar:', err);
    });
  } else if (typeof chrome !== 'undefined' && chrome.sidePanel) {
    // Chrome sidePanel
    if (typeof chrome.sidePanel.setPanelBehavior === 'function') {
      chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
    }

    if (typeof chrome.sidePanel.open === 'function') {
      if (tabId) {
        chrome.sidePanel.open({ tabId }).catch(() => {});
      } else {
        chrome.windows?.getCurrent((win) => {
          if (win?.id) {
            chrome.sidePanel.open({ windowId: win.id }).catch(() => {
              chrome.tabs?.query({ active: true, currentWindow: true }, (tabs) => {
                if (tabs && tabs[0]?.id) {
                  chrome.sidePanel.open({ tabId: tabs[0].id }).catch(() => {});
                }
              });
            });
          }
        });
      }
    }
  }
}

// Helper to close the sidebar / side panel
function closeSidebar(tabId) {
  // 1. Firefox: close sidebarAction
  if (browserAPI && browserAPI.sidebarAction && typeof browserAPI.sidebarAction.close === 'function') {
    browserAPI.sidebarAction.close().catch((err) => {
      console.log('[UniHub] Note on close sidebar:', err);
    });
  }

  // 2. Chrome: close sidePanel
  if (typeof chrome !== 'undefined' && chrome.sidePanel) {
    // Prevent toolbar icon from opening sidePanel when in popup mode
    if (typeof chrome.sidePanel.setPanelBehavior === 'function') {
      chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
    }

    // Chrome 141+ native sidePanel.close
    if (typeof chrome.sidePanel.close === 'function') {
      chrome.windows?.getCurrent((win) => {
        if (win?.id) {
          chrome.sidePanel.close({ windowId: win.id }).catch(() => {});
        }
      });
    }

    // Chrome universal close: temporarily disable sidePanel for active tab to dismiss it
    if (typeof chrome.sidePanel.setOptions === 'function') {
      const dismissTab = (targetTabId) => {
        chrome.sidePanel.setOptions({ tabId: targetTabId, enabled: false }).then(() => {
          // Re-enable in background so it can be reopened when user returns to sidebar mode
          setTimeout(() => {
            chrome.sidePanel.setOptions({ tabId: targetTabId, enabled: true }).catch(() => {});
          }, 300);
        }).catch(() => {});
      };

      if (tabId) {
        dismissTab(tabId);
      } else {
        chrome.tabs?.query({ active: true, currentWindow: true }, (tabs) => {
          if (tabs && tabs[0]?.id) {
            dismissTab(tabs[0].id);
          }
        });
      }
    }
  }
}

// Helper to set popup mode or sidebar mode on toolbar action
function setActionPopupMode(mode) {
  if (!browserAPI || !browserAPI.action || typeof browserAPI.action.setPopup !== 'function') return;
  if (mode === 'popup') {
    browserAPI.action.setPopup({ popup: 'sidepanel.html?mode=popup' }).catch(() => {});
    if (typeof chrome !== 'undefined' && chrome.sidePanel && typeof chrome.sidePanel.setPanelBehavior === 'function') {
      chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {});
    }
  } else {
    browserAPI.action.setPopup({ popup: '' }).catch(() => {});
    if (typeof chrome !== 'undefined' && chrome.sidePanel && typeof chrome.sidePanel.setPanelBehavior === 'function') {
      chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
    }
  }
}

// Listen for messages from sidebar or popup window
if (browserAPI && browserAPI.runtime && browserAPI.runtime.onMessage) {
  browserAPI.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const tabId = sender && sender.tab ? sender.tab.id : undefined;

    // 1. Switch from Sidebar to Extension Toolbar Popup
    if (message && (message.type === 'SWITCH_TO_POPUP' || message.type === 'OPEN_POPUP')) {
      // Close sidebar / side panel on both Firefox and Chrome
      closeSidebar(tabId);

      // Configure extension toolbar action to use the popup bubble
      if (browserAPI.action && browserAPI.action.setPopup) {
        browserAPI.action.setPopup({ popup: 'sidepanel.html?mode=popup' }).then(() => {
          // Open the native extension popup bubble
          if (browserAPI.action && typeof browserAPI.action.openPopup === 'function') {
            browserAPI.action.openPopup().catch(() => {});
          }
          sendResponse({ success: true });
        }).catch((err) => {
          sendResponse({ success: false, error: String(err) });
        });
      } else {
        sendResponse({ success: true });
      }
      return true; // Keep channel open
    }

    // 2. Return from Popup to Sidebar or when Popup closes
    if (message && (message.type === 'DOCK_TO_SIDEBAR' || message.type === 'POPUP_CLOSED_REOPEN_SIDEBAR')) {
      // Reset action popup so subsequent clicks on toolbar open sidebar
      setActionPopupMode('sidebar');

      // Automatically reopen sidebar
      openSidebar(tabId);

      sendResponse({ success: true });
      return true;
    }
  });
}

// Synchronize toolbar action behavior with user's preferred launch mode (sidebar vs popup)
if (browserAPI && browserAPI.storage && browserAPI.storage.local) {
  browserAPI.storage.local.get(['unihub_launch_mode'], (res) => {
    if (res && res.unihub_launch_mode) {
      setActionPopupMode(res.unihub_launch_mode);
    }
  });

  if (browserAPI.storage.onChanged) {
    browserAPI.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes.unihub_launch_mode) {
        setActionPopupMode(changes.unihub_launch_mode.newValue);
      }
    });
  }
}

// In Chrome 114+: clicking the toolbar action automatically opens the native Side Panel when in sidebar mode
if (typeof chrome !== 'undefined' && chrome.sidePanel && typeof chrome.sidePanel.setPanelBehavior === 'function') {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch((err) => {
    console.warn('[UniHub Service Worker] SidePanel behavior could not be set:', err);
  });
}

// When the user clicks the toolbar icon:
// If action popup is not set (sidebar mode):
// - In Firefox: toggle or open the native browser sidebar!
// - In Chrome: open sidePanel if setPanelBehavior was not supported
if (browserAPI && browserAPI.action && browserAPI.action.onClicked) {
  browserAPI.action.onClicked.addListener((tab) => {
    if (browserAPI.sidebarAction && typeof browserAPI.sidebarAction.toggle === 'function') {
      browserAPI.sidebarAction.toggle();
    } else if (browserAPI.sidebarAction && typeof browserAPI.sidebarAction.open === 'function') {
      browserAPI.sidebarAction.open();
    } else if (typeof chrome !== 'undefined' && chrome.sidePanel && typeof chrome.sidePanel.open === 'function' && tab && tab.id) {
      chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
    }
  });
}

// Background auto-sync alarm every 15 minutes
if (typeof chrome !== 'undefined' && chrome.alarms) {
  chrome.alarms.create('unihub_sync_interval', {
    periodInMinutes: 15
  });

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === 'unihub_sync_interval') {
      chrome.runtime.sendMessage({ type: 'BACKGROUND_SYNC_TRIGGER' }).catch(() => {});
    }
  });
}

// Extension installation or update listener
if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onInstalled) {
  chrome.runtime.onInstalled.addListener((details) => {
    console.log('[UniHub Service Worker] Extension installed or updated:', details.reason);
  });
}
