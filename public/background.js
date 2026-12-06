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
    if (typeof chrome.sidePanel.close === 'function' && chrome.windows?.getLastFocused) {
      chrome.windows.getLastFocused((win) => {
        if (win?.id) {
          chrome.sidePanel.close({ windowId: win.id }).catch(() => {});
        }
      });
    }

    // Chrome universal close: temporarily disable sidePanel for active tab in last focused window to dismiss it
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
        chrome.tabs?.query({ active: true, lastFocusedWindow: true }, (tabs) => {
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
  const targetPopup = mode === 'popup' ? 'sidepanel.html?mode=popup' : '';

  if (browserAPI && browserAPI.action && typeof browserAPI.action.setPopup === 'function') {
    browserAPI.action.setPopup({ popup: targetPopup }).catch(() => {});
  }
  if (browserAPI && browserAPI.browserAction && typeof browserAPI.browserAction.setPopup === 'function') {
    browserAPI.browserAction.setPopup({ popup: targetPopup }).catch(() => {});
  }

  if (typeof chrome !== 'undefined' && chrome.sidePanel && typeof chrome.sidePanel.setPanelBehavior === 'function') {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: mode !== 'popup' })
      .catch(() => {});
  }
}

function syncLaunchModeFromStorage() {
  if (!browserAPI || !browserAPI.storage || !browserAPI.storage.local) {
    setActionPopupMode('sidebar');
    return;
  }
  browserAPI.storage.local.get(['unihub_launch_mode'], (res) => {
    const savedMode = res && res.unihub_launch_mode === 'popup' ? 'popup' : 'sidebar';
    setActionPopupMode(savedMode);
  });
}

// Listen for messages from sidebar or popup window
if (browserAPI && browserAPI.runtime && browserAPI.runtime.onMessage) {
  browserAPI.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const tabId = sender && sender.tab ? sender.tab.id : undefined;

    // 1. Switch from Sidebar to Extension Toolbar Popup
    if (message && (message.type === 'SWITCH_TO_POPUP' || message.type === 'OPEN_POPUP')) {
      closeSidebar(tabId);
      if (browserAPI.storage && browserAPI.storage.local) {
        browserAPI.storage.local.set({ unihub_launch_mode: 'popup' }).catch(() => {});
      }
      setActionPopupMode('popup');

      if (browserAPI.action && browserAPI.action.setPopup) {
        browserAPI.action.setPopup({ popup: 'sidepanel.html?mode=popup' }).then(() => {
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

    // 2. Explicitly return from Popup to Sidebar
    if (message && message.type === 'DOCK_TO_SIDEBAR') {
      if (browserAPI.storage && browserAPI.storage.local) {
        browserAPI.storage.local.set({ unihub_launch_mode: 'sidebar' }).catch(() => {});
      }
      setActionPopupMode('sidebar');
      openSidebar(tabId);
      sendResponse({ success: true });
      return true;
    }
  });
}

// Background Pomodoro timer badge & alarms (keeps running visually while extension UI is closed)
const POMODORO_ALARM_END = 'unihub_pomodoro_end';
const POMODORO_ALARM_BADGE = 'unihub_pomodoro_badge';

function setExtensionBadge(text, bgColor) {
  const actionApi = browserAPI && (browserAPI.action || browserAPI.browserAction);
  if (!actionApi || typeof actionApi.setBadgeText !== 'function') return;
  try {
    const res = actionApi.setBadgeText({ text: text || '' });
    if (res && typeof res.catch === 'function') res.catch(() => {});
    if (bgColor && typeof actionApi.setBadgeBackgroundColor === 'function') {
      const colorRes = actionApi.setBadgeBackgroundColor({ color: bgColor });
      if (colorRes && typeof colorRes.catch === 'function') colorRes.catch(() => {});
    }
  } catch {
    // Ignore badge errors
  }
}

function getPomodoroPhaseSeconds(mode, settings) {
  const mins =
    mode === 'shortBreak'
      ? Number(settings?.shortBreakMinutes ?? 5)
      : mode === 'longBreak'
        ? Number(settings?.longBreakMinutes ?? 15)
        : Number(settings?.pomodoroMinutes ?? 25);
  const safeMins = Number.isFinite(mins) ? Math.max(1, Math.min(180, Math.round(mins))) : 25;
  return safeMins * 60;
}

function getBadgeColorForMode(mode) {
  if (mode === 'shortBreak') return '#0284c7';
  if (mode === 'longBreak') return '#10b981';
  return '#ef4444';
}

function resolvePomodoroBackgroundState(runtime, settings, nowMs) {
  if (!runtime || !runtime.isRunning || !runtime.targetEndTimeMs) {
    return { active: false, text: '', color: null, nextEndMs: null };
  }

  let curMode =
    runtime.mode === 'shortBreak' || runtime.mode === 'longBreak' ? runtime.mode : 'pomodoro';
  let curCycle = Math.max(0, Math.round(runtime.completedPomodorosInCycle || 0));
  let curEndMs = runtime.targetEndTimeMs;

  if (curEndMs <= nowMs) {
    const interval = Math.max(1, Math.round(Number(settings?.longBreakInterval ?? 4)));
    let settled = false;
    for (let i = 0; i < 48; i++) {
      if (curMode === 'pomodoro') {
        curCycle += 1;
        curMode = curCycle % interval === 0 ? 'longBreak' : 'shortBreak';
      } else {
        curMode = 'pomodoro';
      }
      const isBreak = curMode === 'shortBreak' || curMode === 'longBreak';
      const autoStart = isBreak
        ? Boolean(settings?.autoStartBreaks)
        : Boolean(settings?.autoStartPomodoros);

      if (!autoStart) {
        return { active: false, text: '✓', color: '#16a34a', nextEndMs: null };
      }

      const nextSecs = getPomodoroPhaseSeconds(curMode, settings);
      curEndMs = curEndMs + nextSecs * 1000;
      if (curEndMs > nowMs) {
        settled = true;
        break;
      }
    }
    if (!settled) {
      return { active: false, text: '✓', color: '#16a34a', nextEndMs: null };
    }
  }

  const remainingMs = Math.max(0, curEndMs - nowMs);
  const badgeText = remainingMs < 60000 ? '<1m' : `${Math.ceil(remainingMs / 60000)}m`;
  return {
    active: true,
    text: badgeText,
    color: getBadgeColorForMode(curMode),
    nextEndMs: curEndMs
  };
}

function syncPomodoroAlarmAndBadge() {
  if (!browserAPI || !browserAPI.storage || !browserAPI.storage.local) return;
  browserAPI.storage.local.get(['unihub_pomodoro_runtime', 'unihub_pomodoro_settings'], (res) => {
    const runtime = res && res.unihub_pomodoro_runtime ? res.unihub_pomodoro_runtime : null;
    const settings = res && res.unihub_pomodoro_settings ? res.unihub_pomodoro_settings : {};
    const status = resolvePomodoroBackgroundState(runtime, settings, Date.now());

    setExtensionBadge(status.text, status.color);

    const alarmsApi = browserAPI.alarms || (typeof chrome !== 'undefined' ? chrome.alarms : null);
    if (!alarmsApi) return;

    alarmsApi.clear(POMODORO_ALARM_END).catch?.(() => {});
    alarmsApi.clear(POMODORO_ALARM_BADGE).catch?.(() => {});

    if (status.active && status.nextEndMs) {
      try {
        alarmsApi.create(POMODORO_ALARM_END, { when: status.nextEndMs });
        alarmsApi.create(POMODORO_ALARM_BADGE, { periodInMinutes: 1 });
      } catch {
        // Ignore alarm scheduling errors
      }
    }
  });
}

// Synchronize toolbar action behavior with user's persisted launch mode (sidebar vs popup)
syncLaunchModeFromStorage();
syncPomodoroAlarmAndBadge();

if (browserAPI && browserAPI.storage && browserAPI.storage.onChanged) {
  browserAPI.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.unihub_launch_mode) {
      setActionPopupMode(changes.unihub_launch_mode.newValue === 'popup' ? 'popup' : 'sidebar');
    }
    if (area === 'local' && (changes.unihub_pomodoro_runtime || changes.unihub_pomodoro_settings)) {
      syncPomodoroAlarmAndBadge();
    }
  });
}

