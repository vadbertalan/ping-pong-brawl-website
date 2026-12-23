// Builds the website into dist/.
//   node build.mjs            preview: blanks in the privacy policy are highlighted
//   node build.mjs --strict   for publishing: fails while the policy still has [BLANKS]
//   POLICY=path/to/policy.md  use another policy file
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Marked } from 'marked';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, 'src');
const dist = join(here, 'dist');
const strict = process.argv.includes('--strict');
const site = JSON.parse(readFileSync(join(here, 'site.json'), 'utf8'));
const policyFile = resolve(process.env.POLICY || join(here, 'content', 'privacy-policy.md'));

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const slug = (s) => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/^\d+\.\s*/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ---- privacy policy ----
const policy = readFileSync(policyFile, 'utf8').replace(/\r\n/g, '\n');
// [CAPITALS] that are not the text of a link are blanks somebody still has to fill in
const BLANK = /\[([A-Z][A-Z0-9 ,/&'’–-]+)\](?!\()/g;
const blanks = [...new Set([...policy.matchAll(BLANK)].map((m) => m[0]))];
if (blanks.length) {
  const msg = `The privacy policy still has blanks: ${blanks.join(', ')} (${policyFile})`;
  if (strict) {
    console.error(`${msg}\nFill them in before publishing.`);
    process.exit(1);
  }
  console.warn(msg);
}
const toc = [];
const marked = new Marked({
  renderer: {
    heading({ tokens, depth }) {
      const text = this.parser.parseInline(tokens);
      if (depth === 1) return ''; // the page template has its own title
      const id = slug(text);
      if (depth === 2) toc.push(`<li><a href="#${id}">${text.replace(/^\d+\.\s*/, '')}</a></li>`);
      return `<h${depth} id="${id}">${text}</h${depth}>\n`;
    },
    table(token) {
      const labels = token.header.map((c) => this.parser.parseInline(c.tokens));
      const rows = token.rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${esc(labels[i].replace(/<[^>]+>/g, ''))}">${this.parser.parseInline(c.tokens)}</td>`).join('')}</tr>`);
      return `<table><thead><tr>${labels.map((l) => `<th>${l}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>\n`;
    },
  },
});
const policyHtml = marked.parse(policy).replace(BLANK, '<mark>[$1]</mark>');

// ---- values used in the pages as {{name}} ----
const store = [
  site.appStoreUrl && `<a class="btn gold" href="${esc(site.appStoreUrl)}">Get it on iPhone</a>`,
  site.googlePlayUrl && `<a class="btn gold" href="${esc(site.googlePlayUrl)}">Get it on Android</a>`,
].filter(Boolean).join('\n') || '<p class="soon">Coming soon to iPhone and Android</p>';
const base = site.url.replace(/\/?$/, '/');
const values = {
  store,
  policy: policyHtml,
  toc: toc.join('\n'),
  year: new Date().getUTCFullYear(),
  contact: site.supportEmail ? `<a href="mailto:${esc(site.supportEmail)}">Contact</a>` : '',
  canonical: site.url ? `<link rel="canonical" href="${esc(base)}">` : '',
  canonicalPrivacy: site.url ? `<link rel="canonical" href="${esc(base)}privacy/">` : '',
  // link previews need full addresses, so they are left out until site.json has the url
  social: site.url
    ? `<meta property="og:url" content="${esc(base)}">\n<meta property="og:image" content="${esc(base)}img/share.jpg">\n<meta name="twitter:card" content="summary_large_image">`
    : '',
};
const page = (from, to) => {
  const html = readFileSync(join(src, from), 'utf8').replace(/\{\{(\w+)\}\}/g, (all, k) => {
    if (!(k in values)) throw new Error(`${from}: unknown value ${all}`);
    return values[k];
  });
  mkdirSync(dirname(join(dist, to)), { recursive: true });
  writeFileSync(join(dist, to), html);
};

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
for (const d of ['img', 'fonts', 'sound', 'site.css', 'game.js', 'app-ads.txt']) cpSync(join(src, d), join(dist, d), { recursive: true });
page('index.html', 'index.html');
page('privacy.html', 'privacy/index.html');
page('404.html', '404.html');
writeFileSync(join(dist, '.nojekyll'), '');
console.log(`Built ${dist}`);
