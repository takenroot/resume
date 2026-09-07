# 多版本存储与数据层设计 (design-versions-storage)

> 范围: data.js / prefs.js / app.js 的存储与数据层改造。可照抄实现。
> 前置阅读: docs/SCHEMA_V2.md (schema v2 契约), 本文件不改 schema 本身, 只改「数据放哪、怎么迁移」。

## 0. 存储键总览 (改动后)

| 键 | 内容 | 层 |
|---|---|---|
| `cv_versions` | 版本索引 `[{id,name,langs,created,updated}]` | 数据 (索引) |
| `cv_active` | `{id, lang}` 当前版本+语言 | 数据 (指针) |
| `cv_data_<id>_zh` | 某版本中文简历 (schema v2 载荷, 同现 cv_data 形状) | 数据 |
| `cv_data_<id>_en` | 某版本英文变体 (同形状) | 数据 |
| `cv_data_<id>_en_meta` | 翻译元数据 `{sourceHash,glossary,translatedAt,model}` | 数据 (派生) |
| `cv_backups` | 滚动备份数组 (最近 5 份, 新→旧) | 数据 (备份) |
| `__cv_avatar_<id>` | 头像 base64, 按版本 id 绑定 | 数据 (附件) |
| `cv_prefs` | 视图/UI 偏好, 新增 `uiLang`/`llm`/`defaultTheme` 相关键 | 偏好 |
| ~~`cv_data`~~ / ~~`cv_backup`~~ | 老键, 迁移成功后删除 | — |

铁律沿用: 数据键永不进 cv_prefs, 偏好永不进导出; 空值省略照旧由 stripEmpties 收尾。
BYOK 配置 (`cv_prefs.llm = {endpoint, apiKey, model, format}`) 与界面语言 (`cv_prefs.uiLang`) 都是偏好, 存 cv_prefs, 永不进 cvData/导出 — 本文件只在 §7 登记, 详细 UI 归编辑器任务。

## 1. 版本存储

### 1.1 确切结构

```js
// cv_versions — 版本索引 (数组即顺序, UI 按此列出)
[{ id: 'v_m8k3x2a4f9', name: 'Java开发', langs: ['zh', 'en'], created: '2026-…', updated: '2026-…' }]

// cv_active — 当前指针. lang 只能是该版本 langs 里存在的值.
{ id: 'v_m8k3x2a4f9', lang: 'zh' }

// cv_data_<id>_zh / cv_data_<id>_en — 与现 cv_data 完全同形 (schema v2: {schemaVersion, profile, sections})
// ponytail: zh 是源, en 是派生. langs[0] 恒为 'zh'; en 存在与否看 langs 里有没有 'en'.

// cv_data_<id>_en_meta — 只在 en 变体存在时出现
{
  sourceHash: 'sha1-…',        // 翻译时 zh 内容的哈希, 判断源是否已改 (§6 computeSourceHash)
  glossary: { '关键词': 'Keyword' }, // 术语表, 用户锁定的人名/公司/技术词翻译
  translatedAt: '2026-…',
  model: 'gpt-4o-mini'         // 当时用的模型, 排查用
}
```

### 1.2 version id 生成规则

```js
// ponytail: id 只用 localStorage 键内, 不展示不导出; 时间戳36进制+4位随机, 撞了再摇一次.
function generateVersionId() {
  const idx = loadVersionIndex();
  let id;
  do { id = 'v_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  while (idx.some(function (v) { return v.id === id; }));
  return id;
}
```

### 1.3 版本操作语义

