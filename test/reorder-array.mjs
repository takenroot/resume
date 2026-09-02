// 拖拽排序自检 — utils.js reorderArray / dndInsertIndex 纯函数 (HTML5 DnD 落点换算是拖拽最易错的边界).
// node test/reorder-array.mjs 直接跑.
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'js');
const src = readFileSync(join(root, 'utils.js'), 'utf8');
const { reorderArray, dndInsertIndex } = new Function(src + '; return { reorderArray: reorderArray, dndInsertIndex: dndInsertIndex };')();

function assert(cond, msg) { if (!cond) { console.error('FAIL: ' + msg); process.exit(1); } }
function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

// reorderArray: 移动语义
let a = ['A', 'B', 'C', 'D'];
reorderArray(a, 0, 2); assert(eq(a, ['B', 'C', 'A', 'D']), '0→2 后移');
reorderArray(a, 3, 0); assert(eq(a, ['D', 'B', 'C', 'A']), '3→0 前移');
reorderArray(a, 1, 1); assert(eq(a, ['D', 'B', 'C', 'A']), 'from==to 不动');
reorderArray(a, -1, 2); assert(eq(a, ['D', 'B', 'C', 'A']), 'from 越界不动');
reorderArray(a, 1, 4); assert(eq(a, ['D', 'B', 'C', 'A']), 'to 越界不动');
assert(reorderArray(null, 0, 1) === null, '非数组原样返回');

// dndInsertIndex: 指示线位置 → 移动目标下标 (恒在 [0, len-1])
// 往后拖: 源在目标前, 源先删下标前移
assert(dndInsertIndex(0, 2, false, 4) === 1, '拖到 2 上方 = 插到 1');
assert(dndInsertIndex(0, 2, true, 4) === 2, '拖到 2 下方 = 插到 2');
// 往前拖: 源在目标后, 下标不变
assert(dndInsertIndex(3, 0, false, 4) === 0, '拖到 0 上方 = 插到 0');
assert(dndInsertIndex(3, 0, true, 4) === 1, '拖到 0 下方 = 插到 1');
// 末位边界: 拖到末条下方, 修正后不越界
assert(dndInsertIndex(0, 3, true, 4) === 3, '拖到末尾下方 → 末位');
// 自身上方/下方 = 原位
assert(dndInsertIndex(1, 1, false, 4) === 1 && dndInsertIndex(1, 1, true, 4) === 1, '拖到自己 = 原位');

console.log('PASS reorder-array');
