// 선언하지 않은 이름을 쓰는 곳을 찾는다. 실행해 보지 않고 소스만 읽으므로, 점검 환경이 지나가지 않는 길
// (진짜 화면 요소와 진짜 렌더러에서만 도는 줄)에 숨은 빠진 import 도 걸린다. 3.1.1 의 레이드 멈춤이 이런 실수였다
import fs from 'fs';
import { parse } from 'acorn';
// 브라우저에 있는 이름만 안다. Node 에만 있는 것(process, Buffer …)은 브라우저에서 터지므로 빼 둔다
const NODE_ONLY = ['process', 'Buffer', 'global', 'setImmediate', 'clearImmediate'],
  KNOWN = new Set([...Object.getOwnPropertyNames(globalThis).filter((k) => !NODE_ONLY.includes(k)), 'undefined', 'window', 'document', 'self', 'localStorage', 'location', 'innerWidth', 'innerHeight', 'devicePixelRatio', 'requestAnimationFrame', 'addEventListener', 'removeEventListener', 'matchMedia', 'AudioContext', 'Worker', 'createImageBitmap', '__VER']);
const pat = (n, out = []) => {
  // 패턴이 새로 만드는 이름
  if (!n) return out;
  if (n.type === 'Identifier') out.push(n.name);
  else if (n.type === 'ObjectPattern') n.properties.forEach((p) => pat(p.type === 'RestElement' ? p.argument : p.value, out));
  else if (n.type === 'ArrayPattern') n.elements.forEach((e) => pat(e, out));
  else if (n.type === 'AssignmentPattern' || n.type === 'RestElement') pat(n.left || n.argument, out);
  return out;
};
const kids = (n) => Object.entries(n).flatMap(([k, v]) => (k === 'type' || !v || typeof v !== 'object' ? [] : Array.isArray(v) ? v : [v])).filter((v) => v && typeof v.type === 'string');
const isFn = (n) => /^(Function|ArrowFunction)/.test(n.type);
const scope = (up) => ({ names: new Set(), up });
const has = (s, k) => (s ? s.names.has(k) || has(s.up, k) : KNOWN.has(k));
// 블록 첫머리에서 알 수 있는 이름: let, const, class, function, import
const decls = (L, s) => {
  for (let n of L) {
    if (/^Export(Named|Default)Declaration$/.test(n.type)) n = n.declaration || n;
    if (n.type === 'VariableDeclaration') n.declarations.forEach((d) => pat(d.id).forEach((k) => s.names.add(k)));
    else if (/^(Function|Class)Declaration$/.test(n.type) && n.id) s.names.add(n.id.name);
    else if (n.type === 'ImportDeclaration') n.specifiers.forEach((q) => s.names.add(q.local.name));
  }
};
// 함수 어디서 선언하든 함수 전체에서 보이는 var
const vars = (n, s) => kids(n).forEach((c) => !isFn(c) && (c.type === 'VariableDeclaration' && c.kind === 'var' && c.declarations.forEach((d) => pat(d.id).forEach((k) => s.names.add(k))), vars(c, s)));
let bad = [], file = '', src = '';
const line = (n) => src.slice(0, n.start).split('\n').length;
// 패턴 안에서는 새 이름 말고 기본값과 계산된 키만 읽는다
const inPat = (p, s) => {
  if (!p || p.type === 'Identifier') return;
  if (p.type === 'ObjectPattern') p.properties.forEach((q) => (q.type === 'RestElement' ? inPat(q.argument, s) : (q.computed && walk(q.key, s), inPat(q.value, s))));
  else if (p.type === 'ArrayPattern') p.elements.forEach((e) => inPat(e, s));
  else if (p.type === 'AssignmentPattern') (inPat(p.left, s), walk(p.right, s));
  else if (p.type === 'RestElement') inPat(p.argument, s);
  else walk(p, s);
};
const block = (L, s) => (decls(L, s), L.forEach((n) => walk(n, s)));
function walk(n, s) {
  if (!n) return;
  switch (n.type) {
    case 'Identifier':
      return void (has(s, n.name) || bad.push(`${file}:${line(n)} ${n.name}`));
    case 'MemberExpression':
      return walk(n.object, s), n.computed && walk(n.property, s);
    case 'Property':
    case 'PropertyDefinition':
    case 'MethodDefinition':
      return n.computed && walk(n.key, s), walk(n.value, s);
    case 'UnaryExpression':
      return n.operator === 'typeof' && n.argument.type === 'Identifier' ? undefined : walk(n.argument, s); // typeof 는 없는 이름에도 던지지 않는다
    case 'LabeledStatement':
      return walk(n.body, s);
    case 'BreakStatement':
    case 'ContinueStatement':
    case 'MetaProperty':
    case 'ImportDeclaration':
    case 'ExportAllDeclaration':
      return;
    case 'ExportNamedDeclaration':
      return n.declaration ? walk(n.declaration, s) : n.source || n.specifiers.forEach((q) => walk(q.local, s));
    case 'VariableDeclaration':
      return n.declarations.forEach((d) => (inPat(d.id, s), walk(d.init, s)));
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression': {
      const f = scope(s);
      if (n.type !== 'ArrowFunctionExpression') f.names.add('arguments');
      if (n.type === 'FunctionExpression' && n.id) f.names.add(n.id.name);
      n.params.forEach((p) => pat(p).forEach((k) => f.names.add(k)));
      vars(n.body, f);
      n.params.forEach((p) => inPat(p, f));
      return n.body.type === 'BlockStatement' ? block(n.body.body, f) : walk(n.body, f);
    }
    case 'ClassDeclaration':
    case 'ClassExpression': {
      const c = scope(s);
      if (n.id) c.names.add(n.id.name);
      return walk(n.superClass, c), n.body.body.forEach((m) => walk(m, c));
    }
    case 'BlockStatement':
    case 'StaticBlock':
      return block(n.body, scope(s));
    case 'SwitchStatement': {
      const c = scope(s);
      walk(n.discriminant, s);
      decls(n.cases.flatMap((q) => q.consequent), c);
      return n.cases.forEach((q) => (walk(q.test, c), q.consequent.forEach((x) => walk(x, c))));
    }
    case 'CatchClause': {
      const c = scope(s);
      pat(n.param).forEach((k) => c.names.add(k));
      return inPat(n.param, c), block(n.body.body, c);
    }
    case 'ForStatement':
    case 'ForInStatement':
    case 'ForOfStatement': {
      const c = scope(s),
        d = n.init || n.left;
      if (d?.type === 'VariableDeclaration') d.declarations.forEach((q) => pat(q.id).forEach((k) => c.names.add(k)));
      return kids(n).forEach((x) => walk(x, c));
    }
    default:
      kids(n).forEach((x) => walk(x, s));
  }
}
export function check(text, name = '') {
  bad = [];
  file = name;
  src = text;
  const ast = parse(text, { ecmaVersion: 'latest', sourceType: 'module' }),
    top = scope(null);
  decls(ast.body, top);
  vars(ast, top);
  ast.body.forEach((n) => walk(n, top));
  return bad;
}
// 점검기 스스로를 먼저 점검한다: 빠진 이름은 잡고, 멀쩡한 글은 건드리지 않는다
const self = check("import { a } from 'x'; const f = (p, { q = a, ...r }, [s] = [p]) => { try { for (const i of r) lbl: { if (i) break lbl; var late = 1; } } catch (e) { return late + q + s + e; } return typeof nope === 'undefined' ? missing1 : ({ a, b: p, [q]: 1 }).c?.(missing2); }; export { f }; class K extends Map { #x = a; static y = K; m() { return this.#x + arguments.length; } }", '자가');
const ok = (n, c) => { console.log(c ? '통과' : '실패', n); if (!c) process.exitCode = 1; };
ok(`점검기 자가 확인 (${self.map((x) => x.split(' ')[1])})`, self.map((x) => x.split(' ')[1]).join() === 'missing1,missing2');
const all = fs.readdirSync('src').filter((f) => f.endsWith('.js')).flatMap((f) => check(fs.readFileSync('src/' + f, 'utf8'), 'src/' + f));
ok(`소스 ${fs.readdirSync('src').filter((f) => f.endsWith('.js')).length}개에 선언하지 않은 이름이 없음${all.length ? '\n  ' + all.join('\n  ') : ''}`, !all.length);
