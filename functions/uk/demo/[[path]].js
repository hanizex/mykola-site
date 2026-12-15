// /uk/demo/: presentation of the owner's tools, Ukrainian only, password-protected (owner, 15 Dec 2026).
// Content lives in D1 (see functions/_lib/private-page.js), not in this public repository.
import { servePrivate } from '../../_lib/private-page.js';

export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.pathname !== '/uk/demo/') return Response.redirect(`${url.origin}/uk/demo/`, 301);
  return servePrivate(context, '/uk/demo/');
}
