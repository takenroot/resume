// 版本存储自检 — 多版本槽位/老数据迁移 (幂等三态+失败回退)/读写隔离/getActive 回退/en 变体 (契约 docs/design-versions-storage.md).
// node test/versions-store.mjs 直接跑. localStorage/fetch/DOM 全用内存 stub, readFileSync + new Function 加载模式同 migrate-v2.
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'js');
const src = ['utils.js', 'config.js', 'data.js'].map(function (f) { return readFileSync(join(root, f), 'utf8'); }).join('\n');
const api = new Function(src + '; return { generateVersionId: generateVersionId, migrateLegacyToVersions: migrateLegacyToVersions, loadVersionIndex: loadVersionIndex, saveVersionIndex: saveVersionIndex, getActive: getActive, createVersion: createVersion, renameVersion: renameVersion, deleteVersion: deleteVersion, duplicateVersion: duplicateVersion, ensureEnVariant: ensureEnVariant, removeEnVariant: removeEnVariant, loadEnMeta: loadEnMeta, computeSourceHash: computeSourceHash, loadCvData: loadCvData, saveCvData: saveCvData, dataKeyOf: dataKeyOf, enMetaKeyOf: enMetaKeyOf, avatarKey: avatarKey, saveAvatar: saveAvatar, loadAvatar: loadAvatar, clearAvatar: clearAvatar, setCvData: function (d) { cvData = d; }, getCvData: function () { return cvData; }, exportPayload: exportPayload, saveEnMeta: saveEnMeta, loadBackups: loadBackups, backupCvData: backupCvData };')();

function assert(cond, msg) { if (!cond) { console.error('FAIL: ' + msg); process.exit(1); } }
const tick = function () { return new Promise(function (r) { setTimeout(r, 0); }); };

// ---- 全局 stub ----
function freshStorage(failOn) {
  const m = new Map();
  const st = {
    getItem: function (k) { return m.has(k) ? m.get(k) : null; },
    setItem: function (k, v) { if (failOn && failOn(k)) throw new Error('quota'); m.set(k, String(v)); },
    removeItem: function (k) { m.delete(k); },
    _map: m
  };
  globalThis.localStorage = st;
  return st;
}
const SEED = { schemaVersion: '2026-08-19', profile: { name: '种子' }, sections: [] };
globalThis.fetch = function () { return Promise.resolve({ json: function () { return Promise.resolve(JSON.parse(JSON.stringify(SEED))); } }); };
globalThis.showToast = function () {};
globalThis.logError = function () {};
globalThis.confirm = function () { return true; };
globalThis.alert = function () {};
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

// ---- 1. generateVersionId: 格式 + 唯一 ----
freshStorage();
const ids = {};
for (let i = 0; i < 200; i++) { const id = api.generateVersionId(); assert(/^v_/.test(id), 'id 前缀 v_'); assert(!ids[id], 'id 唯一'); ids[id] = 1; }

// ---- 2. 迁移三态 (c): 全新用户 → 空索引 ----
freshStorage();
api.migrateLegacyToVersions();
assert(JSON.stringify(api.loadVersionIndex()) === '[]', '全新用户 → 空索引');

// ---- 3. loadCvData 播种: 空索引 → fetch data.json 建首版本 ----
await api.loadCvData();
await tick();
let idx = api.loadVersionIndex();
assert(idx.length === 1 && idx[0].name === '默认简历' && idx[0].langs[0] === 'zh', '播种建首版本');
assert(JSON.stringify(api.getActive()) === JSON.stringify({ id: idx[0].id, lang: 'zh' }), 'active 指向首版本');
assert(JSON.parse(localStorage.getItem(api.dataKeyOf(idx[0].id, 'zh'))).profile.name === '种子', '种子写进版本槽位');
assert(api.getCvData().profile.name === '种子', 'cvData 已加载种子');

