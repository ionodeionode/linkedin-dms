# LinkedIn DMS Chrome Extension

Chrome Extension MV3 that automatically syncs LinkedIn session cookies to the linkedin-dms service.

## How it works

1. Listens for `li_at` and `JSESSIONID` cookie changes on `linkedin.com`
2. On change, fetches both cookies together and pushes to `POST /accounts/refresh`
3. Runs a 30-minute heartbeat alarm as fallback
4. Stores `account_id` locally to avoid duplicate registrations

## Installation

1. Open Chrome → `chrome://extensions`
2. Enable "Developer mode"
3. Click "Load unpacked" → select this directory

## Setup

1. Click the extension icon
2. Enter your Service URL (default: `http://localhost:8899`)
3. Enter your Account ID (the account registered in the service)
4. Click "Connect"

## Important notes

- You must be logged into LinkedIn in the same Chrome profile
- JSESSIONID is required alongside li_at for GraphQL/Voyager API (CSRF token)
- The extension strips surrounding quotes from JSESSIONID automatically