| 操作 | 语义 |
|---|---|
| 新建 `createVersion(name, sourceId?)` | sourceId 省略 → 从 `site/data.json` 种子深拷贝 (拉不到就 `{profile:{},sections:[]}`); sourceId 给了 → 深拷贝该版本 **所有语言** 的数据 + en_meta。写 `cv_data_<newid>_zh` 等 → 索引 unshift → 切换为 active。name 空/纯空格 → toast 拒绝。 |
| 重命名 `renameVersion(id, name)` | 只改索引 name + updated; 不碰数据键。trim 后为空拒绝; 重名允许 (索引用 id 区分, 名字只是标签)。 |
| 删除 `deleteVersion(id)` | confirm 后: 删 `cv_data_<id>_zh/en/en_meta` + `__cv_avatar_<id>` + 该版本的备份条目 (`cv_backups` 里 versionId===id 的) → 索引移除。**最后一个版本禁止删** (toast 拒绝)。删的是 active → setActiveVersion(索引第一个, 'zh') 并重渲染。 |
| 复制 `duplicateVersion(id)` | = `createVersion(name + ' 副本', id)`。 |
| 切换 `setActiveVersion(id, lang)` | 校验 id 在索引、lang 在 `langs` → 写 cv_active → 重新 `loadCvData()` 全链路 (cvData 换指针 → normalize → 渲染 → 重建编辑器)。 |

### 1.4 en 变体派生语义 (存储层只管键)

- `ensureEnVariant(id)`: 索引 `langs` push 'en' + 写 `cv_data_<id>_en` (初值 = 深拷贝 zh, 由翻译层逐字段替换) + 写 en_meta。幂等: 已有 'en' 直接返回。
- 删除 en 变体: langs 移除 'en' + 删两个 en 键; 若 active 正指 en → 退回 {id, 'zh'}。
- sourceHash 与当前 zh 哈希不一致 → 翻译层提示「源已改」, 存储层不拦。

## 2. 老数据迁移 (cv_data 单槽 → 默认版本)

时机: `loadCvData()` 开头, 在任何读取前跑 `migrateLegacyToVersions()`。

```js
// ponytail: 幂等三态 — (a) cv_versions 已存在: 直接返回 (含半迁移收尾);
// (b) cv_data 存在 + cv_versions 不存在: 执行迁移;
// (c) 都没有: 全新用户, 建空索引, 由 loadCvData 走 data.json 种子建第一个版本.
function migrateLegacyToVersions() {
  let idx = null;
  try { idx = JSON.parse(localStorage.getItem('cv_versions') || 'null'); } catch (e) {}
  const legacy = localStorage.getItem('cv_data');
  if (idx) { // 半迁移收尾: 上次迁移写完新键但崩在删老键之前
    if (legacy && idx[0] && localStorage.getItem(dataKeyOf(idx[0].id, 'zh'))) localStorage.removeItem('cv_data');
    return;
  }
  if (!legacy) { saveVersionIndex([]); return; } // 全新: 空索引, loadCvData 负责播种
  // ponytail: 失败回退 — 任何一步抛错都不删 cv_data, 下次启动重试; loadCvData 检测到老键仍在则按旧逻辑直接用.
  try {
    const d = JSON.parse(legacy);
    const id = 'v_default';
    localStorage.setItem(dataKeyOf(id, 'zh'), legacy); // 原文搬, 归一交给 normalizeSavedData
    saveVersionIndex([{ id: id, name: '默认简历', langs: ['zh'], created: new Date().toISOString(), updated: new Date().toISOString() }]);
    localStorage.setItem('cv_active', JSON.stringify({ id: id, lang: 'zh' }));
    // 老头像迁移: 按老 profile.name 找槽, 搬到版本键 (§3)
    if (d && d.profile && d.profile.name) {
      const av = localStorage.getItem(AVATAR_PREFIX + d.profile.name);
      if (av) { localStorage.setItem(AVATAR_PREFIX + id, av); localStorage.removeItem(AVATAR_PREFIX + d.profile.name); }
    }
    migrateLegacyBackup(); // §4
    localStorage.removeItem('cv_data'); // 全部新键落地成功后才删
  } catch (e) { logError('migrate-versions', e); /* 回退: 老键原样, 下轮重试 */ }
}
```

无感点: 用户看到的数据/头像/备份原样, 只是换了键名; loadCvData 之后只认版本键。

## 3. 头像: 姓名绑定 → 版本 id 绑定

