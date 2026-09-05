// en 槽 overrides 单字段覆盖闭环自检 (review major#2 正解 / backlog#1) —
// diffEnOverrides 纯函数 (zh/en 并行比对 → set/del) + recordEnOverrides 落盘 (落盘前重读合并, llmTranslating 竞态约定).
// node test/en-overrides.mjs 直接跑. 加载模式同 llm-flow (readFileSync + new Function, 内存 localStorage stub).
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'js');
const src = ['i18n.js', 'utils.js', 'config.js', 'data.js', 'llm.js'].map(function (f) { return readFileSync(join(root, f), 'utf8'); }).join('\n');
const api = new Function(src + '; return {'
  + ' diffEnOverrides: diffEnOverrides, recordEnOverrides: recordEnOverrides, buildEnData: buildEnData, llmHashText: llmHashText,'
  + ' normalizeEnMeta: normalizeEnMeta, loadEnMeta: loadEnMeta, saveEnMeta: saveEnMeta, ensureEnVariant: ensureEnVariant,'
  + ' loadCvData: loadCvData, saveCvData: saveCvData, loadVersionIndex: loadVersionIndex, dataKeyOf: dataKeyOf, enMetaKeyOf: enMetaKeyOf,'
  + ' setCvData: function (d) { cvData = d; }, getCvData: function () { return cvData; } };')();

function assert(cond, msg) { if (!cond) { console.error('FAIL: ' + msg); process.exit(1); } }
const ticks = async function (n) { for (let i = 0; i < (n || 5); i++) await new Promise(function (r) { setTimeout(r, 0); }); };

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
globalThis.fetch = function () { return Promise.resolve({ json: function () { return Promise.resolve(JSON.parse(JSON.stringify(SEED))); } }); };
globalThis.showToast = function () {};
globalThis.logError = function () {};
globalThis.alert = function () {};
globalThis.confirm = function () { return true; };
globalThis.renderCv = function () {};
globalThis.syncResumeLayout = function () {};
globalThis.updateStageSize = function () {};
globalThis.buildEditorForm = function () {};
globalThis.window = { scrollTo: function () {} };
globalThis.document = {
  querySelectorAll: function () { return []; },
  querySelector: function () { return null; },
  getElementById: function (id) { return id === 'editorPanel' ? { hidden: true } : null; }
};

function zhFixture() {
  return {
    schemaVersion: '2026-08-19',
    profile: { name: '张三', title: '前端工程师' },
    sections: [
      { type: 'experience', items: [{ company: '阿里巴巴', position: '前端工程师', highlights: ['性能提升 50%'] }] },
      { type: 'summary', items: ['自驱型工程师'] },
      { type: 'text', content: '补充说明。' }
    ]
  };
}
function metaFixture() {
  const m = { version: 1, glossary: { '阿里巴巴': 'Alibaba' }, translations: {}, overrides: {}, stats: { runs: 0, chars: 0 } };
  const pairs = { '张三': 'San Zhang', '前端工程师': 'Frontend Engineer', '性能提升 50%': 'Improved perf 50%', '自驱型工程师': 'Self-driven', '补充说明。': 'Notes.' };
  Object.keys(pairs).forEach(function (s) { m.translations[api.llmHashText(s)] = { src: s, dst: pairs[s], at: '2026-01-01' }; });
  return m;
}

/* ---- 1. diff 纯函数: 物化结果零 diff ---- */
const zh = zhFixture(), meta = metaFixture();
const enBuilt = api.buildEnData(zh, meta).enData;
assert(enBuilt.profile.name === 'San Zhang' && enBuilt.sections[0].items[0].company === 'Alibaba', '物化: 译文+术语表生效');
let diff = api.diffEnOverrides(zh, enBuilt, meta);
assert(Object.keys(diff.set).length === 0 && diff.del.length === 0, '未手改的物化结果零 diff');

/* ---- 2. 手改一个字段 → set; 手改术语表命中的专名 → set ---- */
let en2 = api.buildEnData(zh, meta).enData;
en2.profile.title = 'Senior Frontend Engineer'; // 译文是 Frontend Engineer
en2.sections[0].items[0].company = 'Alibaba Group'; // 术语表命中是 Alibaba
diff = api.diffEnOverrides(zh, en2, meta);
assert(diff.set[api.llmHashText('前端工程师')] === 'Senior Frontend Engineer', '手改 prose 字段记 override');
assert(diff.set[api.llmHashText('阿里巴巴')] === 'Alibaba Group', '手改 glossary 命中的专名也记 override (override 优先)');
assert(Object.keys(diff.set).length === 2, '只记改过的字段, 实际 ' + Object.keys(diff.set).length);

