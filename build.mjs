// src/main.js 를 묶는다. 결과는 두 가지다
//  web/            index.html + game.js + assets/*.glb, sound.bin : 웹 서버에 올리는 배포본(에셋 분리, 캐시됨)
//  네온하르트시티.html  더블클릭으로 열리는 파일 하나(에셋 내장). file:// 에서는 브라우저가 외부 GLB 읽기를 막기 때문
import { build } from 'esbuild';
import fs from 'fs';
const O = process.env.OUT, // OUT=이름: 배포 파일을 건드리지 않고 test/out/이름 에 만든다
  dir = O ? `test/out/${O}` : 'web',
  one = O ? `${dir}/index.html` : '네온하르트시티.html',
  size = (f) => (fs.statSync(f).size / 1048576).toFixed(2) + 'MB';
fs.mkdirSync(dir + '/assets', { recursive: true });
const ver = JSON.parse(fs.readFileSync('package.json', 'utf8')).version, // 버전은 package.json 하나만 고치면 된다. 모델과 그림 주소에도 붙어 새 버전에서 옛 파일이 남지 않는다
  define = { __VER: JSON.stringify(ver) };
const r = await build({ entryPoints: ['src/main.js'], bundle: true, define, minify: true, format: 'iife', target: 'es2022', write: false, charset: 'utf8', legalComments: 'none' });
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script'),
  ui = fs.existsSync('assets/ui') ? fs.readdirSync('assets/ui').filter((f) => f.endsWith('.webp')) : [],
  css = fs.readFileSync('src/ui.css', 'utf8') + `:root{${ui.filter((f) => /^[pb]\d/.test(f)).map((f) => `--${f.slice(0, 2)}:url(assets/ui/${f})`).join(';')}}`, // 영웅 초상 --p0~4, 빌런 초상 --b0~9
  page = fs.readFileSync('index.template.html', 'utf8').replace('/*CSS*/', () => css).replace('/*VERSION*/', ver),
  fx = fs.existsSync('assets/fx') ? fs.readdirSync('assets/fx').filter((f) => f.endsWith('.webp')) : [], // 효과 플립북. src/fx.js 가 이름으로 읽는다
  mat = fs.existsSync('assets/mat') ? fs.readdirSync('assets/mat').filter((f) => f.endsWith('.webp')) : [], // 벽과 길의 구운 재질. src/textures.js 가 이름으로 읽는다
  cast = fs.existsSync('assets/cast') ? fs.readdirSync('assets/cast').filter((f) => f.endsWith('.glb')) : [], // 이야기 배우의 머리. src/castHead.js 가 장면마다 나오는 사람 것만 읽는다
  glb = fs.existsSync('assets') ? fs.readdirSync('assets').filter((f) => /\.(glb|bin)$/.test(f)) : [];
const inline = `globalThis.__ASSETS={${glb.map((f) => `${JSON.stringify(f.slice(0, -4))}:"${fs.readFileSync('assets/' + f).toString('base64')}"`).concat(cast.map((f) => `"cast/${f.slice(0, -4)}":"${fs.readFileSync('assets/cast/' + f).toString('base64')}"`), fx.map((f) => `"fx/${f.slice(0, -5)}":"${fs.readFileSync('assets/fx/' + f).toString('base64')}"`), mat.map((f) => `"mat/${f.slice(0, -5)}":"${fs.readFileSync('assets/mat/' + f).toString('base64')}"`)).join()}};`;
fs.writeFileSync(one, page.replace(/assets\/ui\/([\w-]+\.webp)/g, (_, f) => 'data:image/webp;base64,' + fs.readFileSync('assets/ui/' + f).toString('base64')).replace('/*BUNDLE*/', () => inline + js));
if (!O) {
  fs.writeFileSync(dir + '/game.js', js);
  fs.writeFileSync(dir + '/index.html', page.replace(/<script>\s*\/\*BUNDLE\*\/\s*<\/script>/, '<script src="game.js"></script>').replace(/assets\/ui\/[\w-]+\.webp/g, `$&?v=${ver}`));
  fs.mkdirSync(dir + '/assets/ui', { recursive: true });
  for (const f of ui) fs.copyFileSync('assets/ui/' + f, `${dir}/assets/ui/${f}`);
  fs.mkdirSync(dir + '/assets/fx', { recursive: true });
  for (const f of fx) fs.copyFileSync('assets/fx/' + f, `${dir}/assets/fx/${f}`);
  fs.mkdirSync(dir + '/assets/mat', { recursive: true });
  for (const f of mat) fs.copyFileSync('assets/mat/' + f, `${dir}/assets/mat/${f}`);
  fs.mkdirSync(dir + '/assets/cast', { recursive: true });
  for (const f of cast) fs.copyFileSync('assets/cast/' + f, `${dir}/assets/cast/${f}`);
  for (const f of glb) fs.copyFileSync('assets/' + f, `${dir}/assets/${f}`);
}
await build({ entryPoints: ['src/main.js'], bundle: true, define, format: 'esm', target: 'es2022', external: ['three', 'three/*'], outfile: O ? `${dir}/game.mjs` : 'test/game.mjs', charset: 'utf8' });
console.log(one, size(one), O ? '' : `/ web: game.js ${size(dir + '/game.js')} + 에셋 ${glb.map((f) => f + ' ' + size('assets/' + f)).join(', ')}`);