- `avatarKey()` 不再收 name, 内部读 active 版本 id: `AVATAR_PREFIX + activeVersionId()`。
- `saveAvatar(base64)` / `loadAvatar()` / `clearAvatar()` 全部去掉 name 形参, 调用点 (editor.js 上传/清除, data.js resolveAvatarUrl) 同步改 — 编辑器侧改动在编辑器任务里, 本设计只定签名。
- 迁移: 见 §2 (老 `__cv_avatar_<姓名>` → `__cv_avatar_v_default`, 搬完删老键)。找不到老槽就静默跳过 (用户本来就没头像)。
- `resolveAvatarUrl()` 逻辑不变, 只把 `loadAvatar(p.name)` 换成 `loadAvatar()`。
- 语义变化要写 ponytail: **同一姓名不同版本可有不同头像** (正式/活泼证件照), 这是改绑定键的收益; 改名不再丢头像 (老方案的坑)。

## 4. 备份滚动 (单槽 → 最近 5 份)

### 4.1 结构

```js
// cv_backups — 数组, 新→旧, 上限 5. 每条:
{ ts: '2026-…', reason: 'auto'|'import'|'pre-restore'|'manual'|…, versionId: 'v_…', lang: 'zh', data: {…} }
```

```js
function backupCvData(reason) {
  if (!cvData) return;
  try {
    const list = loadBackups();
    list.unshift({ ts: new Date().toISOString(), reason: reason || 'auto',
                   versionId: activeVersionId(), lang: activeLang(),
                   data: JSON.parse(JSON.stringify(cvData)) }); // ponytail: 深拷贝 — cvData 是活引用, 不拷后面全变
    while (list.length > 5) list.pop();
    localStorage.setItem(BACKUPS_KEY, JSON.stringify(list));
  } catch (e) {} // 静默: quota 满时备份丢得起, 主数据丢不起
}
function loadBackups() { try { const s = localStorage.getItem(BACKUPS_KEY); const a = s ? JSON.parse(s) : []; return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function migrateLegacyBackup() { // ponytail: 老 cv_backup 单槽搬进滚动数组, 幂等 (搬完删老键)
  try { const s = localStorage.getItem('cv_backup'); if (!s) return;
    const b = JSON.parse(s); if (b && b.data) { const list = loadBackups(); list.push({ ts: b.ts, reason: b.reason || 'legacy', versionId: 'v_default', lang: 'zh', data: b.data }); localStorage.setItem(BACKUPS_KEY, JSON.stringify(list.slice(0, 5))); }
    localStorage.removeItem('cv_backup'); } catch (e) {}
}
```

- 自动快照 (app.js startAutoSnapshot) 与手动/导入前备份共用同一数组: 判重改为 `list[0] && JSON.stringify(list[0].data) === JSON.stringify(cvData)` 就跳过。
- **restoreBackup UI 语义**: 不再一把 confirm, 改为编辑器底部「恢复备份」点击后展开一个内联列表 (最多 5 行): 每行显示 `ts.slice(0,19).replace('T',' ')` + reason 中文映射 + 版本名 (索引里查, 查不到显示「已删版本」) + 「恢复」按钮。点恢复 → `restoreBackupAt(i)`: migrateV1toV2 → validateSchema → confirm → 先 `backupCvData('pre-restore')` → applyImportedData。
  - 备份属于别的版本: confirm 文案明示「该备份属于版本 X, 将恢复到当前版本」。
  - ponytail: 恢复=把备份数据灌进 **当前 active 版本+语言** 槽位, 不复活被删版本 (版本生命周期归版本管理管)。

## 5. SCHEMA_VERSION 对齐 fields.json

```js
// ponytail: 运行时版本戳 — 启动时 fetch fields.json 对齐; fetch 不到 (file:// / 离线) 降级到内嵌兜底,
// 兜底值只用于「读不到 vendor」场景, 注释要求升 vendor 时同步改它 (比手写唯一来源强: 正常路径永远走 fetch).
const FALLBACK_SCHEMA_VERSION = '2026-08-19';
let SCHEMA_VERSION = FALLBACK_SCHEMA_VERSION; // const → let

function alignSchemaVersion() { // 返回 Promise, 启动链 .then 里跑, 永不 reject
  return fetch('./fields.json').then(function (r) { return r.json(); }).then(function (f) {
    if (f && typeof f.version === 'string' && f.version) SCHEMA_VERSION = f.version;
    const dv = cvData && cvData.schemaVersion;
    if (dv && dv !== SCHEMA_VERSION) {
      // ponytail: 响亮但不拦 — 版本错位只影响「未来按版本迁移/提示」能力, 当前归一逻辑幂等可跑.
      // console.error 留痕 + toast 告知, 数据照常用.
      const msg = '数据 schemaVersion (' + dv + ') 与 fields.json (' + SCHEMA_VERSION + ') 不一致, 字段映射可能漂移';
      console.error('[schema]', msg); showToast(msg, 'error', 8000);
    }
  }).catch(function (e) { console.warn('[schema] fields.json 读取失败, 用内嵌版本 ' + FALLBACK_SCHEMA_VERSION, e); });
}
```

