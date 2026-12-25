// After a deploy: does the site serve the released file at every versioned address (/assets/site.js?v=...)?
// 25 Dec 2026: a request in the first seconds after a deploy made Cloudflare keep the OLD site.js under the NEW address, and
// such addresses are cached for a year. release.mjs calls this and fails when a file differs. By hand, for example after a purge:
//   node scripts/check-assets.mjs https://mykola.pp.ua https://<deployment>.mykola-5ut.pages.dev
// It sees the Cloudflare location nearest to this computer; a purge clears all of them.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const refsOf = (html) => [...new Set(html.match(/\/assets\/[\w./-]+\?v=[0-9a-f]+/g) || [])];
export const refsIn = (dir) => [...new Set(readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.html')).flatMap((f) => refsOf(readFileSync(join(dir, f), 'utf8'))))].sort();

// want(path) gives the released bytes. Returns { stale, late }: stale = wrong file at the versioned address (purge it),
// late = the new file did not arrive at all.
export async function checkAssets({ site, refs, want, get = fetch, tries = 10, wait = 3000 }) {
  const load = async (path) => { try { const r = await get(site + path, { signal: AbortSignal.timeout(20000) }); return r.status === 200 ? Buffer.from(await r.arrayBuffer()) : null; } catch { return null; } };
  const settle = async (path, n, good) => { for (let i = 0; i < n; i++) { if (i) await new Promise((r) => setTimeout(r, wait)); const b = await load(path(i)); if (b && b.equals(good)) return true; } return false; };
  const stale = [], late = [];
  await Promise.all(refs.map(async (ref) => {
    const path = ref.split('?')[0], good = await want(path);
    // first a one-off address, so that this check never puts an old file into the cache itself
    if (!await settle((i) => `${path}?fresh=${Date.now()}${i}`, tries, good)) return late.push(ref);
    if (!await settle(() => ref, 2, good)) stale.push(ref);
  }));
  return { stale: stale.sort(), late: late.sort() };
}
export const advice = (site, { stale, late }) => [
  ...late.map((r) => `# NOT UPDATED: ${site}${r.split('?')[0]} still differs from the release`),
  ...stale.map((r) => `# OLD FILE IN THE CACHE: ${site}${r}`),
  ...(stale.length ? ['# Purge exactly these addresses (Cloudflare: Caching > Configuration > Custom Purge > URL), then run scripts/check-assets.mjs again'] : []),
].join('\n');

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [site, release] = process.argv.slice(2).map((u) => u.replace(/\/$/, ''));
  if (!site || !release) { console.error('usage: node scripts/check-assets.mjs <site url> <deployment url>'); process.exit(2); }
  const bytes = async (u) => { const r = await fetch(u); if (r.status !== 200) throw new Error(`${u} answers ${r.status}`); return Buffer.from(await r.arrayBuffer()); };
  const refs = [...new Set((await Promise.all(['/', '/uk/', '/uk/cv/', '/uk/challenge/', '/uk/challenge/express/', '/uk/account/', '/uk/tools/', '/uk/blog/'].map(async (p) => refsOf(String(await bytes(release + p)))))).flat())];
  const res = await checkAssets({ site, refs, want: (p) => bytes(release + p), tries: 2 });
  const bad = res.stale.length + res.late.length;
  console.log(bad ? advice(site, res) : `# all ${refs.length} versioned files on ${site} are the released ones`);
  process.exit(bad ? 1 : 0);
}
