import {access, readFile, writeFile} from 'node:fs/promises';
import htmlhint from 'htmlhint';
const {HTMLHint} = htmlhint;

const html = await readFile('index.html','utf8');
const rules = JSON.parse(await readFile('.htmlhintrc','utf8'));
const errors = HTMLHint.verify(html, rules);
if (errors.length) throw new Error(errors.map(result => `${result.line}:${result.col} ${result.message}`).join('\n'));

const base = new URL('https://nitzanim-learning.github.io/nitzanim-race-05-social-circle/');
const external = [];
for (const [,value] of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
  const url = new URL(value, base);
  if (!/^https?:$/.test(url.protocol)) continue;
  if (url.href.startsWith(base.href)) await access(url.pathname.slice(base.pathname.length) || 'index.html');
  else external.push(url.href);
}
if (process.argv[2]) await writeFile(process.argv[2], `${external.join('\n')}\n`);