- 调用时机: app.js 启动链 `loadCvData().then(function(){ return alignSchemaVersion(); }).then(…原有渲染 init…)`。saveCvData 写 `cvData.schemaVersion = SCHEMA_VERSION` (运行时值), 语义不变。
- collectWarnings 里「缺少 schemaVersion」提示文案引用运行时 SCHEMA_VERSION, 不用改。
- 决策: 不一致走 **响亮报错** (console.error + error toast) 而不是静默 warning — ROADMAP 说的「静默丢字段」就是要根除的事; 但不中断加载 (降级而非瘫痪)。

## 6. data.js 函数签名变更清单

### 改签名 / 改实现

| 函数 | 变更 |
|---|---|
| `avatarKey()` | `avatarKey(name)` → `avatarKey()` (内部取 active id) |
| `saveAvatar(base64)` / `loadAvatar()` / `clearAvatar()` | 去掉 name 形参 |
| `resolveAvatarUrl()` | 内部 `loadAvatar(p.name)` → `loadAvatar()`, 签名不变 |
| `saveCvData()` | 签名不变; 写 `dataKeyOf(activeVersionId(), activeLang())` 而非 STORAGE_KEY |
| `backupCvData(reason)` | 签名不变; 滚动数组 (§4) |
| `loadBackup()` → `loadBackups()` | 改名+返回数组; 旧名删除, 调用点 (app.js 判重 / restoreBackup) 同步改 |
| `restoreBackup()` → `restoreBackupAt(i)` + `showBackupList()` | 拆成「列 UI」和「按索引恢复」两个; restoreBackupAt 内部 = 老 restoreBackup 主体 |
| `loadCvData()` | 签名不变 (Promise); 开头跑 migrateLegacyToVersions(); 之后: 索引空→fetch data.json 播种建首版本; 索引非空→读 cv_active 指向的版本键, 读不到 (指针坏) 回退索引第一个 |
| `resetCvData()` | 语义收窄: 只删 **当前版本当前语言** 的数据键 (索引保留), 改名 `resetActiveLangData()` 更诚实 — 保留旧名作别名防漏改 |
| `importData(file)` | 签名不变; 导入灌进当前 active 槽位 (语义: 覆盖当前版本的当前语言) |
| `exportJson()` / `exportMarkdown()` | 签名不变; 导出当前 active 数据, 文件名带版本名: `<版本名>_resume(-en).json` |

### 新增

```js
function dataKeyOf(id, lang)        // 'cv_data_' + id + '_' + lang
function enMetaKeyOf(id)            // dataKeyOf(id,'en') + '_meta'
function loadVersionIndex()         // -> [{id,name,langs,created,updated}], 坏 JSON 返回 []
function saveVersionIndex(idx)
function getActive()                // -> {id,lang}, cv_active 坏/缺失时回退索引第一项+'zh'
function activeVersionId() / activeLang()
function setActiveVersion(id, lang) // 写 cv_active + 触发 loadCvData 全链路
function createVersion(name, sourceId) / renameVersion(id,name) / deleteVersion(id) / duplicateVersion(id)
function ensureEnVariant(id) / removeEnVariant(id)
function loadEnMeta(id) / saveEnMeta(id, meta)
function generateVersionId()
function migrateLegacyToVersions() / migrateLegacyBackup()
function alignSchemaVersion()       // Promise, §5
function computeSourceHash(d)       // zh 内容哈希: JSON.stringify(剔除 schemaVersion/avatar 后) 的简单 hash
                                    // (djb2/FNV 手写 20 行内, 不引依赖; 只用于「变了没」判断, 无安全需求)
```