// ---- 4. 迁移三态 (b): cv_data 老数据 + 老头像 + 老备份 → 默认版本, 老键全删 ----
freshStorage();
const legacy = JSON.stringify({ schemaVersion: '2026-08-19', profile: { name: '张三' }, sections: [] });
localStorage.setItem('cv_data', legacy);
localStorage.setItem('__cv_avatar_张三', 'data:image/png;base64,AAA');
localStorage.setItem('cv_backup', JSON.stringify({ ts: '2026-01-01T00:00:00.000Z', reason: 'auto', data: { profile: { name: '旧备份' }, sections: [] } }));
api.migrateLegacyToVersions();
idx = api.loadVersionIndex();
assert(idx.length === 1 && idx[0].id === 'v_default' && idx[0].name === '默认简历', '老数据迁移成 v_default');
assert(localStorage.getItem('cv_data') === null, '迁移后老 cv_data 删除');
assert(localStorage.getItem(api.dataKeyOf('v_default', 'zh')) === legacy, '老数据原文搬进版本槽位');
assert(JSON.stringify(api.getActive()) === JSON.stringify({ id: 'v_default', lang: 'zh' }), 'active 指向 v_default');
assert(localStorage.getItem('__cv_avatar_v_default') === 'data:image/png;base64,AAA', '老头像按姓名找到并搬到版本键');
assert(localStorage.getItem('__cv_avatar_张三') === null, '老头像键删除');
assert(localStorage.getItem('cv_backup') === null, '老备份键删除');

// ---- 5. 幂等 (a): 再跑一次不变; 半迁移收尾 (cv_versions 在 + cv_data 又出现 → 只删老键) ----
const beforeIdx = JSON.stringify(api.loadVersionIndex());
api.migrateLegacyToVersions();
assert(JSON.stringify(api.loadVersionIndex()) === beforeIdx, '二次迁移幂等 (索引不变)');
localStorage.setItem('cv_data', legacy); // 模拟半迁移残留
api.migrateLegacyToVersions();
assert(localStorage.getItem('cv_data') === null, '半迁移收尾: 清残留老键');
assert(JSON.stringify(api.loadVersionIndex()) === beforeIdx, '半迁移收尾: 索引不动');

// ---- 6. 失败回退: 写新键抛错 → cv_data 原样保留, 索引不建, 下轮可重试 ----
freshStorage(function (k) { return k === api.dataKeyOf('v_default', 'zh'); });
localStorage.setItem('cv_data', legacy);
api.migrateLegacyToVersions();
assert(localStorage.getItem('cv_data') === legacy, '迁移失败回退: 老键原样保留');
assert(localStorage.getItem('cv_versions') === null, '迁移失败回退: 索引未建');

// ---- 7. loadCvData 回退路径: 老键在 + 索引空 → 按旧逻辑直接用老数据 ----
await api.loadCvData();
assert(api.getCvData().profile.name === '张三', '迁移失败时 loadCvData 走老键');
assert(localStorage.getItem('cv_data') !== null || api.loadVersionIndex().length === 1, 'loadCvData 内部重试迁移或保老键');

// ---- 8. 多版本读写隔离: 从 A 建 B, 改 B 不影响 A ----
freshStorage();
await api.loadCvData();
await tick();
idx = api.loadVersionIndex();
const idA = idx[0].id;
api.setCvData({ schemaVersion: '2026-08-19', profile: { name: 'A版' }, sections: [] });
api.saveCvData();
const idB = api.createVersion('版本B', idA);
await tick(); await tick();
assert(idB && idB !== idA, 'createVersion 从 A 复制建 B');
assert(api.loadVersionIndex()[0].id === idB, '新版本 unshift 到索引头');
assert(JSON.parse(localStorage.getItem(api.dataKeyOf(idB, 'zh'))).profile.name === 'A版', 'B 槽位深拷贝 A 数据');
api.setCvData({ schemaVersion: '2026-08-19', profile: { name: 'B版专属' }, sections: [] });
api.saveCvData();
assert(JSON.parse(localStorage.getItem(api.dataKeyOf(idA, 'zh'))).profile.name === 'A版', '改 B 不影响 A 槽位 (隔离)');
assert(JSON.parse(localStorage.getItem(api.dataKeyOf(idB, 'zh'))).profile.name === 'B版专属', 'B 槽位已更新');
assert(api.getCvData().profile.name === 'B版专属', '切换后 cvData 指向 B');