if (browserAPI && browserAPI.runtime && browserAPI.runtime.onStartup) {
  browserAPI.runtime.onStartup.addListener(() => {
    syncLaunchModeFromStorage();
    syncPomodoroAlarmAndBadge();
  });
}

// When the user clicks the toolbar icon in sidebar mode:
// (Must execute synchronously to preserve browser user-gesture requirements for sidebarAction / sidePanel)
if (browserAPI && browserAPI.action && browserAPI.action.onClicked) {
  browserAPI.action.onClicked.addListener((tab) => {
    if (browserAPI.sidebarAction && typeof browserAPI.sidebarAction.toggle === 'function') {
      browserAPI.sidebarAction.toggle().catch(() => {});
    } else if (browserAPI.sidebarAction && typeof browserAPI.sidebarAction.open === 'function') {
      browserAPI.sidebarAction.open().catch(() => {});
    } else if (typeof chrome !== 'undefined' && chrome.sidePanel && typeof chrome.sidePanel.open === 'function' && tab && tab.id) {
      chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
    }
  });
}

// Background auto-sync & Pomodoro alarms
const sharedAlarmsApi = (browserAPI && browserAPI.alarms) || (typeof chrome !== 'undefined' ? chrome.alarms : null);
if (sharedAlarmsApi) {
  sharedAlarmsApi.create('unihub_sync_interval', {
    periodInMinutes: 15
  });

  sharedAlarmsApi.onAlarm.addListener((alarm) => {
    if (alarm.name === 'unihub_sync_interval') {
      const runtimeApi = (browserAPI && browserAPI.runtime) || (typeof chrome !== 'undefined' ? chrome.runtime : null);
      if (runtimeApi && typeof runtimeApi.sendMessage === 'function') {
        const msgPromise = runtimeApi.sendMessage({ type: 'BACKGROUND_SYNC_TRIGGER' });
        if (msgPromise && typeof msgPromise.catch === 'function') msgPromise.catch(() => {});
      }
    } else if (alarm.name === POMODORO_ALARM_END || alarm.name === POMODORO_ALARM_BADGE) {
      syncPomodoroAlarmAndBadge();
    }
  });
}

// Extension installation or update listener
if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onInstalled) {
  chrome.runtime.onInstalled.addListener((details) => {
    console.log('[UniHub Service Worker] Extension installed or updated:', details.reason);
    syncLaunchModeFromStorage();
    syncPomodoroAlarmAndBadge();
  });
}