### app.js 变更

- `startAutoSnapshot()`: 判重改 `loadBackups()[0]` (§4), 其余不变。
- 启动链: `loadCvData().then(alignSchemaVersion).then(function(){ loadPrefs(); renderCv(); init(); startAutoSnapshot(); toastSchemaWarnings(cvData); })`。
- `logError` / cv_errors: 不动。

### prefs.js 变更 (顺带技术债 d)

- `const DEFAULT_THEME = 'modern';` 显式化, `FIRST_THEME` 仅作 DEFAULT_THEME 不在 THEMES 里时的兜底: `THEMES[DEFAULT_THEME] ? DEFAULT_THEME : Object.keys(THEMES)[0]`。loadPrefs/applyPrefs 的 fallback 全改走这个。
- 新偏好键 (loadPrefs 归一): `uiLang` ('zh'|'en', 默认 'zh'), `llm` ({endpoint,apiKey,model,format:'openai'|'claude'}, 默认 null)。**存 cv_prefs, 不进导出** — apiKey 属用户本地秘密, 导出 JSON 绝不包含 (exportJson 只序列化 cvData, 天然隔离, 设计文档注明防回归)。

## 7. 边界情况清单

1. **quota 爆**: createVersion/duplicateVersion 深拷贝写新键时 setItem 抛错 → try/catch, toast「存储空间不足」+ 已写的半成品键逐个回滚删除 (索引最后写, 索引没写=没发生)。
2. **半迁移态**: cv_versions 有了但 cv_data 没删 → §2 幂等收尾; 反过来 cv_data_v_default_zh 写了但索引没写 → 下次启动老键仍在, 整体重跑 (写同键幂等)。
3. **cv_active 指向被删/不存在的 id** (手改 localStorage) → getActive 回退索引第一项; 索引也空 → 当全新用户播种。
4. **active lang 不在该版本 langs 里** (en 变体被删但 active 还指 en) → getActive 回退 'zh'; removeEnVariant 主动修正 active。
5. **删最后一个版本** → 拒绝; 删 active 版本 → 切索引第一项再重渲染; 删版本连带删头像与备份条目 (防孤儿)。
6. **恢复其他版本/语言的备份** → confirm 明示归属; 恢复目标是当前 active 槽位。
7. **滚动备份 5 份全满 + auto 判重**: 只跟 list[0] 比; 用户来回改 A→B→A 会产生重复快照 — 接受 (5 份上限就是防无限, 重复无害)。
8. **fields.json fetch 失败** (file:// 直开 / 离线 / vendor 文件缺失) → FALLBACK + console.warn, 不 toast (正常场景, 不骚扰)。
9. **数据 schemaVersion 比 fields.json 还新** (降级部署) → 同样响亮报错, 文案区分新旧方向。
10. **en_meta.sourceHash 过期** (zh 改了 en 没重译) → 翻译层提示, 存储层不拦不删。
11. **多标签页并发**: localStorage 无锁, 后写覆盖; 沿用现状 (单用户场景), storage 事件不跨页同步 cvData — 文档注明已知限制, 不本期解决。
12. **version name 重名/空/超长**: trim 后空拒绝; 重名允许; 超长 (>40 字) 截断存。
13. **老 __cv_avatar_<姓名> 找不到** (姓名改过/没头像) → 静默跳过。
14. **importData 导入含 schemaVersion 更老的 JSON** → migrateV1toV2 照旧先行, 版本机制不参与 (导入的是「数据」, 落的是当前槽位)。
15. **导出绝不含**: 头像 base64 (现有逻辑)、prefs/llm/apiKey、en_meta、其他版本 — exportJson 只序列化当前 cvData, 天然满足。

## 8. 自检影响面

- 新增 `test/versions-store.mjs`: readFileSync + new Function 模式, 覆盖 generateVersionId 唯一性 / migrateLegacyToVersions 三态幂等 / 滚动备份裁 5 / getActive 回退 (localStorage 用内存 stub)。
- `test/migrate-v2.mjs` / `validate-schema.mjs` 不受影响 (schema 没变)。
- 改完 `node --check site/js/*.js` 必跑; fields.json version 对齐逻辑加进 fields-sync 文档说明。
