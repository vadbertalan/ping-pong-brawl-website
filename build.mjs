// Builds the website into dist/.
//   node build.mjs            preview: blanks in the legal texts are highlighted
//   node build.mjs --strict   for publishing: fails while they still have [BLANKS]
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, 'src');
const dist = join(here, 'dist');
const strict = process.argv.includes('--strict');
const site = JSON.parse(readFileSync(join(here, 'site.json'), 'utf8'));
const base = site.url.replace(/\/?$/, '/');

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const slug = (s) => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/^\d+\.\s*/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ---- legal pages: content/<file>.md becomes /<path>/ ----
const LEGAL = [
  { file: 'privacy-policy.md', path: 'privacy', title: 'Privacy policy', about: 'What information the mobile game Ping Pong Brawl collects, why, and what choices you have.' },
  { file: 'terms.md', path: 'terms', title: 'Game terms', about: 'The rules for playing the mobile game Ping Pong Brawl and buying things in it.' },
];
// [CAPITALS] that are not the text of a link are blanks somebody still has to fill in
const BLANK = /\[([A-Z][A-Z0-9 ,/&'’–-]+)\](?!\()/g;
let blanksLeft = false;

function legal({ file, path, title, about }) {
  const text = readFileSync(join(here, 'content', file), 'utf8').replace(/\r\n/g, '\n');
  const blanks = [...new Set([...text.matchAll(BLANK)].map((m) => m[0]))];
  if (blanks.length) {
    blanksLeft = true;
    console.warn(`content/${file} still has blanks: ${blanks.join(', ')}`);
  }
  const toc = [];
  const marked = new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        if (depth === 1) return ''; // the page template has its own title
        const id = slug(html);
        if (depth === 2) toc.push(`<li><a href="#${id}">${html.replace(/^\d+\.\s*/, '')}</a></li>`);
        return `<h${depth} id="${id}">${html}</h${depth}>\n`;
      },
      table(token) {
        const labels = token.header.map((c) => this.parser.parseInline(c.tokens));
        const rows = token.rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${esc(labels[i].replace(/<[^>]+>/g, ''))}">${this.parser.parseInline(c.tokens)}</td>`).join('')}</tr>`);
        return `<table><thead><tr>${labels.map((l) => `<th>${l}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>\n`;
      },
    },
  });
  const body = marked.parse(text).replace(BLANK, '<mark>[$1]</mark>');
  return {
    title, about, body,
    toc: toc.join('\n'),
    canonical: site.url ? `<link rel="canonical" href="${esc(base)}${path}/">` : '',
    others: LEGAL.filter((l) => l.path !== path).map((l) => `<a href="../${l.path}/">${l.title}</a>`).join(' '),
  };
}

// ---- values used in the pages as {{name}} ----
const store = [
  site.appStoreUrl && `<a class="btn gold" href="${esc(site.appStoreUrl)}">Get it on the App Store</a>`,
  site.googlePlayUrl && `<a class="btn gold" href="${esc(site.googlePlayUrl)}">Get it on Android</a>`,
  !site.googlePlayUrl && `<p class="soon">${site.appStoreUrl ? 'Android soon' : 'Coming soon to iPhone and Android'}</p>`,
].filter(Boolean).join('\n');
const values = {
  store,
  year: new Date().getUTCFullYear(),
  contact: site.supportEmail ? `<a href="mailto:${esc(site.supportEmail)}">Contact</a>` : '',
  canonical: site.url ? `<link rel="canonical" href="${esc(base)}">` : '',
  // link previews need full addresses, so they are left out until site.json has the url
  social: site.url
    ? `<meta property="og:url" content="${esc(base)}">\n<meta property="og:image" content="${esc(base)}img/share.jpg">\n<meta name="twitter:card" content="summary_large_image">`
    : '',
};
const page = (from, to, own = {}) => {
  const all = { ...values, ...own };
  const html = readFileSync(join(src, from), 'utf8').replace(/\{\{(\w+)\}\}/g, (tag, k) => {
    if (!(k in all)) throw new Error(`${from}: unknown value ${tag}`);
    return all[k];
  }).replace(/<a (?=[^>]*href="https?:)(?![^>]*target=)/g, '<a target="_blank" rel="noopener" '); // other sites open in a new tab
  mkdirSync(dirname(join(dist, to)), { recursive: true });
  writeFileSync(join(dist, to), html);
};

const legalPages = LEGAL.map((l) => [l.path, legal(l)]);
if (blanksLeft && strict) {
  console.error('Fill in the blanks before publishing.');
  process.exit(1);
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
for (const d of ['img', 'fonts', 'sound', 'site.css', 'game.js', 'scroll.js', 'app-ads.txt']) cpSync(join(src, d), join(dist, d), { recursive: true });
page('index.html', 'index.html');
for (const [path, own] of legalPages) page('legal.html', `${path}/index.html`, own);
page('404.html', '404.html');
writeFileSync(join(dist, '.nojekyll'), '');
console.log(`Built ${dist}`);