// ---- 9. 版本操作: 重命名/复制/空名拒绝/删最后一个拒绝 ----
assert(api.createVersion('   ') === null, '空版本名拒绝');
assert(api.renameVersion(idB, '  ') === false, '空重命名拒绝');
assert(api.renameVersion(idB, 'B改名') === true && api.loadVersionIndex()[0].name === 'B改名', '重命名生效');
const idC = api.duplicateVersion(idA);
await tick(); await tick();
// ponytail: &&/|| 优先级拆行断言 (review nit#18) — 原写法 a && b || c 读不出意图.
assert(!!idC, 'duplicateVersion 返回新 id');
const dupName = api.loadVersionIndex()[0].name;
assert(dupName === 'A版 副本' || dupName === '默认简历 副本', '复制版本名加 副本, 实际 ' + dupName);
freshStorage();
await api.loadCvData();
await tick();
assert(api.deleteVersion(api.loadVersionIndex()[0].id) === false, '最后一个版本禁止删');

// ---- 10. getActive 回退: 坏指针 → 索引第一项; lang 不在 langs → zh ----
freshStorage();
localStorage.setItem('cv_versions', JSON.stringify([{ id: 'v_x', name: 'X', langs: ['zh'], created: '', updated: '' }]));
localStorage.setItem('cv_active', JSON.stringify({ id: 'v_gone', lang: 'zh' }));
assert(api.getActive().id === 'v_x', 'cv_active 指向不存在 id → 回退索引第一项');
localStorage.setItem('cv_active', JSON.stringify({ id: 'v_x', lang: 'en' }));
assert(api.getActive().lang === 'zh', 'lang 不在版本 langs 里 → 回退 zh');
localStorage.setItem('cv_active', 'broken json{');
assert(api.getActive().id === 'v_x', 'cv_active 坏 JSON → 回退索引第一项');

// ---- 11. en 变体: ensure 幂等 + en_meta + remove 清理并修 active ----
freshStorage();
await api.loadCvData();
await tick();
const vid = api.loadVersionIndex()[0].id;
api.ensureEnVariant(vid);
assert(api.loadVersionIndex()[0].langs.join(',') === 'zh,en', 'ensureEnVariant 加 en');
assert(localStorage.getItem(api.dataKeyOf(vid, 'en')) !== null, 'en 槽位已写 (深拷贝 zh)');
const meta = api.loadEnMeta(vid);
assert(meta && meta.sourceHash && meta.translatedAt && meta.glossary !== undefined, 'en_meta 结构齐');
const metaJson = localStorage.getItem(api.enMetaKeyOf(vid));
api.ensureEnVariant(vid);
assert(localStorage.getItem(api.enMetaKeyOf(vid)) === metaJson, 'ensureEnVariant 幂等 (二次调用不动)');
assert(api.computeSourceHash(JSON.parse(localStorage.getItem(api.dataKeyOf(vid, 'zh')))) === meta.sourceHash, 'sourceHash 与 zh 内容一致');
localStorage.setItem('cv_active', JSON.stringify({ id: vid, lang: 'en' }));
api.removeEnVariant(vid);
assert(api.loadVersionIndex()[0].langs.join(',') === 'zh', 'removeEnVariant 移除 en');
assert(localStorage.getItem(api.dataKeyOf(vid, 'en')) === null && localStorage.getItem(api.enMetaKeyOf(vid)) === null, 'en 两个键删除');
assert(JSON.parse(localStorage.getItem('cv_active')).lang === 'zh', 'active 指正被删的 en → 退回 zh');