/* ---- 3. 改回译文 → del; 保持 override 值 → 不动 ---- */
meta.overrides[api.llmHashText('前端工程师')] = 'Senior Frontend Engineer';
diff = api.diffEnOverrides(zh, en2, meta);
assert(Object.keys(diff.set).length === 1 && diff.set[api.llmHashText('阿里巴巴')] === 'Alibaba Group', '与现有 override 一致的字段不重复记');
let en3 = api.buildEnData(zh, meta).enData; // 物化含 override 值
diff = api.diffEnOverrides(zh, en3, meta);
assert(Object.keys(diff.set).length === 0 && diff.del.length === 0, '物化(含 override)结果零 diff (幂等)');
// ponytail: title/position 同文共享 hash — override 是 hash 级, 物化后两处都带覆盖值, 只改回一处不解除.
en3.profile.title = 'Frontend Engineer'; // 只改回 title: position 仍持覆盖值 → 不解除
diff = api.diffEnOverrides(zh, en3, meta);
assert(diff.del.length === 0 && Object.keys(diff.set).length === 0, '同文孪生只改回一处 → override 保留');
en3.sections[0].items[0].position = 'Frontend Engineer'; // 两处都改回译文 → 解除
diff = api.diffEnOverrides(zh, en3, meta);
assert(diff.del.length === 1 && diff.del[0] === api.llmHashText('前端工程师'), '改回译文 → 解除 override');

/* ---- 4. 未译字段: 留中文不算 override, 手改才算 ---- */
const meta4 = metaFixture(); delete meta4.translations[api.llmHashText('补充说明。')];
let en4 = api.buildEnData(zh, meta4).enData;
assert(en4.sections[2].content === '补充说明。', '未译字段物化留中文');
diff = api.diffEnOverrides(zh, en4, meta4);
assert(Object.keys(diff.set).length === 0, '未译留中文不记 override');
en4.sections[2].content = 'My notes.';
diff = api.diffEnOverrides(zh, en4, meta4);
assert(diff.set[api.llmHashText('补充说明。')] === 'My notes.', '未译字段手改记 override');

/* ---- 5. 结构漂移 (en 槽少一个模块/条目) 跳过不炸, 不动既有覆盖 ---- */
const meta5 = metaFixture(); meta5.overrides[api.llmHashText('张三')] = 'ZS';
let en5 = api.buildEnData(zh, meta5).enData;
en5.sections.splice(0, 1); // 少一个模块 → 后续下标全漂
diff = api.diffEnOverrides(zh, en5, meta5);
assert(diff.del.length === 0, '结构漂移不误删既有 override');
// 漂移后 zh sections[0](experience) 对上 en sections[0](summary): 类型不符导致值比对仍按 zh 白名单走,
// en.summary 的 items 是字符串数组而 zh experience items 是对象 — eit 非对象被跳过, 零误伤.
assert(Object.keys(diff.set).length === 0, '结构漂移零误 set, 实际 ' + JSON.stringify(diff.set));

/* ---- 6. recordEnOverrides 落盘闭环: en 视图 saveCvData → overrides 进 en_meta ---- */
freshStorage();
await api.loadCvData(); await ticks(3);
const vid = api.loadVersionIndex()[0].id;
api.setCvData(JSON.parse(JSON.stringify(zh))); api.saveCvData(); // zh 槽
api.ensureEnVariant(vid);
const meta6 = metaFixture();
api.saveEnMeta(vid, meta6);
// 模拟翻译物化落 en 槽并切到 en 视图
localStorage.setItem(api.dataKeyOf(vid, 'en'), JSON.stringify(api.buildEnData(api.getCvData(), meta6).enData));
localStorage.setItem('cv_active', JSON.stringify({ id: vid, lang: 'en' }));
// 用户在 en 视图手改职位并保存 (saveCvData 自动调 recordEnOverrides)
const enEdit = api.buildEnData(zh, meta6).enData;
enEdit.sections[0].items[0].position = 'Staff Engineer';
api.setCvData(enEdit); api.saveCvData();
let m6 = api.normalizeEnMeta(api.loadEnMeta(vid));
assert(m6.overrides[api.llmHashText('前端工程师')] === 'Staff Engineer', 'en 视图保存 → override 落 en_meta');
// 再保存一次 (无改动) → meta 稳定不多写
const metaJson = localStorage.getItem(api.enMetaKeyOf(vid));
api.setCvData(enEdit); api.saveCvData();
assert(localStorage.getItem(api.enMetaKeyOf(vid)) === metaJson, '无改动重复保存不动 meta');
// 用户改回译文 → override 解除
enEdit.sections[0].items[0].position = 'Frontend Engineer';
api.setCvData(enEdit); api.saveCvData();
m6 = api.normalizeEnMeta(api.loadEnMeta(vid));
assert(Object.keys(m6.overrides).length === 0, '改回译文 → override 自动解除');

/* ---- 7. 竞态合并: recordEnOverrides 落盘前重读, 翻译期间刚入库的 translations/glossary 不被冲 ---- */
const m7 = api.normalizeEnMeta(api.loadEnMeta(vid)); // 别处刚加了一条 translation (loadEnMeta 返回已解析对象)
m7.translations[api.llmHashText('新字段')] = { src: '新字段', dst: 'New', at: '2026-01-02' }; m7.glossary['新词'] = 'NewTerm';
api.saveEnMeta(vid, m7);
enEdit.sections[0].items[0].position = 'Staff Engineer';
api.setCvData(enEdit); api.saveCvData();
const m7b = api.normalizeEnMeta(api.loadEnMeta(vid));
assert(m7b.overrides[api.llmHashText('前端工程师')] === 'Staff Engineer', '竞态: override 仍记录');
assert(m7b.translations[api.llmHashText('新字段')] && m7b.glossary['新词'] === 'NewTerm', '竞态: 别处的 translations/glossary 不被整写冲掉');

console.log('en-overrides self-check OK (diff 纯函数 + 落盘闭环 + 竞态合并)');
