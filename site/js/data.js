/* ===========================================================
   CV 简历网页 — 数据加载 / 持久化 / 导入导出 / 多版本存储
   =========================================================== */
// ponytail: cv_data/cv_backup 是老单槽键, 只作迁移源 (migrateLegacyToVersions/migrateLegacyBackup), 迁移成功后删除.
// 读写全走版本槽位: cv_versions 索引 + cv_active 指针 + cv_data_<id>_<lang> (docs/design-versions-storage.md).
const STORAGE_KEY = 'cv_data', AVATAR_PREFIX = '__cv_avatar_', BACKUP_KEY = 'cv_backup';
const VERSIONS_KEY = 'cv_versions', ACTIVE_KEY = 'cv_active', BACKUPS_KEY = 'cv_backups', BACKUP_LIMIT = 5;
// ponytail: 运行时版本戳 — 启动时 app.js 走 alignSchemaVersion fetch fields.json 对齐; FALLBACK 只用于读不到 vendor
// (file:// 直开/离线) 的场景, 升 vendor 时同步改它. const → let: alignSchemaVersion 会覆写.
const FALLBACK_SCHEMA_VERSION = '2026-08-19';
let SCHEMA_VERSION = FALLBACK_SCHEMA_VERSION;
let cvData = null;
// ponytail: data.json 种子缓存 — createVersion(无 sourceId) 是同步函数, 拿不到就退回空骨架 {profile:{},sections:[]}.
let cvSeedData = null;

// ponytail: i18n 守卫 — 页面环境走 t() (界面语言), 测试环境 (只拼 utils+config+data, 无 i18n.js) 回落中文原文.
// 回落路径的插值同样走 split/join (与 tIn 同语义), zh 兜底字面量必须与 I18N.zh 包保持一致.
function _dt(key, zh, vars) {
  if (typeof t === 'function') return t(key, vars);
  if (vars) Object.keys(vars).forEach(function (k) { zh = zh.split('{' + k + '}').join(String(vars[k])); });
  return zh;
}

// ponytail: 渲染期语言缓存失效钩子 (i18n.js contentLang 缓存 cv_active 解析结果, review nit#19) —
// cv_active 的每个写点都要调; 测试环境不加载 i18n.js, typeof 守卫兜底.
function _invalidateLangCache() { if (typeof invalidateLangCache === 'function') invalidateLangCache(); }

// ponytail: v1→v2 迁移 (契约 docs/SCHEMA_V2.md). load/import 时内存迁移, 下次 save 才落盘.
// period 解析失败时 startDate 保原文 (不丢数据, collectWarnings 提示). 幂等: 已是 v2 的键不碰.
const V1_DEGREE_TYPE = { '全日制': 'fulltime', '非全日制': 'parttime', '自考': 'selftaught' };
const V1_JOB_STATUS = { '随时到岗': 'available', '在职-看机会': 'open', '在职-暂不考虑': 'passive', '暂不找工作': 'unavailable' };
function migrateV1toV2(d) {
  if (!d || typeof d !== 'object') return;
  const p = d.profile;
  if (p && typeof p === 'object' && !Array.isArray(p)) {
    if (p.workYears === undefined && p.experience !== undefined) p.workYears = p.experience;
    delete p.experience;
    if (p.nativePlace === undefined && p.location !== undefined) p.nativePlace = p.location;
    delete p.location;
    delete p.timeline;
    if (V1_JOB_STATUS[p.jobStatus]) p.jobStatus = V1_JOB_STATUS[p.jobStatus];
    if (Array.isArray(p.expectJobs)) { if (p.expectJobs.length) p.expectJobs = p.expectJobs[0]; else delete p.expectJobs; }
  }
  (d.sections || []).forEach(function (s) {
    if (!s || !Array.isArray(s.items)) return;
    const isCert = s.type === 'certificate';
    s.items.forEach(function (it) {
      if (!it || typeof it !== 'object' || Array.isArray(it)) return;
      if (typeof it.period === 'string' && it.period.trim()) {
        if (isCert) { it.date = parseDateSingle(it.period) || it.period; }
        else { const dr = parseDateRange(it.period); if (dr) { it.startDate = dr.startDate; if (dr.endDate) it.endDate = dr.endDate; } else it.startDate = it.period; }
      }
      delete it.period;
      if (it.highlights === undefined) { if (it.achievements !== undefined) it.highlights = it.achievements; else if (it.honors !== undefined) it.highlights = it.honors; }
      delete it.achievements; delete it.honors;
      if (it.tags === undefined && it.skillTags !== undefined) it.tags = it.skillTags;
      delete it.skillTags;
      if (V1_DEGREE_TYPE[it.degreeType]) it.degreeType = V1_DEGREE_TYPE[it.degreeType];
    });
  });
}

// ponytail: 空值省略 (schema v2 ⑦) — 数据层只存有值键, ''/null/undefined/[] 递归删除.
// false/0 保留 (有意义值). 编辑器空输入框靠 defaultItem/真值判断, 不靠数据里的空串占位.
// 字符串顺手 trim — 纯空格串当空删 (防误触); 收集/加载/导入三路收尾都过这里, 单点全覆盖.
function stripEmpties(o) {
  if (!o || typeof o !== 'object') return;
  Object.keys(o).forEach(function (k) {
    const v = o[k];
    if (typeof v === 'string') { const t = v.trim(); if (!t) { delete o[k]; return; } if (t !== v) o[k] = t; return; }
    if (v === null || v === undefined || (Array.isArray(v) && !v.length)) { delete o[k]; return; }
    if (!Array.isArray(v) && typeof v === 'object') { stripEmpties(v); if (!Object.keys(v).length) delete o[k]; }
  });
}