// ---- 12. 头像按版本绑定: 存当前版本键, 同名不同版本互不串 ----
freshStorage();
await api.loadCvData();
await tick();
const v1 = api.loadVersionIndex()[0].id;
api.saveAvatar('data:aaa');
assert(localStorage.getItem('__cv_avatar_' + v1) === 'data:aaa', '头像存版本键');
assert(api.loadAvatar() === 'data:aaa', 'loadAvatar 读当前版本');
api.clearAvatar();
assert(api.loadAvatar() === null, 'clearAvatar 清当前版本');
api.saveAvatar('data:bbb'); // 过渡兼容: 单参调用
assert(localStorage.getItem('__cv_avatar_' + v1) === 'data:bbb', 'saveAvatar(base64) 新签名');

// ---- 13. 导出隔离 (review 测试缺口): exportPayload 只含当前版本当前语言 cvData ----
freshStorage();
await api.loadCvData();
await tick();
const idX = api.loadVersionIndex()[0].id;
api.setCvData({ schemaVersion: '2026-08-19', profile: { name: 'X版', avatar: 'data:image/png;base64,BIG' }, sections: [] });
api.saveCvData();
localStorage.setItem('cv_prefs', JSON.stringify({ uiLang: 'zh', llm: { format: 'openai', apiKey: 'sk-secret' } })); // 偏好+Key 绝不进导出
const idY = api.createVersion('Y版', idX);
await tick(); await tick();
api.ensureEnVariant(idY); // en 槽 + en_meta 也不进导出
api.setCvData({ schemaVersion: '2026-08-19', profile: { name: 'Y中文版' }, sections: [{ type: 'experience', items: [{ company: '乙公司' }] }] });
api.saveCvData();
const payload = api.exportPayload();
const pstr = JSON.stringify(payload);
assert(payload.profile && payload.profile.avatar === '', '导出头像置空');
assert(JSON.stringify(payload) === JSON.stringify({ schemaVersion: '2026-08-19', profile: { name: 'Y中文版', avatar: '' }, sections: [{ type: 'experience', items: [{ company: '乙公司' }] }] }), '导出载荷 = 当前 cvData 去头像, 实际 ' + pstr);
assert(pstr.indexOf('sk-secret') < 0 && pstr.indexOf('X版') < 0 && pstr.indexOf('glossary') < 0 && pstr.indexOf('uiLang') < 0, '导出不含 apiKey/其他版本/en_meta/prefs');

// ---- 14. deleteVersion 连带清理 (review 测试缺口): 备份条目过滤/头像键删除/active 重指 ----
freshStorage();
await api.loadCvData();
await tick();
const idA2 = api.loadVersionIndex()[0].id;
api.setCvData({ schemaVersion: '2026-08-19', profile: { name: '甲' }, sections: [] });
api.saveCvData();
const idB2 = api.createVersion('乙', idA2);
await tick(); await tick();
localStorage.setItem('__cv_avatar_' + idA2, 'data:a');
localStorage.setItem('__cv_avatar_' + idB2, 'data:b');
localStorage.setItem('cv_backups', JSON.stringify([
  { ts: '2026-01-01T00:00:00.000Z', reason: 'auto', versionId: idA2, lang: 'zh', data: { profile: {}, sections: [] } },
  { ts: '2026-01-02T00:00:00.000Z', reason: 'auto', versionId: idB2, lang: 'zh', data: { profile: {}, sections: [] } }
]));
assert(api.getActive().id === idB2, 'createVersion 后 active 是新版本');
assert(api.deleteVersion(idB2) === true, '删 active 版本成功');
const bl2 = api.loadBackups();
assert(bl2.length === 1 && bl2[0].versionId === idA2, '被删版本的备份条目过滤掉');
assert(localStorage.getItem('__cv_avatar_' + idB2) === null && localStorage.getItem('__cv_avatar_' + idA2) === 'data:a', '头像键只删被删版本的');
assert(localStorage.getItem(api.dataKeyOf(idB2, 'zh')) === null, '数据键删除');
assert(api.loadVersionIndex().length === 1 && api.loadVersionIndex()[0].id === idA2, '索引只剩甲');
assert(api.getActive().id === idA2 && api.getActive().lang === 'zh', 'active 重指索引第一个');
assert(api.deleteVersion(idA2) === false, '最后一个版本禁止删');

