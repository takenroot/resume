// 备份滚动自检 — 单槽 cv_backup → cv_backups 滚动数组 (最近 5 份新→旧, 含 ts/reason/versionId/lang) + restoreBackupAt (契约 docs/design-versions-storage.md §4).
// node test/backup-rolling.mjs 直接跑. localStorage/DOM 内存 stub, readFileSync + new Function 加载模式.
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'js');
const src = ['utils.js', 'config.js', 'data.js'].map(function (f) { return readFileSync(join(root, f), 'utf8'); }).join('\n');
const api = new Function(src + '; return { backupCvData: backupCvData, loadBackups: loadBackups, migrateLegacyBackup: migrateLegacyBackup, restoreBackupAt: restoreBackupAt, dataKeyOf: dataKeyOf, dataShapeSummary: dataShapeSummary, dataShapeLabel: dataShapeLabel, setCvData: function (d) { cvData = d; }, getCvData: function () { return cvData; } };')();

function assert(cond, msg) { if (!cond) { console.error('FAIL: ' + msg); process.exit(1); } }

function freshStorage() {
  const m = new Map();
  const st = {
    getItem: function (k) { return m.has(k) ? m.get(k) : null; },
    setItem: function (k, v) { m.set(k, String(v)); },
    removeItem: function (k) { m.delete(k); },
    _map: m
  };
  globalThis.localStorage = st;
  return st;
}
globalThis.showToast = function () {};
globalThis.logError = function () {};
globalThis.alert = function () {};
let confirmAnswer = true, confirmMsg = '';
globalThis.confirm = function (m) { confirmMsg = m; return confirmAnswer; };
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

function seedActive() {
  localStorage.setItem('cv_versions', JSON.stringify([{ id: 'v_a', name: '甲版本', langs: ['zh'], created: '', updated: '' }]));
  localStorage.setItem('cv_active', JSON.stringify({ id: 'v_a', lang: 'zh' }));
}

// ---- 1. 滚动上限 5 + 新→旧 + 条目结构 ----
freshStorage(); seedActive();
for (let i = 0; i < 7; i++) { api.setCvData({ schemaVersion: '2026-08-19', profile: { name: '第' + i + '版' }, sections: [] }); api.backupCvData(i % 2 ? 'import' : 'auto'); }
let list = api.loadBackups();
assert(list.length === 5, '滚动备份裁到 5 份');
assert(list[0].data.profile.name === '第6版' && list[4].data.profile.name === '第2版', '新→旧顺序, 最老的被裁');
assert(list[0].versionId === 'v_a' && list[0].lang === 'zh' && typeof list[0].ts === 'string' && list[0].reason, '条目含 ts/reason/versionId/lang');
assert(list[0].reason === 'auto' && list[1].reason === 'import', 'reason 按次记录');

// ---- 2. 深拷贝: 备份后改 cvData 不污染已存备份 ----
freshStorage(); seedActive();
api.setCvData({ profile: { name: '改前' }, sections: [] });
api.backupCvData('manual');
api.getCvData().profile.name = '改后';
assert(api.loadBackups()[0].data.profile.name === '改前', '备份是深拷贝, 活引用改动不串');

// ---- 3. cvData 为 null 时不备份 ----
freshStorage(); seedActive();
api.setCvData(null);
api.backupCvData('auto');
assert(api.loadBackups().length === 0, 'cvData null → 不备份');

// ---- 4. 老 cv_backup 单槽迁移进滚动数组, 幂等 (搬完删老键) ----
freshStorage(); seedActive();
localStorage.setItem('cv_backup', JSON.stringify({ ts: '2026-01-01T00:00:00.000Z', reason: 'auto', data: { profile: { name: '老备份' }, sections: [] } }));
api.migrateLegacyBackup();
list = api.loadBackups();
assert(list.length === 1 && list[0].data.profile.name === '老备份' && list[0].versionId === 'v_default' && list[0].ts === '2026-01-01T00:00:00.000Z', '老备份搬进滚动数组');
assert(localStorage.getItem('cv_backup') === null, '老备份键删除');
api.migrateLegacyBackup();
assert(api.loadBackups().length === 1, '老备份迁移幂等 (不重复)');
// 未满员: 老备份 push 到最旧端; 满员: 数组仍裁到 5 (老备份让位给更新的快照)
for (let i = 0; i < 3; i++) { api.setCvData({ profile: { name: 'x' + i }, sections: [] }); api.backupCvData('auto'); }
localStorage.setItem('cv_backup', JSON.stringify({ ts: '2025-12-31T00:00:00.000Z', data: { profile: { name: '又一个老备份' }, sections: [] } }));
api.migrateLegacyBackup();
assert(api.loadBackups().length === 5 && api.loadBackups()[4].data.profile.name === '又一个老备份', '未满员时老备份 push 到最旧端');
for (let i = 0; i < 5; i++) { api.setCvData({ profile: { name: 'y' + i }, sections: [] }); api.backupCvData('auto'); }
assert(api.loadBackups().length === 5, '满员后数组仍裁到 5');

