// Compila o Fluxo para a pasta fluxo/ do site.
// Uso: cd tools/fluxo && npm ci && npm run build
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, 'dist');
const SAIDA = path.join(__dirname, '..', '..', 'fluxo');

fs.rmSync(DIST, { recursive: true, force: true });
execFileSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', 'dist'], { cwd: __dirname, stdio: 'inherit' });

const listar = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listar(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const arquivos = listar(DIST);
const js = arquivos.filter((a) => a.endsWith('.js'));
const fontes = arquivos.filter((a) => a.endsWith('.ttf'));
if (js.length !== 1) throw new Error('Esperava um único .js na compilação, vieram ' + js.length);

// O GitHub Pages ignora pastas que começam com _ (como _expo) e o site fica numa subpasta:
// tudo vai para a raiz de fluxo/ com endereço relativo.
fs.rmSync(SAIDA, { recursive: true, force: true });
fs.mkdirSync(SAIDA, { recursive: true });
let codigo = fs.readFileSync(js[0], 'utf8');
fontes.forEach((f) => {
  const url = '/' + path.relative(DIST, f).split(path.sep).join('/');
  if (!codigo.includes(url)) throw new Error('Fonte não referenciada: ' + url);
  codigo = codigo.split(url).join('./' + path.basename(f));
  fs.copyFileSync(f, path.join(SAIDA, path.basename(f)));
});
if (/["']\/assets\//.test(codigo)) throw new Error('Sobrou um endereço absoluto na compilação.');
const nome = path.basename(js[0]).replace(/^(index|AppEntry)-/, 'fluxo-');
fs.writeFileSync(path.join(SAIDA, nome), codigo);
const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8')
  .replace(/src="[^"]*\.js"/, `src="./${nome}"`)
  .replace(/<link rel="icon"[^>]*>/, '');
fs.writeFileSync(path.join(SAIDA, 'index.html'), html);
console.log('Pronto:', fs.readdirSync(SAIDA).join(', '));