// ponytail: 从 cfg.fields 读所有 a:true (数组字段), tok:true 的走 arrTok (顿号/逗号也拆), 其余只按行拆.
// 加新数组字段只需在 fields 加 { a: true }, 不需要再改 normalize 列表.
function arrFieldsOf(cfg) { return (cfg && cfg.fields ? cfg.fields : []).filter(function (f) { return f.a; }); }

// ponytail: select 是/否 字段统一在代码里存 boolean. 表单 select 提交的是 string '是'/'否', 收集时归一为 boolean (不是老数据兼容).
function yesNoToBool(v) { if (typeof v === 'boolean') return v; if (v === '是') return true; if (v === '否') return false; return v; }

function normalizeYesNoFields(d) {
  (d.sections || []).forEach(function (s) {
    if (!SECTION_CONFIG[s.type]) return;
    (s.items || []).forEach(function (it) {
      (SECTION_CONFIG[s.type].fields || []).forEach(function (f) {
        if (f.t === 'select' && Array.isArray(f.options) && f.options.length === 2 && f.options[0] === '是' && f.options[1] === '否') {
          if (it[f.n] !== undefined) it[f.n] = yesNoToBool(it[f.n]);
        }
      });
    });
  });
}

// ponytail: 导入/恢复前校验, 走 SECTION_CONFIG 反查字段类型. 只查结构性错误
// (坏 JSON / 未知 type / 字段类型错), 不查业务合法性 (日期格式等). 返回错误数组, 空 = 通过.
function validateSchema(d) {
  const errs = [];
  if (!d || typeof d !== 'object' || Array.isArray(d)) return ['数据不是对象'];
  if (!d.profile || typeof d.profile !== 'object' || Array.isArray(d.profile)) errs.push('缺少 profile 对象');
  else {
    // ponytail: profile 校验也从声明表反查 — a:true 字段应为数组, select 值须命中选项码 (v2 存码), 复合字段应为对象.
    PROFILE_FIELDS.forEach(function (f) { const v = d.profile[f.n]; if (f.a && v !== undefined && !Array.isArray(v) && typeof v !== 'string') errs.push('profile.' + f.n + ' 应为数组'); else if (f.t === 'select' && f.options && f.options.length && typeof v === 'string' && v && f.options.indexOf(v) < 0) errs.push('profile.' + f.n + ' 值 "' + v + '" 不在选项里'); });
    Object.keys(PROFILE_COMPOSITES).forEach(function (k) {
      const v = d.profile[k]; if (v === undefined) return;
      if (typeof v !== 'object' || v === null || Array.isArray(v)) errs.push('profile.' + k + ' 应为对象');
    });
  }
  if (!Array.isArray(d.sections)) { errs.push('缺少 sections 数组'); return errs; }
  d.sections.forEach(function (s, i) {
    const w = 'sections[' + i + ']';
    if (!s || typeof s !== 'object' || Array.isArray(s)) { errs.push(w + ' 不是对象'); return; }
    const cfg = SECTION_CONFIG[s.type];
    if (!cfg) { errs.push(w + ' 未知 type: ' + s.type); return; }
    if (cfg.contentField === 'content') { if (s.content !== undefined && typeof s.content !== 'string') errs.push(w + '.content 应为字符串'); return; }
    if (!Array.isArray(s.items)) { errs.push(w + '.items 应为数组'); return; }
    s.items.forEach(function (it, j) {
      const w2 = w + '.items[' + j + ']';
      if (cfg.contentField === 'items') { if (typeof it !== 'string') errs.push(w2 + ' 应为字符串'); return; }
      if (!it || typeof it !== 'object' || Array.isArray(it)) { errs.push(w2 + ' 不是对象'); return; }
      (cfg.fields || []).forEach(function (f) {
        const v = it[f.n];
        if (v === undefined || v === null || v === '') return;
        if (f.a && !Array.isArray(v) && typeof v !== 'string') errs.push(w2 + '.' + f.n + ' 应为数组或字符串');
        else if (!f.a && f.t !== 'textarea' && typeof v === 'object') errs.push(w2 + '.' + f.n + ' 应为标量');
        // ponytail: select 是/否字段存 boolean, 只对 string 值查 options.
        else if (f.t === 'select' && f.options && f.options.length && typeof v === 'string' && f.options.indexOf(v) < 0) errs.push(w2 + '.' + f.n + ' 值 "' + v + '" 不在选项里');
      });
    });
  });
  return errs;
}

// ponytail: warning 级校验 — 不拦截导入/加载, 只 toast 提示. 查 startDate/endDate/date 的 YYYY-MM 格式
// (v2 契约; 迁移解析失败的原文会在这里冒头, 不静默吞).
function collectWarnings(d) {
  const warns = [];
  if (d && !d.schemaVersion) warns.push('数据缺少 schemaVersion (当前 ' + SCHEMA_VERSION + '), 未来字段改名时无法按版本提示');
  ((d && d.sections) || []).forEach(function (s, i) {
    ((s && s.items) || []).forEach(function (it, j) {
      if (!it || typeof it !== 'object') return;
      ['startDate', 'endDate', 'date'].forEach(function (k) {
        const v = it[k];
        if (typeof v === 'string' && v.trim() && !DATE_ISO_RE.test(v.trim())) warns.push('sections[' + i + '].items[' + j + '].' + k + '「' + v + '」建议用 YYYY-MM 格式');
      });
    });
  });
  return warns;
}
function toastSchemaWarnings(d) { const w = collectWarnings(d); if (w.length) showToast(w.slice(0, 3).join('；') + (w.length > 3 ? '（共 ' + w.length + ' 处）' : ''), 'info', 6000); }

