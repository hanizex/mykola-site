// Managerial DNA wordmarks for partner "Trusted by / Partners" strips (Anty Entry 89, 16 Dec 2026).
//   public/assets/partner/mdna-logo-light-bg.svg  dark ink, deep gold mark: for white or light sections
//   public/assets/partner/mdna-logo-dark-bg.svg   white ink, gold mark: for dark sections
// 400x100, transparent. The Exo 2 Bold font is embedded (the site's own self-hosted file), so the word looks the same on a
// partner site without the font. PNG copies (400x100 and 800x200) are exported from these files in a browser.
// Run by hand when the mark changes: node scripts/make-partner-logos.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'assets', 'partner');
const FONT = readFileSync(join(ROOT, 'public', 'assets', 'fonts', 'exo-2-700-latin.woff2')).toString('base64');

// The helix of the site's DNA mark (account card, result seal): two strands and the base pairs between them.
function helix(cx, cy, h, w, strand, rung) {
  const turns = 1.25, N = 40, xAt = (t, ph) => cx + w * Math.sin(t * 2 * Math.PI * turns + ph), yAt = (t) => cy - h / 2 + t * h;
  let out = '';
  for (let k = 1; k < 9; k++) {
    const t = k / 9; if (Math.abs(Math.sin(t * 2 * Math.PI * turns)) < 0.3) continue;
    out += `<line x1="${xAt(t, 0).toFixed(1)}" y1="${yAt(t).toFixed(1)}" x2="${xAt(t, Math.PI).toFixed(1)}" y2="${yAt(t).toFixed(1)}" stroke="${rung}" stroke-width="${(h * 0.045).toFixed(1)}" stroke-linecap="round"/>`;
  }
  for (const ph of [0, Math.PI]) {
    let d = ''; for (let i = 0; i <= N; i++) { const t = i / N; d += (i ? 'L' : 'M') + xAt(t, ph).toFixed(1) + ' ' + yAt(t).toFixed(1); }
    out += `<path d="${d}" fill="none" stroke="${strand}" stroke-width="${(h * 0.07).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  return out;
}

function logo({ ink, gold, rung, ring }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 100" width="400" height="100" role="img" aria-label="Managerial DNA">
<title>Managerial DNA</title>
<defs><style>@font-face{font-family:'MDNA Exo 2';font-weight:700;src:url(data:font/woff2;base64,${FONT}) format('woff2');}</style></defs>
<circle cx="50" cy="50" r="34" fill="${ring}" stroke="${gold}" stroke-width="3"/>
${helix(50, 50, 46, 10.5, gold, rung)}
<text x="100" y="64" fill="${ink}" font-family="'MDNA Exo 2', 'Exo 2', 'Segoe UI', Arial, sans-serif" font-weight="700" font-size="36" letter-spacing="0.2">Managerial DNA</text>
</svg>
`;
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'mdna-logo-light-bg.svg'), logo({ ink: '#090D16', gold: '#A16207', rung: '#CA8A04', ring: 'none' }));
writeFileSync(join(OUT, 'mdna-logo-dark-bg.svg'), logo({ ink: '#FFFFFF', gold: '#FBBF24', rung: '#FDE68A', ring: 'none' }));
console.log('partner logos: mdna-logo-light-bg.svg, mdna-logo-dark-bg.svg');
