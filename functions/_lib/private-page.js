// Password-protected pages whose content never enters this public repository (owner, 15 Dec 2026: /uk/demo/).
// The page HTML and the SHA-256 of its password live in D1 `private_pages` (schema.sql), written by
// `node scripts/private-page.mjs put <path> <html file>` from a git-ignored file in private/.
// GET without a valid cookie shows a password form; POST checks the password and sets an HttpOnly cookie for this path only.
// The cookie is an HMAC of the password hash, so changing the password signs everybody out.
// Responses are never cached, never indexed and never framed.

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
const same = (a, b) => {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
};

// the theme boot script is identical to the static pages (its hash is the one allowed there)
const THEME_BOOT = "<script>try{var t=localStorage.getItem('mk-theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t);}catch(e){}</script>";
const CSP = "default-src 'self'; script-src 'self' 'sha256-I1TFRq9V9Q/EIr6+hOwR5XO8FC6u1BU7juT1LgDNBjw=' 'sha256-I2MI2mbDq8KTGd1uPeMv7u1ge5G3IoZ9MpCOW61mPnU=' 'sha256-MOIp5A63LZNU5XjZKuPfGgnU5/ka+/JHmS3QWpXsJEs=' 'sha256-XXSk40r3KpeknACHxtDqdGsYS7sUNYBxt1FXWqMbu2w=' 'sha256-kQy3eOLVl6QcSs0cQJM5u4io2LHsSHA1SzH7r6X7a9Q=' 'sha256-o/EtPt28fX1YBc3RTKplBWi9GtnEAu29AR2EOFjCkeE=' 'sha256-yTCJi7byhxG4rjUFAEccmRHoTch4jxuepy2uZNcXQc8='; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'";

function respond(body, status = 200, extra = {}) {
  return new Response(body, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'private, no-store',
      'x-robots-tag': 'noindex, nofollow, noarchive',
      'x-frame-options': 'DENY',
      'referrer-policy': 'same-origin',
      'content-security-policy': CSP,
      ...extra,
    },
  });
}

function loginPage(path, wrong) {
  return `<!doctype html>
<html lang="uk">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark light">
  <meta name="robots" content="noindex, nofollow">
  ${THEME_BOOT}
  <title>Закрита сторінка</title>
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/style.css">
  <style>
    .pp-box{max-width:380px;margin:12vh auto 0;padding:2rem;border:1px solid var(--border-hairline,#2a3142);border-radius:16px}
    .pp-box h1{font-size:1.4rem;margin:0 0 .5rem}
    .pp-box input{width:100%;box-sizing:border-box;padding:.7rem .8rem;border-radius:10px;border:1px solid var(--border-hairline,#2a3142);background:transparent;color:inherit;font:inherit;margin:.8rem 0}
    .pp-box button{width:100%;padding:.7rem;border:0;border-radius:10px;font:inherit;font-weight:600;cursor:pointer;background:var(--accent-primary,#7aa2ff);color:#05080F}
    .pp-err{color:#ff7a7a;margin:.2rem 0 0}
  </style>
</head>
<body>
  <main class="wrap">
    <form class="pp-box" method="post" action="${path}">
      <h1>Закрита сторінка</h1>
      <p>Введіть пароль, який ви отримали від Миколи.</p>
      <label for="pp-pass" class="sr-only">Пароль</label>
      <input id="pp-pass" name="password" type="password" autocomplete="current-password" required autofocus placeholder="Пароль">
      ${wrong ? '<p class="pp-err" role="alert">Пароль не підходить. Спробуйте ще раз.</p>' : ''}
      <button type="submit">Відкрити</button>
    </form>
  </main>
</body>
</html>`;
}

export async function servePrivate(context, path) {
  const { request, env } = context;
  const row = await env.DB.prepare('SELECT html, pass_hash FROM private_pages WHERE path = ?').bind(path).first();
  if (!row) return respond('<!doctype html><title>404</title><p>Not found</p>', 404);
  const cookieName = 'mk_pp';
  const token = await hmac(row.pass_hash + (env.DAILY_SALT || ''), 'private-page:' + path);
  const cookies = Object.fromEntries((request.headers.get('cookie') || '').split(/;\s*/).filter(Boolean).map((c) => {
    const i = c.indexOf('=');
    return [c.slice(0, i), c.slice(i + 1)];
  }));

  if (request.method === 'POST') {
    let pass = '';
    try { pass = String((await request.formData()).get('password') || ''); } catch (e) { /* empty form */ }
    if (pass && same(await sha256(pass), row.pass_hash)) {
      return new Response(null, {
        status: 303,
        headers: {
          location: path,
          'cache-control': 'no-store',
          'set-cookie': `${cookieName}=${token}; Path=${path}; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`,
        },
      });
    }
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return respond(loginPage(path, true), 401);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return respond('', 405, { allow: 'GET, HEAD, POST' });
  if (!cookies[cookieName] || !same(cookies[cookieName], token)) return respond(loginPage(path, false), 401);
  return respond(request.method === 'HEAD' ? null : row.html);
}
