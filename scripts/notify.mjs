#!/usr/bin/env node
// Tells phones that a new manifest is out: one FCM message to the topic new_book. No device tokens.
// Needs the Firebase service-account JSON in FCM_SERVICE_ACCOUNT. Without it, it says so and stops.
// Usage: node scripts/notify.mjs [--previous <manifest.json the phones had>]
import { createSign } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const at = args.indexOf('--previous');
const previousFile = at >= 0 ? args[at + 1] : null;
const now = JSON.parse(readFileSync('manifest.json', 'utf8'));
const before = previousFile && existsSync(previousFile) ? JSON.parse(readFileSync(previousFile, 'utf8') || 'null') : null;

if (before && before.version >= now.version) {
  console.log(`Manifest version ${now.version} is not new: no push.`);
  process.exit(0);
}
if (!process.env.FCM_SERVICE_ACCOUNT) {
  console.log('FCM_SERVICE_ACCOUNT is not set: no push. Phones still find the book when the app opens.');
  process.exit(0);
}

const account = JSON.parse(process.env.FCM_SERVICE_ACCOUNT);
const b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const iat = Math.floor(Date.now() / 1000);
const tokenUri = account.token_uri || 'https://oauth2.googleapis.com/token';
const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
  iss: account.client_email,
  scope: 'https://www.googleapis.com/auth/firebase.messaging',
  aud: tokenUri,
  iat,
  exp: iat + 3600,
})}`;
const jwt = `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(account.private_key, 'base64url')}`;

const auth = await fetch(tokenUri, {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
});
if (!auth.ok) throw new Error(`Google sign-in failed: ${auth.status} ${await auth.text()}`);
const { access_token } = await auth.json();

// Data only: the app downloads the book, re-checks the receipts, and writes its own notification
// with the amount found ("$12.40 is waiting for you"), in the user's language.
const send = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
  method: 'POST',
  headers: { authorization: `Bearer ${access_token}`, 'content-type': 'application/json' },
  body: JSON.stringify({
    message: {
      topic: 'new_book',
      data: { type: 'new_book', version: String(now.version) },
      android: { priority: 'HIGH' },
      apns: { headers: { 'apns-priority': '5', 'apns-push-type': 'background' }, payload: { aps: { 'content-available': 1 } } },
    },
  }),
});
if (!send.ok) throw new Error(`FCM refused the message: ${send.status} ${await send.text()}`);
console.log(`Pushed new_book for manifest version ${now.version}.`);
