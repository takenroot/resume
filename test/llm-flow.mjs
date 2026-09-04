// 翻译主流程自检 (review 测试缺口) — llmRunTranslation 关键分支: 完成自动切 en / auth 中止整批 /
// 单块失败续传 / 取消 (AbortController). mock fetch + 内存 localStorage stub.
// node test/llm-flow.mjs 直接跑. 加载 i18n+utils+config+data+llm, toasts 经 utils showToast 的 alert 兜底捕获.
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'js');
const src = ['i18n.js', 'utils.js', 'config.js', 'data.js', 'llm.js'].map(function (f) { return readFileSync(join(root, f), 'utf8'); }).join('\n');
const api = new Function(src + '; return {'
  + ' loadCvData: loadCvData, loadVersionIndex: loadVersionIndex, getActive: getActive, dataKeyOf: dataKeyOf, enMetaKeyOf: enMetaKeyOf,'
  + ' ensureEnVariant: ensureEnVariant, loadEnMeta: loadEnMeta, loadZhData: loadZhData,'
  + ' normalizeEnMeta: normalizeEnMeta, buildTranslationPlan: buildTranslationPlan, splitBatches: splitBatches,'
  + ' llmRunTranslation: llmRunTranslation, llmCancelTranslation: llmCancelTranslation,'
  + ' setCvData: function (d) { cvData = d; }, getCvData: function () { return cvData; }, saveCvData: saveCvData,'
  + ' setBatchChars: function (n) { LLM_BATCH_CHARS = n; }, setBatchItems: function (n) { LLM_BATCH_ITEMS = n; },'
  + ' isTranslating: function () { return llmTranslating; } };')();

function assert(cond, msg) { if (!cond) { console.error('FAIL: ' + msg); process.exit(1); } }
const ticks = async function (n) { for (let i = 0; i < (n || 10); i++) await new Promise(function (r) { setTimeout(r, 0); }); };

/* ---- 全局 stub ---- */
function freshStorage() {
  const m = new Map();
  globalThis.localStorage = {
    getItem: function (k) { return m.has(k) ? m.get(k) : null; },
    setItem: function (k, v) { m.set(k, String(v)); },
    removeItem: function (k) { m.delete(k); },
    _map: m
  };
  return m;
}
const SEED = { schemaVersion: '2026-08-19', profile: { name: '种子' }, sections: [] };
function stubSeedFetch() { globalThis.fetch = function () { return Promise.resolve({ json: function () { return Promise.resolve(JSON.parse(JSON.stringify(SEED))); } }); }; }
let toasts = [];
globalThis.alert = function (m) { toasts.push(String(m)); }; // ponytail: utils showToast 在无 toastContainer 时走 alert 兜底, 这里截获.
globalThis.logError = function () {};
globalThis.confirm = function () { return true; };
globalThis.renderCv = function () {};
globalThis.syncResumeLayout = function () {};
globalThis.updateStageSize = function () {};
globalThis.buildEditorForm = function () {};
globalThis.window = { scrollTo: function () {} };
globalThis.document = {
  querySelectorAll: function () { return []; },
  querySelector: function () { return null; },
  getElementById: function (id) { return id === 'editorPanel' ? { hidden: true } : null; } // toastContainer/versionSelect null → 进度 toast/按钮禁用短路; editorPanel 需 {hidden} 给 setActiveVersion 链路
};

const CFG = { format: 'openai', endpoint: 'https://gw.example/chat', model: 'm', apiKey: 'sk-x' };
function okJson(obj) { return { ok: true, status: 200, json: function () { return Promise.resolve(obj); }, text: function () { return Promise.resolve(JSON.stringify(obj)); } }; }
function errRes(status, body) { return { ok: false, status: status, text: function () { return Promise.resolve(body || ''); } }; }
function answerAll(mapping) { // mapping: hash → dst; 响应全量 translations
  return function () { return Promise.resolve(okJson({ choices: [{ message: { content: JSON.stringify({ translations: mapping }) } }] })); };
}
function seedVersionWithZh(zh) {
  return api.loadCvData().then(async function () {
    await ticks(2);
    const vid = api.loadVersionIndex()[0].id;
    api.setCvData(zh); api.saveCvData();
    api.ensureEnVariant(vid);
    return vid;
  });
}
function planOf(vid) {
  const zh = api.loadZhData(vid);
  const meta = api.normalizeEnMeta(api.loadEnMeta(vid));
  return { zh: zh, meta: meta, plan: api.buildTranslationPlan(zh, meta) };
}

