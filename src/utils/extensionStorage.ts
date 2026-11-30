// Cross-browser persistent storage utility (Chrome, Firefox & Web fallback)

export function getInitialStorageItem<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : defaultValue;
  } catch {
    return defaultValue;
  }
}

export async function getStorageItem<T>(key: string, defaultValue: T): Promise<T> {
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    try {
      const result = await chrome.storage.local.get([key]);
      if (result && result[key] !== undefined) {
        return result[key] as T;
      }
    } catch (err) {
      console.warn(`[Storage] Error reading ${key} from chrome.storage:`, err);
    }
  }

  // Fallback to localStorage
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : defaultValue;
  } catch {
    return defaultValue;
  }
}

export async function setStorageItem<T>(key: string, value: T): Promise<void> {
  // Always mirror in localStorage for immediate synchronous reads and offline fallbacks
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`[Storage] Error writing ${key} to localStorage:`, err);
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    try {
      await chrome.storage.local.set({ [key]: value });
    } catch (err) {
      console.warn(`[Storage] Error writing ${key} to chrome.storage:`, err);
    }
  }
}

export async function removeStorageItem(key: string): Promise<void> {
  try {
    localStorage.removeItem(key);
  } catch (err) {
    console.warn(`[Storage] Error removing ${key} from localStorage:`, err);
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    try {
      await chrome.storage.local.remove([key]);
    } catch (err) {
      console.warn(`[Storage] Error removing ${key} from chrome.storage:`, err);
    }
  }
}