function normalizeSavedData() {
  migrateV1toV2(cvData); // ponytail: v1 老数据 (localStorage/导入文件) 在内存升级, 幂等.
  (cvData.sections || []).forEach(function (s) {
    if (!s.items) s.items = [];
    // ponytail: title 空即缺省, 不回填默认中文 label (design-i18n-audit §4.2) — 回填会把「没自定义」固化成
    // 「自定义了中文标题」, 英文版默认标题永远出不来. 加载/迁移时把「恰等于默认中文 label」的 title strip 掉视为缺省
    // (幂等; 用户手打同名的边缘情况接受误判, 效果等价). 渲染/编辑器 placeholder 走 defaultModuleTitle 按内容语言出.
    const dLabel = (SECTION_CONFIG[s.type] || {}).label;
    if (typeof s.title === 'string' && (!s.title.trim() || s.title === dLabel)) delete s.title;
    const cfg = SECTION_CONFIG[s.type] || {};
    const arrKeys = arrFieldsOf(cfg);
    (s.items || []).forEach(function (it) {
      arrKeys.forEach(function (f) { if (it[f.n] !== undefined) it[f.n] = (f.tok ? arrTok : arr)(it[f.n]); });
    });
  });
  normalizeYesNoFields(cvData);
  // ponytail: 空值省略收尾 — 归一(可能产出空数组)后统一清. s.title 空串也删 (渲染走 cfg.label 兜底).
  if (cvData.profile) stripEmpties(cvData.profile);
  (cvData.sections || []).forEach(function (s) {
    (s.items || []).forEach(function (it) { if (it && typeof it === 'object') stripEmpties(it); });
  });
}