/* ---- A. 完成自动切 en + en 槽物化 + translations 入库 ---- */
freshStorage(); stubSeedFetch();
let vid = await seedVersionWithZh({ schemaVersion: '2026-08-19', profile: { name: '张三', title: '工程师' }, sections: [] });
let ctx = planOf(vid);
assert(ctx.plan.pending.length === 2, 'A: 两个字段待译, 实际 ' + ctx.plan.pending.length);
let mapA = {}; ctx.plan.pending.forEach(function (u) { mapA[u.hash] = u.text === '张三' ? 'San Zhang' : 'Engineer'; });
globalThis.fetch = answerAll(mapA);
toasts = [];
api.llmRunTranslation(vid, ctx.zh, ctx.meta, ctx.plan, CFG);
await ticks(15);
assert(!api.isTranslating(), 'A: 翻译结束标志复位');
assert(api.getActive().lang === 'en', 'A: 全绿自动切 en');
assert(api.getCvData().profile.title === 'Engineer', 'A: 切换后 cvData 是 en 槽物化数据');
assert(JSON.parse(localStorage.getItem(api.dataKeyOf(vid, 'en'))).profile.name === 'San Zhang', 'A: en 槽已写译文');
assert(toasts.some(function (m) { return m.indexOf('翻译完成') >= 0; }), 'A: 完成 toast');

/* ---- B. auth (401) 中止整批: 只发一批, 后续批不发, 不切 en ---- */
freshStorage(); stubSeedFetch();
vid = await seedVersionWithZh({ schemaVersion: '2026-08-19', profile: { name: '张三' }, sections: [{ type: 'experience', items: [{ company: '甲公司', position: '工程师', summary: '做了很多事' }] }] });
api.setBatchItems(1); // 每批 1 条 → 4 批
ctx = planOf(vid);
assert(ctx.plan.pending.length === 4, 'B: 四条待译, 实际 ' + ctx.plan.pending.length);
let callsB = 0;
globalThis.fetch = function () { callsB++; return Promise.resolve(errRes(401, 'invalid key')); };
toasts = [];
api.llmRunTranslation(vid, ctx.zh, ctx.meta, ctx.plan, CFG);
await ticks(15);
assert(callsB === 1, 'B: auth 后整批中止, 只发 1 批, 实际 ' + callsB);
assert(Object.keys(ctx.meta.translations).length === 0, 'B: 无译文入库');
assert(api.getActive().lang === 'zh', 'B: auth 中止不切 en');
assert(toasts.some(function (m) { return m.indexOf('翻译失败') >= 0; }), 'B: 失败 toast');
api.setBatchItems(20);

/* ---- C. 单块失败续传: 第 2 批 400, 第 1/3 批照常入库, 停在 zh ---- */
freshStorage(); stubSeedFetch();
vid = await seedVersionWithZh({ schemaVersion: '2026-08-19', profile: { name: '张三' }, sections: [{ type: 'experience', items: [{ company: '甲公司', position: '工程师' }] }] });
api.setBatchItems(1); // 3 批: name/company/position
ctx = planOf(vid);
const hashesC = ctx.plan.pending.map(function (u) { return u.hash; });
let callsC = 0;
globalThis.fetch = function () {
  callsC++;
  if (callsC === 2 || callsC === 3) return Promise.resolve(errRes(400, 'bad')); // 第 2 批: 400 + 降级重试再 400
  const t = {}; t[hashesC[callsC === 1 ? 0 : 2]] = 'EN-' + (callsC === 1 ? 0 : 2);
  return Promise.resolve(okJson({ choices: [{ message: { content: JSON.stringify({ translations: t }) } }] }));
};
toasts = [];
api.llmRunTranslation(vid, ctx.zh, ctx.meta, ctx.plan, CFG);
await ticks(20);
assert(callsC === 4, 'C: 1+2(400降级重试)+1 共 4 次请求, 实际 ' + callsC);
assert(ctx.meta.translations[hashesC[0]] && ctx.meta.translations[hashesC[2]] && !ctx.meta.translations[hashesC[1]], 'C: 失败批跳过, 其余批入库 (续传)');
assert(api.getActive().lang === 'zh', 'C: 有缺口留在 zh');
assert(toasts.some(function (m) { return m.indexOf('仍有约') >= 0; }), 'C: 缺口 toast');
api.setBatchItems(20);

/* ---- D. 取消: AbortController 逐批透传, 当前批中止, 已入库保留, 不切 en ---- */
freshStorage(); stubSeedFetch();
vid = await seedVersionWithZh({ schemaVersion: '2026-08-19', profile: { name: '张三', title: '工程师' }, sections: [] });
api.setBatchItems(1); // 2 批
ctx = planOf(vid);
let callsD = 0;
globalThis.fetch = function (url, opts) {
  callsD++;
  return new Promise(function (res, rej) { // 挂起直到取消
    opts.signal.addEventListener('abort', function () { const e = new Error('aborted'); e.name = 'AbortError'; rej(e); });
  });
};
toasts = [];
api.llmRunTranslation(vid, ctx.zh, ctx.meta, ctx.plan, CFG);
await ticks(3);
api.llmCancelTranslation();
await ticks(15);
assert(callsD === 1, 'D: 取消后后续批不发, 实际 ' + callsD);
assert(!api.isTranslating(), 'D: 翻译结束标志复位');
assert(api.getActive().lang === 'zh', 'D: 取消不切 en');
assert(toasts.some(function (m) { return m.indexOf('已取消') >= 0; }), 'D: 取消 toast');
api.setBatchItems(20);

console.log('llm-flow self-check OK (A 自动切 en / B auth 中止 / C 单块失败续传 / D 取消)');