// ---- 15. ensureEnVariant quota 回滚 (review minor#7): 索引写库在 try 内, catch 清半成品 en 键 ----
let failKey = null;
freshStorage(function (k) { return k === failKey; });
await api.loadCvData();
await tick();
const idQ = api.loadVersionIndex()[0].id;
failKey = 'cv_versions'; // 索引写失败
api.ensureEnVariant(idQ);
assert(api.loadVersionIndex()[0].langs.join(',') === 'zh', '索引写失败 → langs 不含 en');
assert(localStorage.getItem(api.dataKeyOf(idQ, 'en')) === null && localStorage.getItem(api.enMetaKeyOf(idQ)) === null, '索引写失败 → 半成品 en 键已清');
failKey = api.dataKeyOf(idQ, 'en'); // en 数据键写失败
api.ensureEnVariant(idQ);
assert(api.loadVersionIndex()[0].langs.join(',') === 'zh', 'en 键写失败 → 索引不动 (无孤儿)');
assert(localStorage.getItem(api.enMetaKeyOf(idQ)) === null, 'en 键写失败 → meta 未残留');
failKey = null;
api.ensureEnVariant(idQ);
assert(api.loadVersionIndex()[0].langs.join(',') === 'zh,en', '恢复后 ensure 正常');

// ---- 16. __cv_avatar_default 老槽迁移 (review minor#13→task#10) ----
freshStorage();
localStorage.setItem('cv_data', legacy);
localStorage.setItem('__cv_avatar_default', 'data:legacy-default');
api.migrateLegacyToVersions();
assert(localStorage.getItem('__cv_avatar_v_default') === 'data:legacy-default', '__cv_avatar_default 老槽搬进 v_default');
assert(localStorage.getItem('__cv_avatar_default') === null, '老 default 槽删除');

// ---- 17. 迁移态 (a) 孤儿老键 (review#14): 索引在但 idx[0] zh 槽缺失 + cv_data 在 → 补灌进槽位并删老键 ----
freshStorage();
localStorage.setItem('cv_versions', JSON.stringify([{ id: 'v_orphan', name: '孤儿版', langs: ['zh'], created: '', updated: '' }]));
localStorage.setItem('cv_data', legacy);
api.migrateLegacyToVersions();
assert(localStorage.getItem(api.dataKeyOf('v_orphan', 'zh')) === legacy, '孤儿老键补灌进 idx[0] zh 槽位');
assert(localStorage.getItem('cv_data') === null, '补灌成功后老键删除');
// 补灌失败 (quota): 老键保留 + logError 留痕, 下轮重试
let errLog = [];
globalThis.logError = function (k) { errLog.push(k); };
freshStorage(function (k) { return k === api.dataKeyOf('v_orphan2', 'zh'); });
localStorage.setItem('cv_versions', JSON.stringify([{ id: 'v_orphan2', name: 'X', langs: ['zh'], created: '', updated: '' }]));
localStorage.setItem('cv_data', legacy);
api.migrateLegacyToVersions();
assert(localStorage.getItem('cv_data') === legacy, '补灌失败 (quota): 老键原样保留');
assert(localStorage.getItem(api.dataKeyOf('v_orphan2', 'zh')) === null, '补灌失败: 槽位仍空');
assert(errLog.indexOf('migrate-orphan-legacy') >= 0, '补灌失败 logError 留痕');
// 坏 JSON 老键: 不灌不删, 同样留痕
errLog = [];
freshStorage();
localStorage.setItem('cv_versions', JSON.stringify([{ id: 'v_orphan3', name: 'Y', langs: ['zh'], created: '', updated: '' }]));
localStorage.setItem('cv_data', 'broken json{');
api.migrateLegacyToVersions();
assert(localStorage.getItem('cv_data') === 'broken json{', '坏 JSON 老键不灌不删');
assert(localStorage.getItem(api.dataKeyOf('v_orphan3', 'zh')) === null, '坏 JSON: 槽位仍空');
assert(errLog.indexOf('migrate-orphan-legacy') >= 0, '坏 JSON logError 留痕');
globalThis.logError = function () {};

console.log('versions-store self-check OK (76 assertions)');
