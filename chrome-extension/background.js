/**
 * LinkedIn DMS Cookie Bridge - Background Service Worker
 *
 * Automatically captures LinkedIn session cookies (li_at, JSESSIONID)
 * and pushes them to the linkedin-dms service whenever they change.
 *
 * Key correctness requirements:
 * - Always send BOTH li_at AND jsessionid together (never one without the other)
 * - JSESSIONID may have surrounding quotes ("ajax:...") - strip them
 * - Use account_id from storage to avoid duplicate registrations
 */

const LINKEDIN_URL = 'https://www.linkedin.com';
const COOKIE_LI_AT = 'li_at';
const COOKIE_JSESSIONID = 'JSESSIONID';

async function getServiceUrl() {
  const result = await chrome.storage.local.get(['serviceUrl']);
  return result.serviceUrl || 'http://localhost:8899';
}

async function getAccountId() {
  const result = await chrome.storage.local.get(['accountId']);
  return result.accountId || null;
}

/**
 * Fetch both required LinkedIn cookies.
 * Returns null if either is missing (LinkedIn not logged in).
 */
async function getLinkedInCookies() {
  const [liAt, jsessionid] = await Promise.all([
    chrome.cookies.get({ url: LINKEDIN_URL, name: COOKIE_LI_AT }),
    chrome.cookies.get({ url: LINKEDIN_URL, name: COOKIE_JSESSIONID })
  ]);

  if (!liAt || !jsessionid) {
    console.log('[LinkedInDMS] Missing cookies - user may not be logged in');
    return null;
  }

  // JSESSIONID may be stored with surrounding quotes by LinkedIn
  const jsessionidValue = jsessionid.value.replace(/^"|"$/g, '');

  return {
    li_at: liAt.value,
    jsessionid: jsessionidValue
  };
}

/**
 * Push fresh cookies to the service's /accounts/refresh endpoint.
 * Uses stored account_id if available.
 */
async function pushCookiesToService(cookies) {
  const serviceUrl = await getServiceUrl();
  const accountId = await getAccountId();

  if (!accountId) {
    console.log('[LinkedInDMS] No account_id stored - skipping push. Register first via popup.');
    return;
  }

  try {
    const response = await fetch(`${serviceUrl}/accounts/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        account_id: accountId,
        li_at: cookies.li_at,
        jsessionid: cookies.jsessionid
      })
    });

    if (response.ok) {
      console.log('[LinkedInDMS] Cookies refreshed successfully');
      await chrome.storage.local.set({ lastRefresh: Date.now(), lastStatus: 'ok' });
    } else {
      const text = await response.text();
      console.error('[LinkedInDMS] Refresh failed:', response.status, text);
      await chrome.storage.local.set({ lastStatus: `error:${response.status}` });
    }
  } catch (err) {
    console.error('[LinkedInDMS] Network error pushing cookies:', err.message);
    await chrome.storage.local.set({ lastStatus: `network_error:${err.message}` });
  }
}

/**
 * Listen for LinkedIn cookie changes and auto-push to service.
 */
chrome.cookies.onChanged.addListener(async (changeInfo) => {
  const cookie = changeInfo.cookie;

  // Only care about LinkedIn cookies being set (not removed)
  if (changeInfo.removed) return;
  if (!cookie.domain.endsWith('linkedin.com')) return;
  if (cookie.name !== COOKIE_LI_AT && cookie.name !== COOKIE_JSESSIONID) return;

  console.log(`[LinkedInDMS] Cookie changed: ${cookie.name}`);

  // Fetch both cookies together to ensure consistency
  const cookies = await getLinkedInCookies();
  if (!cookies) return;

  await pushCookiesToService(cookies);
});

/**
 * Periodic heartbeat every 30 minutes via alarms.
 * Handles cases where cookies change without triggering onChanged
 * (e.g. LinkedIn silently extends expiry).
 */
chrome.alarms.create('heartbeat', { periodInMinutes: 30 });

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'heartbeat') return;
  const cookies = await getLinkedInCookies();
  if (!cookies) return;
  await pushCookiesToService(cookies);
});

/**
 * Handle messages from popup (register account, get status).
 */
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'REGISTER_ACCOUNT') {
    handleRegister(message.accountId, message.serviceUrl).then(sendResponse);
    return true; // async response
  }
  if (message.type === 'GET_STATUS') {
    chrome.storage.local.get(['accountId', 'serviceUrl', 'lastRefresh', 'lastStatus'])
      .then(sendResponse);
    return true;
  }
});

async function handleRegister(accountId, serviceUrl) {
  await chrome.storage.local.set({ accountId, serviceUrl });
  // Immediately push current cookies after registration
  const cookies = await getLinkedInCookies();
  if (cookies) {
    await pushCookiesToService(cookies);
    return { success: true };
  }
  return { success: false, error: 'LinkedIn cookies not found - are you logged in?' };
}
