// Sign-in providers (src/providers.mjs): return paths, Google id_token claims, Telegram's signature, PKCE.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import * as A from '../src/providers.mjs';

test('return paths: any page of this site with its query and hash; never another site or the API', () => {
  for (const ok of ['/', '/uk/challenge/express/#a=' + 'a'.repeat(32), '/blog/some-post/', '/account/?x=1', '/challenge/express/#signin=ok'])
    assert.equal(A.safeReturn(ok), ok, ok);
  for (const bad of ['https://evil.example/', '//evil.example/', '/\\evil.example', '/blog/../api/auth/logout', '/api/auth/me', '/api', '/x/#"><script>', 'javascript:alert(1)', '', null, '/' + 'a'.repeat(400)])
    assert.equal(A.safeReturn(bad), '/', String(bad));
});

test('Google: the id_token must come from Google, for this client, unexpired; only the subject is used', () => {
  const tok = (c) => 'h.' + Buffer.from(JSON.stringify(c)).toString('base64url') + '.s';
  const now = 1_800_000_000;
  assert.equal(A.googleSubject(tok({ iss: 'https://accounts.google.com', aud: 'cid', exp: now + 60, sub: '123' }), 'cid', now), '123');
  assert.equal(A.googleSubject(tok({ iss: 'https://evil.example', aud: 'cid', exp: now + 60, sub: '123' }), 'cid', now), null);
  assert.equal(A.googleSubject(tok({ iss: 'accounts.google.com', aud: 'other', exp: now + 60, sub: '123' }), 'cid', now), null);
  assert.equal(A.googleSubject(tok({ iss: 'accounts.google.com', aud: 'cid', exp: now - 1, sub: '123' }), 'cid', now), null);
  assert.equal(A.googleSubject('garbage', 'cid', now), null);
  const u = new URL(A.googleAuthUrl({ GOOGLE_CLIENT_ID: 'cid' }, { redirectUri: 'https://x/cb', state: 's', challenge: 'c' }));
  assert.equal(u.searchParams.get('scope'), 'openid profile email', 'email for the account page only (owner, 9 Dec 2026)');
  // the email is kept only when Google says it is verified
  const claims = { iss: 'https://accounts.google.com', aud: 'cid', exp: now + 60, sub: '123' };
  assert.equal(A.googleProfile(tok({ ...claims, email: 'Olena@Example.com', email_verified: true }), 'cid', now).email, 'olena@example.com');
  assert.equal(A.googleProfile(tok({ ...claims, email: 'olena@example.com', email_verified: false }), 'cid', now).email, null);
  assert.equal(A.googleProfile(tok({ ...claims, email: 'not an email', email_verified: true }), 'cid', now).email, null);
  // Cyrillic names (UTF-8 in the token) arrive intact, not as 'Ð¥Ð°Ð½...' (owner's phone, 13 Dec 2026)
  assert.equal(A.googleProfile(tok({ ...claims, name: 'Ханна Щасливий' }), 'cid', now).name, 'Ханна Щасливий');
  assert.equal(A.googleProfile(tok(claims), 'cid', now).email, null);
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
});

test('Google: token exchange sends the PKCE verifier and reads the subject', async () => {
  let sent = null;
  const now = Math.floor(Date.now() / 1000);
  const idt = 'h.' + Buffer.from(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'cid', exp: now + 60, sub: 'abc' })).toString('base64url') + '.s';
  const sub = await A.googleExchange({ GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'sec' }, { code: 'k', verifier: 'v', redirectUri: 'https://x/cb' },
    async (url, init) => { sent = init.body.toString(); return new Response(JSON.stringify({ id_token: idt }), { status: 200 }); });
  assert.equal(sub, 'abc');
  assert.match(sent, /code_verifier=v/);
});

test('Telegram: a valid signature and a fresh date; a changed field or an old date fails', async () => {
  const token = '123:ABC', now = 1_800_000_000;
  const data = { id: '42', first_name: 'Olena', username: 'olena', auth_date: String(now - 30) };
  const check = Object.keys(data).sort().map((k) => `${k}=${data[k]}`).join('\n');
  const hash = createHmac('sha256', createHash('sha256').update(token).digest()).update(check).digest('hex');
  const p = (o) => new URLSearchParams({ ...o, hash });
  assert.equal(await A.telegramSubject(p(data), token, now), '42');
  assert.equal(await A.telegramSubject(p({ ...data, id: '43' }), token, now), null, 'changed id');
  assert.equal(await A.telegramSubject(p(data), '999:OTHER', now), null, 'another bot');
  assert.equal(await A.telegramSubject(p(data), token, now + 2 * 86400), null, 'too old');
  assert.equal(await A.telegramSubject(new URLSearchParams({ ...data, hash: 'x' }), token, now), null);
});

test('PKCE pair: S256 challenge of the verifier', async () => {
  const { verifier, challenge } = await A.pkcePair();
  assert.equal(challenge, createHash('sha256').update(verifier).digest('base64url'));
  assert.ok(verifier.length >= 43);
});

test('providers appear only with both their settings', () => {
  assert.deepEqual(A.providersOn({}), { google: false, telegram: false });
  assert.deepEqual(A.providersOn({ GOOGLE_CLIENT_ID: 'x', GOOGLE_CLIENT_SECRET: 'y', TELEGRAM_BOT_USERNAME: 'b' }), { google: true, telegram: false });
});
