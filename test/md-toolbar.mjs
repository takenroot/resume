// Markdown 快捷插入工具条自检 (backlog#7) — utils.js mdInsertSnippet 纯函数: bold/list/link 三工具,
// 有/无选区两态 + 幂等 (list 不重复补 '- ') + 选区坐标 (插入后选中占位, 用户直接打字即替换).
// node test/md-toolbar.mjs 直接跑. readFileSync + new Function 加载模式同 render-tags.
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'js');
const src = readFileSync(join(root, 'utils.js'), 'utf8');
const mdInsertSnippet = new Function(src + '; return mdInsertSnippet;')();

function assert(cond, msg) { if (!cond) { console.error('FAIL: ' + msg); process.exit(1); } }
const PH = { bold: '加粗文本', link: '链接文本' };

/* ---- bold ---- */
let r = mdInsertSnippet('hello world', 6, 11, 'bold', PH);
assert(r.text === 'hello **world**', 'bold 有选区包裹, 实际 ' + r.text);
assert(r.selStart === 8 && r.selEnd === 13, 'bold 包裹后选中原文');
r = mdInsertSnippet('abc', 1, 1, 'bold', PH);
assert(r.text === 'a**加粗文本**bc', 'bold 无选区插占位, 实际 ' + r.text);
assert(r.text.slice(r.selStart, r.selEnd) === '加粗文本', 'bold 占位被选中 (直接打字替换)');
r = mdInsertSnippet('', 0, 0, 'bold', PH);
assert(r.text === '**加粗文本**', 'bold 空文本不炸');

/* ---- link ---- */
r = mdInsertSnippet('hello world', 6, 11, 'link', PH);
assert(r.text === 'hello [world](url)', 'link 有选区, 实际 ' + r.text);
assert(r.text.slice(r.selStart, r.selEnd) === 'url', 'link 选中 url 占位 (先填地址)');
r = mdInsertSnippet('abc', 1, 1, 'link', PH);
assert(r.text === 'a[链接文本](url)bc', 'link 无选区插占位, 实际 ' + r.text);
assert(r.text.slice(r.selStart, r.selEnd) === '链接文本', 'link 占位被选中');

/* ---- list ---- */
r = mdInsertSnippet('做A\n做B', 0, 5, 'list', PH);
assert(r.text === '- 做A\n- 做B', 'list 选区每行行首补 -, 实际 ' + JSON.stringify(r.text));
r = mdInsertSnippet('- 做A\n做B', 0, 6, 'list', PH);
assert(r.text === '- 做A\n- 做B', 'list 幂等 (已有 - 不重复补)');
r = mdInsertSnippet('', 0, 0, 'list', PH);
assert(r.text === '- ' && r.selStart === 2, 'list 空文本出 "- " 光标在尾');
r = mdInsertSnippet('ab\ncd\nef', 4, 4, 'list', PH);
assert(r.text === 'ab\n- cd\nef', 'list 无选区只动光标所在行, 实际 ' + JSON.stringify(r.text));
assert(r.selStart === 7 && r.selEnd === 7, 'list 光标落改动行尾, 实际 ' + r.selStart);

/* ---- 未知工具原样返回 ---- */
r = mdInsertSnippet('abc', 1, 2, 'nope', PH);
assert(r.text === 'abc' && r.selStart === 1 && r.selEnd === 2, '未知工具 no-op');

/* ---- 越界坐标收紧 ---- */
r = mdInsertSnippet('abc', -5, 99, 'bold', PH);
assert(r.text === '**abc**', '越界坐标收紧到文本范围, 实际 ' + r.text);

console.log('md-toolbar self-check OK (bold/link/list × 有无选区 + 幂等 + 坐标)');
