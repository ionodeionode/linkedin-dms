document.addEventListener('DOMContentLoaded', async () => {
  const stored = await chrome.storage.local.get(['accountId', 'serviceUrl', 'lastRefresh', 'lastStatus']);
  if (stored.accountId) document.getElementById('accountId').value = stored.accountId;
  if (stored.serviceUrl) document.getElementById('serviceUrl').value = stored.serviceUrl;

  if (stored.lastStatus) {
    const statusEl = document.getElementById('status');
    statusEl.style.display = 'block';
    statusEl.className = 'status ' + (stored.lastStatus === 'ok' ? 'ok' : 'error');
    statusEl.textContent = stored.lastStatus === 'ok'
      ? '✓ Connected - last sync: ' + (stored.lastRefresh ? new Date(stored.lastRefresh).toLocaleTimeString() : 'never')
      : '✗ ' + stored.lastStatus;
  }
});

document.getElementById('register').addEventListener('click', async () => {
  const accountId = document.getElementById('accountId').value.trim();
  const serviceUrl = document.getElementById('serviceUrl').value.trim() || 'http://localhost:8899';

  if (!accountId) { alert('Account ID required'); return; }

  const result = await chrome.runtime.sendMessage({ type: 'REGISTER_ACCOUNT', accountId, serviceUrl });
  const statusEl = document.getElementById('status');
  statusEl.style.display = 'block';
  if (result.success) {
    statusEl.className = 'status ok';
    statusEl.textContent = '✓ Connected successfully';
  } else {
    statusEl.className = 'status error';
    statusEl.textContent = '✗ ' + (result.error || 'Failed');
  }
});
