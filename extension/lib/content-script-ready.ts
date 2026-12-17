import type { ContentRequest, ContentResponse } from './messaging';

const CONTENT_SCRIPT_PATH = 'content-scripts/content.js';

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function pingTab(tabId: number): Promise<boolean> {
  try {
    const res = (await chrome.tabs.sendMessage(tabId, {
      type: 'PING',
    } satisfies ContentRequest)) as ContentResponse;
    return res.ok === true;
  } catch {
    return false;
  }
}

/**
 * Retry PING / inject until the content script responds (post-navigation race).
 */
export async function waitForContentScriptPing(
  tabId: number,
  timeoutMs = 20_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let injected = false;
  while (Date.now() < deadline) {
    if (await pingTab(tabId)) return;
    if (!injected) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          files: [CONTENT_SCRIPT_PATH],
        });
        injected = true;
      } catch {
        /* tab may still be loading */
      }
    }
    await sleep(400);
  }
  throw new Error(
    'Content script not responding. Refresh Sales Navigator (Cmd+R), then Resume.',
  );
}

/**
 * WXT dev builds register content scripts at runtime — tabs already open on
 * Sales Nav do not get the script until refresh. Inject on demand.
 */
export async function ensureContentScriptReady(tabId: number): Promise<void> {
  await waitForContentScriptPing(tabId, 15_000);
}

export async function fetchPageDiagnostics(tabId: number): Promise<{
  pageUrl: string;
  leadRows: number;
  leadLinks: number;
  sampleNames: string[];
} | null> {
  try {
    const res = (await chrome.tabs.sendMessage(tabId, {
      type: 'DIAGNOSTICS',
    })) as { ok: boolean; diagnostics?: unknown };
    if (res.ok && res.diagnostics) {
      return res.diagnostics as {
        pageUrl: string;
        leadRows: number;
        leadLinks: number;
        sampleNames: string[];
      };
    }
  } catch {
    /* ignore */
  }
  return null;
}
