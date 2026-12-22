import {cp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {optimize} from 'svgo';

await rm('dist', {recursive:true, force:true});
await mkdir('dist');
for (const path of ['assets','css','data','js','style.css','sw.js']) await cp(path, `dist/${path}`, {recursive:true});
const source = await readFile('index.html', 'utf8');
const html = source.replace(/<svg\b[\s\S]*?<\/svg>/g, svg => svg.includes(' hidden') ? svg : optimize(svg, {
  // Keep SVG roles, titles, class hooks, and viewBox intact.
  multipass:true,
  plugins:['removeComments','cleanupNumericValues','convertColors','convertPathData']
}).data);
await writeFile('dist/index.html', html);
