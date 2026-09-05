// 头像裁剪换算自检 — prefs.js avatarCropVars 纯函数 (弹窗状态 → background 变量).
// node test/avatar-crop.mjs 直接跑. prefs.js 无 DOM 依赖的部分可以直接 new Function.
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'js', 'prefs.js'), 'utf8');
const avatarCropVars = new Function(src + '; return avatarCropVars;')();

function assert(cond, msg) { if (!cond) { console.error('FAIL: ' + msg); process.exit(1); } }

// 1. 无裁剪 / 非法值 → null (applyPrefs 走 removeProperty 回落 cover)
assert(avatarCropVars(null) === null, 'crop=null → null');
assert(avatarCropVars({}) === null, '空对象 → null');
assert(avatarCropVars({ ox: 0, oy: 0, iw: 0, ih: 10, fw: 10, fh: 10 }) === null, 'iw=0 → null');

// 2. 图片与框同比例、刚好铺满、无偏移 → size 100%, 居中 50% 50%
let v = avatarCropVars({ ox: 0, oy: 0, iw: 260, ih: 364, fw: 260, fh: 364 });
assert(v.size === '100.00% auto', '铺满 → size 100%, got ' + v.size);
assert(v.pos === '50.00% 50.00%', '铺满 → pos 居中, got ' + v.pos);
assert(v.ratio === '1.4000', '5:7 比例, got ' + v.ratio);

// 3. 图 2 倍宽、左移半框 → size 200%, X=50 (水平居中); 顶对齐 oy=0 → Y=0
v = avatarCropVars({ ox: -130, oy: 0, iw: 520, ih: 728, fw: 260, fh: 364 });
assert(v.size === '200.00% auto', 'iw=2fw → size 200%, got ' + v.size);
assert(v.pos === '50.00% 0.00%', '水平居中 + 顶对齐, got ' + v.pos);

// 4. 框 1:1 (方形/圆形) → ratio 1
v = avatarCropVars({ ox: 0, oy: -50, iw: 260, ih: 520, fw: 260, fh: 260 });
assert(v.ratio === '1.0000', '1:1 框 → ratio 1, got ' + v.ratio);
// oy=-50, fh=260, ih=520: p = (50/260) / (2-1) * 100 ≈ 19.23
assert(v.pos === '50.00% 19.23%', '垂直偏移换算, got ' + v.pos);

// 5. squareBox=true (1:1 形状重放非方形裁剪): ratio 锁 1, Y% 按方盒高 fw 算而非 fh
v = avatarCropVars({ ox: 0, oy: -50, iw: 260, ih: 520, fw: 260, fh: 364 }, true);
assert(v.ratio === '1.0000', '方形盒 → ratio 锁 1, got ' + v.ratio);
// 按 fh=364 算是 (50/364)/(520/364-1)*100≈32.02 (旧 bug); 按方盒 260 算才是 19.23
assert(v.pos === '50.00% 19.23%', '方形盒 Y% 按 fw 算, got ' + v.pos);

// 6. 主题切换清残留 — 学术设过 --paper-bg, 切现代 (vars 无此键) 必须 removeProperty, 否则纸永远黄
const styleLog = [];
globalThis.document = { documentElement: { style: { setProperty: function (k, v) { styleLog.push('set:' + k); }, removeProperty: function (k) { styleLog.push('rm:' + k); } } }, body: { classList: { toggle: function () {} } } };
globalThis.localStorage = { setItem: function () {}, getItem: function () { return null; } };
const themeApi = new Function(src + '; return { apply: function () { cvPrefs = { theme: "modern", fontSize: "medium", fontFamily: "default", profileHidden: [], eduHidden: [] }; applyPrefs(); } };')();
themeApi.apply();
assert(styleLog.indexOf('rm:--paper-bg') >= 0 && styleLog.indexOf('rm:--line-soft') >= 0, '切主题清掉其它主题设过的变量 (--paper-bg/--line-soft)');
assert(styleLog.indexOf('set:--paper-bg') < 0, '现代主题不再设 --paper-bg (回落样式表纯白)');

// 7. 旧裁剪超 2:1 丢弃不再静默 (backlog#6): loadPrefs 置 null + 落盘 + 旗标, flushPendingToasts UI 就绪后补发一次
let toastLog = [];
globalThis.showToast = function (m) { toastLog.push(String(m)); };
const store = { 'cv_prefs': JSON.stringify({ theme: 'modern', fontSize: 'medium', fontFamily: 'default', avatarCrop: { ox: 0, oy: 0, iw: 260, ih: 800, fw: 260, fh: 700 } }) };
globalThis.localStorage = {
  getItem: function (k) { return store[k] !== undefined ? store[k] : null; },
  setItem: function (k, v) { store[k] = String(v); },
  removeItem: function (k) { delete store[k]; }
};
const lp = new Function(src + '; return { load: loadPrefs, flush: flushPendingToasts, get: function () { return cvPrefs; } };')();
lp.load();
assert(lp.get().avatarCrop === null, '超 2:1 裁剪被丢弃 (fh700 > fw260*2)');
assert(JSON.parse(store.cv_prefs).avatarCrop === null, '丢弃即落盘 (防 reload 重复提示)');
lp.flush();
assert(toastLog.length === 1 && toastLog[0].indexOf('cover') >= 0, 'flush 补发 toast 一次, 实际 ' + JSON.stringify(toastLog));
lp.flush();
assert(toastLog.length === 1, '二次 flush 幂等 (不重复提示)');
lp.load(); // 落盘后重读: 值已 null, 不再触发
lp.flush();
assert(toastLog.length === 1, '丢弃落盘后 reload 不再提示');
// 合法裁剪不误伤
store.cv_prefs = JSON.stringify({ theme: 'modern', fontSize: 'medium', fontFamily: 'default', avatarCrop: { ox: 0, oy: 0, iw: 260, ih: 520, fw: 260, fh: 364 } });
lp.load();
lp.flush();
assert(lp.get().avatarCrop && lp.get().avatarCrop.fh === 364 && toastLog.length === 1, '2:1 内裁剪保留不提示');

console.log('avatar-crop self-check OK (22 assertions)');