/* ---- 多版本存储 (design-versions-storage §1) ---- */
function dataKeyOf(id, lang) { return 'cv_data_' + id + '_' + lang; }
function enMetaKeyOf(id) { return dataKeyOf(id, 'en') + '_meta'; }
function loadVersionIndex() { try { const s = localStorage.getItem(VERSIONS_KEY); const a = s ? JSON.parse(s) : []; return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function saveVersionIndex(idx) { localStorage.setItem(VERSIONS_KEY, JSON.stringify(idx)); }
function findVersion(id) { const idx = loadVersionIndex(); for (let i = 0; i < idx.length; i++) { if (idx[i].id === id) return idx[i]; } return null; }

// ponytail: active 指针校验 — id 不在索引 / lang 不在该版本 langs 里都回退 (手改 localStorage / en 变体被删的场景,
// 边界 §7.3/§7.4); 索引空 = 全新用户, 返回 id:null 交给 loadCvData 播种.
function getActive() {
  const idx = loadVersionIndex();
  let a = null;
  try { a = JSON.parse(localStorage.getItem(ACTIVE_KEY) || 'null'); } catch (e) {}
  if (a && a.id) {
    const v = findVersion(a.id);
    if (v) return { id: v.id, lang: (v.langs || []).indexOf(a.lang) >= 0 ? a.lang : 'zh' };
  }
  if (idx.length) return { id: idx[0].id, lang: 'zh' };
  return { id: null, lang: 'zh' };
}
function activeVersionId() { return getActive().id; }
function activeLang() { return getActive().lang; }

// ponytail: id 只用 localStorage 键内, 不展示不导出; 时间戳36进制+4位随机, 撞了再摇一次.
function generateVersionId() {
  const idx = loadVersionIndex();
  let id;
  do { id = 'v_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  while (idx.some(function (v) { return v.id === id; }));
  return id;
}

// ponytail: 版本名规则 (边界 §7.12) — trim 后空拒绝, 重名允许 (索引用 id 区分), 超长截断存.
function normalizeVersionName(name) {
  name = String(name === null || name === undefined ? '' : name).trim();
  if (!name) return null;
  return name.length > 40 ? name.slice(0, 40) : name;
}

// 新建: sourceId 省略 → data.json 种子 (cvSeedData 缓存, 拉不到就空骨架); 给了 → 深拷贝该版本所有语言 + en_meta.
function createVersion(name, sourceId) {
  name = normalizeVersionName(name);
  if (!name) { showToast(_dt('toast.versionNameEmpty', '版本名不能为空'), 'error'); return null; }
  const src = sourceId ? findVersion(sourceId) : null;
  if (sourceId && !src) { showToast(_dt('toast.versionSrcMissing', '源版本不存在'), 'error'); return null; }
  const id = generateVersionId(), now = new Date().toISOString();
  const langs = src ? (src.langs || ['zh']).slice() : ['zh'];
  // ponytail: quota 爆回滚 (边界 §7.1) — 索引最后写, 索引没写 = 没发生; 已写的半成品键逐个删.
  const written = [];
  try {
    langs.forEach(function (lg) {
      const raw = src ? localStorage.getItem(dataKeyOf(sourceId, lg)) : null;
      const k = dataKeyOf(id, lg);
      localStorage.setItem(k, raw || JSON.stringify(cvSeedData || { profile: {}, sections: [] }));
      written.push(k);
    });
    if (src && langs.indexOf('en') >= 0) {
      const m = localStorage.getItem(enMetaKeyOf(sourceId));
      if (m) { localStorage.setItem(enMetaKeyOf(id), m); written.push(enMetaKeyOf(id)); }
    }
    const idx = loadVersionIndex();
    idx.unshift({ id: id, name: name, langs: langs, created: now, updated: now });
    saveVersionIndex(idx);
  } catch (e) {
    written.forEach(function (k) { try { localStorage.removeItem(k); } catch (e2) {} });
    logError('create-version', e);
    showToast(_dt('toast.versionCreateQuota', '存储空间不足，新建版本失败'), 'error', 4000);
    return null;
  }
  setActiveVersion(id, 'zh');
  return id;
}

// 重命名: 只改索引 name + updated, 不碰数据键.
function renameVersion(id, name) {
  name = normalizeVersionName(name);
  if (!name) { showToast(_dt('toast.versionNameEmpty', '版本名不能为空'), 'error'); return false; }
  const idx = loadVersionIndex();
  for (let i = 0; i < idx.length; i++) {
    if (idx[i].id === id) { idx[i].name = name; idx[i].updated = new Date().toISOString(); saveVersionIndex(idx); return true; }
  }
  return false;
}

// 删除: 连带删数据键/头像/备份条目 (边界 §7.5 防孤儿). 最后一个版本禁止删; 删的是 active → 切索引第一个.
function deleteVersion(id) {
  const idx = loadVersionIndex();
  if (idx.length <= 1) { showToast(_dt('toast.versionKeepOne', '至少保留一个版本，不能删除'), 'error'); return false; }
  const v = findVersion(id);
  if (!v) return false;
  if (!confirm(_dt('confirm.deleteVersion', '删除版本「{name}」？该版本的简历数据、头像与相关备份会一并删除，不可恢复。', { name: v.name }))) return false;
  (v.langs || ['zh']).forEach(function (lg) { try { localStorage.removeItem(dataKeyOf(id, lg)); } catch (e) {} });
  try { localStorage.removeItem(enMetaKeyOf(id)); } catch (e) {}
  try { localStorage.removeItem(AVATAR_PREFIX + id); } catch (e) {}
  try { localStorage.setItem(BACKUPS_KEY, JSON.stringify(loadBackups().filter(function (b) { return b.versionId !== id; }))); } catch (e) {}
  saveVersionIndex(idx.filter(function (x) { return x.id !== id; }));
  if (activeVersionId() === id) { const first = loadVersionIndex()[0]; if (first) setActiveVersion(first.id, 'zh'); }
  return true;
}

function duplicateVersion(id) { const v = findVersion(id); if (!v) { showToast(_dt('toast.versionSrcMissing', '源版本不存在'), 'error'); return null; } return createVersion(v.name + _dt('version.copySuffix', ' 副本'), id); }

// 切换: 换指针后重走加载全链路 (加载 → 清 DOM → 渲染 → 重建编辑器), 不 save (不污染目标槽).
function setActiveVersion(id, lang) {
  const v = findVersion(id);
  if (!v) { showToast(_dt('toast.versionMissing', '版本不存在'), 'error'); return; }
  if ((v.langs || []).indexOf(lang) < 0) lang = 'zh';
  localStorage.setItem(ACTIVE_KEY, JSON.stringify({ id: id, lang: lang }));
  _invalidateLangCache();
  loadCvData().then(function () {
    clearImportDom();
    renderCv();
    syncResumeLayout();
    updateStageSize();
    window.scrollTo(0, 0);
    if (!document.getElementById('editorPanel').hidden) buildEditorForm();
    toastSchemaWarnings(cvData);
  });
}

/* ---- en 变体 (存储层只管键, 翻译归翻译层; §1.4) ---- */
// ponytail: zh 是源, en 是派生 — 初值 = 深拷贝 zh (localStorage 字符串拷贝即深拷), 由翻译层逐字段替换. 幂等: 已有 en 直接返回.
function ensureEnVariant(id) {
  const idx = loadVersionIndex();
  for (let i = 0; i < idx.length; i++) {
    if (idx[i].id !== id) continue;
    if ((idx[i].langs || []).indexOf('en') >= 0) return;
    const zh = localStorage.getItem(dataKeyOf(id, 'zh')) || JSON.stringify({ profile: {}, sections: [] });
    const now = new Date().toISOString();
    idx[i].langs = (idx[i].langs || ['zh']).concat(['en']);
    idx[i].updated = now;
    // ponytail: 索引写库也进 quota 保护 (review#7) — en 数据/en_meta/索引三步同一 try, 任何一步抛错
    // catch 里清半成品 en 键 (索引不落盘 = 没发生, 不留「索引说没有 en 但 en 键在」的孤儿).
    // meta 直写 setItem 不走 saveEnMeta (它内部静默 catch, 吞掉 quota 错就走不到回滚).
    try {
      localStorage.setItem(dataKeyOf(id, 'en'), zh);
      localStorage.setItem(enMetaKeyOf(id), JSON.stringify({ sourceHash: computeSourceHash(JSON.parse(zh)), glossary: {}, translatedAt: now }));
      saveVersionIndex(idx);
    } catch (e) {
      try { localStorage.removeItem(dataKeyOf(id, 'en')); } catch (e2) {}
      try { localStorage.removeItem(enMetaKeyOf(id)); } catch (e2) {}
      logError('ensure-en', e);
      showToast(_dt('toast.enCreateQuota', '存储空间不足，英文版创建失败'), 'error', 4000);
      return;
    }
    return;
  }
}

function removeEnVariant(id) {
  const idx = loadVersionIndex();
  for (let i = 0; i < idx.length; i++) {
    if (idx[i].id !== id) continue;
    idx[i].langs = (idx[i].langs || []).filter(function (l) { return l !== 'en'; });
    idx[i].updated = new Date().toISOString();
    saveVersionIndex(idx);
    break;
  }
  try { localStorage.removeItem(dataKeyOf(id, 'en')); localStorage.removeItem(enMetaKeyOf(id)); } catch (e) {}
  // ponytail: 边界 §7.4 — active 正指被删的 en → 主动退回 zh (getActive 也会兜底, 这里把指针本身修干净).
  let act = null;
  try { act = JSON.parse(localStorage.getItem(ACTIVE_KEY) || 'null'); } catch (e) {}
  if (act && act.id === id && act.lang === 'en') {
    try { localStorage.setItem(ACTIVE_KEY, JSON.stringify({ id: id, lang: 'zh' })); _invalidateLangCache(); } catch (e) {}
  }
}

function loadEnMeta(id) { try { const s = localStorage.getItem(enMetaKeyOf(id)); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function saveEnMeta(id, meta) { try { localStorage.setItem(enMetaKeyOf(id), JSON.stringify(meta)); } catch (e) {} }

// ponytail: zh 内容哈希 — 剔除 schemaVersion/头像后 djb2, 只用于「翻译后源变了没」判断, 无安全需求, 不引依赖.
function computeSourceHash(d) {
  const c = JSON.parse(JSON.stringify(d || {}));
  delete c.schemaVersion;
  if (c.profile) delete c.profile.avatar;
  const s = JSON.stringify(c);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return 'djb2-' + h.toString(36);
}

/* ---- 老数据迁移 (§2) ---- */
// ponytail: 幂等三态 — (a) cv_versions 已存在: 直接返回 (含半迁移收尾: 上次写完新键崩在删老键之前);
// (b) cv_data 存在 + cv_versions 不存在: 执行迁移; (c) 都没有: 全新用户, 建空索引, loadCvData 负责播种.
function migrateLegacyToVersions() {
  let idx = null;
  try { idx = JSON.parse(localStorage.getItem(VERSIONS_KEY) || 'null'); } catch (e) {}
  const legacy = localStorage.getItem(STORAGE_KEY);
  if (idx) {
    if (!legacy || !idx[0]) return;
    const zhKey = dataKeyOf(idx[0].id, 'zh');
    // ponytail: 半迁移收尾 — 索引在且 zh 槽已灌, 老键是残留, 直接删.
    if (localStorage.getItem(zhKey)) { localStorage.removeItem(STORAGE_KEY); return; }
    // ponytail: 态(a) 孤儿老键 (review#14) — 索引在但 idx[0] 的 zh 槽缺失且老 cv_data 在: 把老数据补灌进
    // idx[0] 槽位再删老键. 失败 (quota/坏 JSON) 不删老键, logError 留痕, 下次启动重试 (与态(b) 失败回退同约定).
    try {
      JSON.parse(legacy); // 坏 JSON 不灌 (抛错走 catch, 老键原样)
      localStorage.setItem(zhKey, legacy); // 原文搬, 归一交给 normalizeSavedData
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) { logError('migrate-orphan-legacy', e); }
    return;
  }
  if (!legacy) { saveVersionIndex([]); return; }
  // ponytail: 失败回退 — 任何一步抛错都不删 cv_data, 下次启动重试; loadCvData 检测到老键仍在则按旧逻辑直接用.
  try {
    const d = JSON.parse(legacy);
    const id = 'v_default';
    localStorage.setItem(dataKeyOf(id, 'zh'), legacy); // 原文搬, 归一交给 normalizeSavedData.
    const now = new Date().toISOString();
    saveVersionIndex([{ id: id, name: '默认简历', langs: ['zh'], created: now, updated: now }]);
    localStorage.setItem(ACTIVE_KEY, JSON.stringify({ id: id, lang: 'zh' }));
    _invalidateLangCache();
    // 老头像迁移 (§3): 按老 profile.name 找槽搬到版本键, 找不到老槽就静默跳过 (用户本来就没头像, 边界 §7.13).
    if (d && d.profile && d.profile.name) {
      const av = localStorage.getItem(AVATAR_PREFIX + d.profile.name);
      if (av) { localStorage.setItem(AVATAR_PREFIX + id, av); localStorage.removeItem(AVATAR_PREFIX + d.profile.name); }
    }
    // ponytail: 更老的兜底槽 __cv_avatar_default (无版本时代 avatarKey 的空 id 回落) 也搬进 v_default, 不抢占按姓名已搬来的.
    const avd = localStorage.getItem(AVATAR_PREFIX + 'default');
    if (avd) {
      if (!localStorage.getItem(AVATAR_PREFIX + id)) localStorage.setItem(AVATAR_PREFIX + id, avd);
      localStorage.removeItem(AVATAR_PREFIX + 'default');
    }
    migrateLegacyBackup(); // §4
    localStorage.removeItem(STORAGE_KEY); // 全部新键落地成功后才删.
  } catch (e) { logError('migrate-versions', e); /* 回退: 老键原样, 下轮重试 */ }
}

/* ---- 头像: 姓名绑定 → 版本 id 绑定 (§3) ---- */
// ponytail: 收益 — 同一姓名不同版本可有不同头像 (正式/活泼证件照), 改名不再丢头像 (老方案的坑).
function avatarKey() { return AVATAR_PREFIX + (activeVersionId() || 'default'); }
function saveAvatar(base64) { try { localStorage.setItem(avatarKey(), base64); } catch (e) { showToast('头像保存失败，可能超出浏览器存储上限', 'error', 3600); } }
function loadAvatar() { try { return localStorage.getItem(avatarKey()); } catch (e) { return null; } }
function clearAvatar() { try { localStorage.removeItem(avatarKey()); } catch (e) {} }
function resolveAvatarUrl() {
  if (!cvData || !cvData.profile) return '';
  const p = cvData.profile, v = p.avatar || '';
  if (v && !v.startsWith('data:')) return v;
  const local = loadAvatar();
  return local || '';
}

function saveCvData() {
  cvData.schemaVersion = SCHEMA_VERSION;
  const vid = activeVersionId() || 'default', lang = activeLang();
  localStorage.setItem(dataKeyOf(vid, lang), JSON.stringify(cvData));
  // ponytail: en 槽手改闭环 (review major#2 正解) — en 视图保存时与 en_meta 逐字段比对, 用户改过的字段记
  // overrides[源hash] (llm.js recordEnOverrides, 与 buildEnData 的 override 优先消费端对齐), 改回译文自动解除.
  // llm.js 未加载的环境 (老测试只拼 utils+config+data) typeof 守卫跳过.
  if (lang === 'en' && typeof recordEnOverrides === 'function') recordEnOverrides(vid, cvData);
}

/* ---- 备份滚动 (单槽 → 最近 5 份, §4) ---- */
// ponytail: cv_backups 数组新→旧上限 5. 自动快照/导入前/恢复前共用; quota 满时备份丢得起, 主数据丢不起 (静默 catch).
function backupCvData(reason) {
  if (!cvData) return;
  try {
    const list = loadBackups();
    list.unshift({ ts: new Date().toISOString(), reason: reason || 'auto', versionId: activeVersionId(), lang: activeLang(),
                   data: JSON.parse(JSON.stringify(cvData)) }); // ponytail: 深拷贝 — cvData 是活引用, 不拷后面全变.
    while (list.length > BACKUP_LIMIT) list.pop();
    localStorage.setItem(BACKUPS_KEY, JSON.stringify(list));
  } catch (e) {}
}
function loadBackups() { try { const s = localStorage.getItem(BACKUPS_KEY); const a = s ? JSON.parse(s) : []; return Array.isArray(a) ? a : []; } catch (e) { return []; } }
// ponytail: 老 cv_backup 单槽搬进滚动数组, 幂等 (搬完删老键).
function migrateLegacyBackup() {
  try {
    const s = localStorage.getItem(BACKUP_KEY); if (!s) return;
    const b = JSON.parse(s);
    if (b && b.data) {
      const list = loadBackups();
      list.push({ ts: b.ts, reason: b.reason || 'legacy', versionId: 'v_default', lang: 'zh', data: b.data });
      localStorage.setItem(BACKUPS_KEY, JSON.stringify(list.slice(0, BACKUP_LIMIT)));
    }
    localStorage.removeItem(BACKUP_KEY);
  } catch (e) {}
}

// ponytail: zh 字面量是 i18n 缺失环境 (测试) 的兜底, 与 I18N.zh 的 backup.reason.* 保持一致; 权威来源是语言包.
const BACKUP_REASON_LABELS = { auto: '自动快照', import: '导入前', 'pre-restore': '恢复前', 'pre-reset': '重置前', manual: '手动', legacy: '旧版备份' };
function backupReasonLabel(r) { return _dt('backup.reason.' + r, BACKUP_REASON_LABELS[r] || r || 'auto'); }

// ponytail: en 槽「只读派生物」契约 (review major#2 短期方案) — 导入/恢复到 en 槽时 confirm 明示覆盖风险.
function enSlotRiskPrefix() { return activeLang() === 'en' ? _dt('confirm.enDerivedRisk', '注意：当前是英文版槽位 — 英文版由翻译生成，导入/恢复的内容将在下次翻译时被覆盖；专有名词请改术语表。') + '\n' : ''; }

// ponytail: 数据规模摘要 (backlog: 备份 diff 预览) — 模块数·条目数, 备份列表与恢复 confirm 同口径对比.
// 条目数 = 各模块 items 长度之和 (summary 模块的文本行也算条目); text 等无 items 模块计 0.
function dataShapeSummary(d) {
  const secs = (d && d.sections) || [];
  let items = 0;
  secs.forEach(function (s) { if (s && Array.isArray(s.items)) items += s.items.length; });
  return { sections: secs.length, items: items };
}
function dataShapeLabel(d) { const s = dataShapeSummary(d); return _dt('backup.shape', '{n} 模块 · {m} 条目', { n: s.sections, m: s.items }); }

// ponytail: 备份列表 UI — 编辑器底部「恢复备份」点击展开内联列表 (最多 5 行), 再点收起;
// 每行 ts + 原因 + 规模摘要 (N 模块 · M 条目) + 版本名/语言 + 恢复按钮.
function showBackupList() {
  const footer = document.querySelector('.editor-footer');
  if (!footer) return;
  const old = document.getElementById('backupList');
  if (old) { old.remove(); return; }
  const list = loadBackups();
  if (!list.length) { showToast(_dt('toast.noBackup', '没有可用备份'), 'info'); return; }
  // ponytail: 样式已收口 styles.css (.backup-list/.backup-list-row/.backup-list-btn), 这里不再写内联 style.
  const box = cE('div', 'backup-list');
  box.id = 'backupList';
  list.forEach(function (b, i) {
    const v = b.versionId ? findVersion(b.versionId) : null;
    const row = cE('div', 'backup-list-row');
    const label = cE('span', 'backup-list-label');
    label.textContent = (b.ts || '').slice(0, 19).replace('T', ' ') + ' · ' + backupReasonLabel(b.reason) + ' · ' + dataShapeLabel(b.data) + ' · ' + (v ? v.name : _dt('version.deleted', '已删版本')) + (b.lang === 'en' ? ' (EN)' : '');
    const btn = cE('button', 'editor-btn backup-list-btn');
    btn.type = 'button';
    btn.textContent = _dt('version.restore', '恢复');
    btn.addEventListener('click', function () { restoreBackupAt(i); });
    row.appendChild(label);
    row.appendChild(btn);
    box.appendChild(row);
  });
  footer.parentNode.insertBefore(box, footer);
}
// ponytail: 旧名别名 — editor.js 的 restore-backup 按钮仍调 restoreBackup; 语义已从「一把 confirm」改为「展开列表」.
function restoreBackup() { showBackupList(); }

// ponytail: 恢复 = 把备份数据灌进当前 active 版本+语言槽位, 不复活被删版本 (版本生命周期归版本管理管, §4/边界 §7.6).
function restoreBackupAt(i) {
  const list = loadBackups();
  const b = list[i];
  if (!b || !b.data) { showToast(_dt('toast.noBackup', '没有可用备份'), 'info'); return; }
  const d = JSON.parse(JSON.stringify(b.data)); // 深拷贝: migrateV1toV2 原地改, 不污染存储里的备份.
  migrateV1toV2(d); // ponytail: v1 时代的备份先升级再校验 (同 importData 路径).
  const errs = validateSchema(d);
  if (errs.length) { showToast(_dt('toast.backupBad', '备份数据损坏：{msg}', { msg: errs[0] }), 'error', 4000); return; }
  const v = b.versionId ? findVersion(b.versionId) : null;
  const vname = v ? v.name : _dt('version.deleted', '已删版本');
  let msg = _dt('confirm.restoreBackup', '恢复到 {ts} 的备份（{reason}）？当前数据会先备份。', { ts: (b.ts || '').slice(0, 19).replace('T', ' '), reason: backupReasonLabel(b.reason) });
  // ponytail: 恢复 diff 预览 — 当前数据与备份同口径规模对比 (N 模块 · M 条目), 防「恢复错一份」无感知.
  msg = _dt('confirm.restoreBackupShape', '数据规模对比 — 当前：{cur}；备份：{bak}。', { cur: dataShapeLabel(cvData), bak: dataShapeLabel(b.data) }) + '\n' + msg;
  if (b.versionId && b.versionId !== activeVersionId()) msg = _dt('confirm.restoreBackupOther', '该备份属于版本「{name}」，将恢复到当前版本。', { name: vname }) + msg;
  if (!confirm(enSlotRiskPrefix() + msg)) return;
  backupCvData('pre-restore');
  applyImportedData(d);
  showToast(_dt('toast.restored', '已恢复备份'), 'success');
}

// ponytail: 重置语义收窄 — 只删当前版本当前语言的数据键 (索引/其他版本保留), reload 后 loadCvData 重新播种该槽.
function resetActiveLangData() { try { localStorage.removeItem(dataKeyOf(activeVersionId() || 'default', activeLang())); } catch (e) {} location.reload(); }
function resetCvData() { resetActiveLangData(); } // ponytail: 旧名别名防漏改.

/* ---- 加载 (迁移 → 读 active 槽 → 播种) ---- */
function seedFirstVersion() {
  // ponytail: 全新用户 — 播种 data.json 建第一个版本并指向它; 写失败 (quota) 只留内存数据, 不阻塞启动.
  const id = generateVersionId(), now = new Date().toISOString();
  try {
    saveVersionIndex([{ id: id, name: '默认简历', langs: ['zh'], created: now, updated: now }]);
    localStorage.setItem(ACTIVE_KEY, JSON.stringify({ id: id, lang: 'zh' }));
    _invalidateLangCache();
    saveCvData();
  } catch (e) { logError('seed-version', e); }
}
function loadCvData() {
  return new Promise(function (rs) {
    migrateLegacyToVersions(); // ponytail: 任何读取前先迁移 (幂等三态, 失败回退老键).
    const legacy = localStorage.getItem(STORAGE_KEY);
    if (legacy && !loadVersionIndex().length) {
      // ponytail: 迁移失败回退路径 — 老键还在且索引没建起来, 按旧逻辑直接用, 下次启动重试迁移.
      try { cvData = JSON.parse(legacy); normalizeSavedData(); rs(); return; } catch (e) {}
    }
    const act = getActive();
    if (act.id) {
      const st = localStorage.getItem(dataKeyOf(act.id, act.lang));
      if (st) { try { cvData = JSON.parse(st); normalizeSavedData(); rs(); return; } catch (e) {} }
      // 指针有效但槽位空 (手删/半写) → 落到下面播种分支, 种子灌进该槽位 (边界 §7.3).
    }
    fetch('./data.json').then(function (r) { return r.json(); }).then(function (d) {
      cvSeedData = d;
      cvData = JSON.parse(JSON.stringify(d));
      normalizeSavedData();
      if (!act.id) seedFirstVersion(); else saveCvData();
      rs();
    }).catch(function () {
      cvData = { profile: {}, sections: [] };
      normalizeSavedData();
      if (!act.id) seedFirstVersion();
      rs();
    });
  });
}

/* ---- SCHEMA_VERSION 对齐 fields.json (§5) ---- */
// ponytail: 启动时 fetch fields.json 对齐版本戳; fetch 不到 (file:// / 离线) 静默降级到 FALLBACK (边界 §7.8, 不 toast 不阻塞).
// 不一致走响亮报错 (console.error + error toast) 但不中断加载 — 「静默丢字段」就是要根除的事, 降级而非瘫痪.
function alignSchemaVersion() {
  return fetch('./fields.json').then(function (r) { return r.json(); }).then(function (f) {
    if (f && typeof f.version === 'string' && f.version) SCHEMA_VERSION = f.version;
    const dv = cvData && cvData.schemaVersion;
    if (dv && dv !== SCHEMA_VERSION) {
      // ponytail: 边界 §7.9 区分新旧方向 — 数据比 vendor 新 = 部署过旧.
      const msg = dv > SCHEMA_VERSION
        ? '数据 schemaVersion (' + dv + ') 比 fields.json (' + SCHEMA_VERSION + ') 新，站点代码可能过旧，字段映射可能漂移'
        : '数据 schemaVersion (' + dv + ') 与 fields.json (' + SCHEMA_VERSION + ') 不一致，字段映射可能漂移';
      console.error('[schema]', msg);
      showToast(msg, 'error', 8000);
    }
  }).catch(function (e) { console.warn('[schema] fields.json 读取失败，用内嵌版本 ' + FALLBACK_SCHEMA_VERSION, e); });
}

// ponytail: 导出文件名带版本名+语言 (§6) — 版本名只是标签, 剥掉文件名非法字符.
function exportBaseName() {
  const v = findVersion(activeVersionId());
  const n = v ? String(v.name).replace(/[\\/:*?"<>|]/g, '') : '';
  return (n ? n + '_' : '') + 'resume' + (activeLang() === 'en' ? '-en' : '');
}
// ponytail: 导出只序列化当前 cvData — prefs/llm/apiKey、en_meta、其他版本、头像 base64 天然不进导出 (边界 §7.15).
// 载荷构建抽成纯函数 exportPayload — 防回归断言在 test/versions-store.mjs (导出隔离用例).
function exportPayload() { const d = JSON.parse(JSON.stringify(cvData)); if (d.profile) d.profile.avatar = ''; return d; }
function exportJson() { const b = new Blob([JSON.stringify(exportPayload(), null, 2)], { type: 'application/json' }), u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = exportBaseName() + '.json'; a.click(); URL.revokeObjectURL(u); }
function exportMarkdown() { const md = buildMarkdown(cvData), b = new Blob([md], { type: 'text/markdown;charset=utf-8' }), u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = exportBaseName() + '.md'; a.click(); URL.revokeObjectURL(u); showToast('Markdown 已导出', 'success'); }

// ponytail: 导入前清空所有 data-render 元素的旧值, 让 renderCv 写入新值不被残留 textContent 盖过.
// INPUT/TEXTAREA/BUTTON/A 跳过 (表单有用户输入, button/a 有 copy/href 副作用).
function clearImportDom() {
  document.querySelectorAll('[data-render]').forEach(function (el) {
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'BUTTON' || el.tagName === 'A') return;
    el.textContent = '';
    el.classList.remove('is-empty');
  });
  const rs = document.getElementById('resumeSource');
  if (rs) {
    const hd = rs.querySelector('.resume-header');
    rs.replaceChildren();
    if (hd) rs.appendChild(hd);
  }
  const hr = document.getElementById('headerRow'); if (hr) hr.replaceChildren();
}

// ponytail: 导入/恢复备份共用的应用路径 — 归一 → 清 DOM → 存 → 渲染 → 滚顶 → 重建编辑器.
function applyImportedData(d) {
  cvData = d;
  normalizeSavedData();
  clearImportDom();
  saveCvData();
  renderCv();
  syncResumeLayout();
  updateStageSize();
  window.scrollTo(0, 0);
  if (!document.getElementById('editorPanel').hidden) buildEditorForm();
  toastSchemaWarnings(d);
}

function importData(file) {
  const r = new FileReader();
  r.onload = function (e) {
    try {
      let d, mdWarnings = null;
      if (file.name.toLowerCase().endsWith('.md')) { d = parseMarkdown(e.target.result); mdWarnings = takeMarkdownImportWarnings(); }
      else d = JSON.parse(e.target.result);
      migrateV1toV2(d); // ponytail: v1 导入文件先升级再校验 (expectJobs 数组/period 等老形状在这是合法的).
      const errs = validateSchema(d);
      if (errs.length) { showToast('导入失败：' + errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处）' : ''), 'error', 6000); return; }
      if (!confirm(enSlotRiskPrefix() + '导入将覆盖当前简历（当前数据会自动备份，可在编辑器底部「恢复备份」找回）。继续？')) return;
      backupCvData('import');
      // ponytail: 外部文件的 avatar 可能是别人简历的 base64, 清掉防泄露; 头像走本地 AVATAR_PREFIX 槽位.
      if (d.profile) d.profile.avatar = '';
      resetAvatarCrop(); // ponytail: 导入后头像是别人的, 旧裁剪无意义.
      applyImportedData(d);
      showToast('导入成功', 'success');
      // ponytail: md 导入 warning 聚合一处 toast — 上限 3 条全文, 其余只报计数, 防老简历逐条轰炸.
      if (mdWarnings && mdWarnings.length) showToast('部分 Markdown 内容需检查：' + mdWarnings.slice(0, 3).join('；') + (mdWarnings.length > 3 ? '（共 ' + mdWarnings.length + ' 处）' : ''), 'info', 6000);
    } catch (err) {
      logError('import', err);
      showToast('导入失败：' + err.message, 'error', 3600);
    }
  };
  r.readAsText(file);
}