// ---- 5. restoreBackupAt: 确认 → 先 pre-restore 备份 → 灌进当前槽位 ----
freshStorage(); seedActive();
api.setCvData({ schemaVersion: '2026-08-19', profile: { name: '当前' }, sections: [] });
api.backupCvData('auto'); // list[0] = 当前
api.setCvData({ schemaVersion: '2026-08-19', profile: { name: '改坏了' }, sections: [] });
confirmAnswer = true;
api.restoreBackupAt(0);
assert(api.getCvData().profile.name === '当前', '恢复到备份内容');
list = api.loadBackups();
assert(list[0].reason === 'pre-restore' && list[0].data.profile.name === '改坏了', '恢复前自动备份当前数据');
assert(JSON.parse(localStorage.getItem(api.dataKeyOf('v_a', 'zh'))).profile.name === '当前', '恢复落到当前 active 槽位');

// ---- 6. 取消确认 → 不动 ----
freshStorage(); seedActive();
api.setCvData({ profile: { name: '备份内容' }, sections: [] });
api.backupCvData('auto');
api.setCvData({ profile: { name: '当前数据' }, sections: [] });
confirmAnswer = false;
api.restoreBackupAt(0);
assert(api.getCvData().profile.name === '当前数据', 'confirm 取消 → 不恢复');
assert(api.loadBackups().length === 1, 'confirm 取消 → 不产生 pre-restore 备份');

// ---- 7. 跨版本备份: confirm 文案明示归属 ----
freshStorage(); seedActive();
localStorage.setItem('cv_versions', JSON.stringify([{ id: 'v_a', name: '甲版本', langs: ['zh'], created: '', updated: '' }, { id: 'v_b', name: '乙版本', langs: ['zh'], created: '', updated: '' }]));
localStorage.setItem('cv_backups', JSON.stringify([{ ts: '2026-02-01T00:00:00.000Z', reason: 'auto', versionId: 'v_b', lang: 'zh', data: { schemaVersion: '2026-08-19', profile: { name: '乙的备份' }, sections: [] } }]));
api.setCvData({ schemaVersion: '2026-08-19', profile: { name: '甲当前' }, sections: [] });
confirmAnswer = true; confirmMsg = '';
api.restoreBackupAt(0);
assert(confirmMsg.indexOf('该备份属于版本「乙版本」，将恢复到当前版本') === 0, '跨版本恢复 confirm 明示归属');
assert(api.getCvData().profile.name === '乙的备份', '跨版本备份灌进当前槽位 (不复活别的版本)');

// ---- 7b. 恢复 diff 预览 (backlog): dataShapeSummary 口径 + confirm 文案含当前/备份规模对比 ----
const sh = api.dataShapeSummary({ profile: {}, sections: [{ type: 'experience', items: [{}, {}] }, { type: 'summary', items: ['a'] }, { type: 'text', content: 'x' }] });
assert(sh.sections === 3 && sh.items === 3, '规模口径: 模块 3 (含无 items 的 text), 条目 3 (summary 文本行算条目), 实际 ' + JSON.stringify(sh));
assert(api.dataShapeSummary(null).sections === 0 && api.dataShapeSummary({}).items === 0, '空数据不炸');
assert(api.dataShapeLabel({ sections: [{ items: [{}] }] }) === '1 模块 · 1 条目', 'zh 摘要文案 (测试环境 _dt 兜底), 实际 ' + api.dataShapeLabel({ sections: [{ items: [{}] }] }));
freshStorage(); seedActive();
api.setCvData({ schemaVersion: '2026-08-19', profile: { name: '当前' }, sections: [{ type: 'experience', items: [{}] }] });
localStorage.setItem('cv_backups', JSON.stringify([{ ts: '2026-02-01T00:00:00.000Z', reason: 'auto', versionId: 'v_a', lang: 'zh', data: { schemaVersion: '2026-08-19', profile: { name: '备份' }, sections: [{ type: 'experience', items: [{}, {}] }, { type: 'skills', items: [{}] }] } }]));
confirmAnswer = true; confirmMsg = '';
api.restoreBackupAt(0);
assert(confirmMsg.indexOf('当前：1 模块 · 1 条目') >= 0 && confirmMsg.indexOf('备份：2 模块 · 3 条目') >= 0, 'confirm 含当前→备份规模对比, 实际 ' + confirmMsg);

// ---- 8. 空列表/坏索引 → 提示不炸 ----
freshStorage(); seedActive();
api.setCvData({ profile: { name: '不动它' }, sections: [] });
confirmAnswer = true;
api.restoreBackupAt(0);
assert(api.getCvData().profile.name === '不动它', '空备份列表 restoreBackupAt 无操作');

console.log('backup-rolling self-check OK (20 assertions)');
