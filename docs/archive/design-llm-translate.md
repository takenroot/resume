# LLM 翻译管线设计 (BYOK)

> 范围: 站点纯静态零后端, 用户自带 API Key (BYOK), 浏览器直连 LLM 端点。
> 配套存储模型 (已确认): `cv_versions` 版本索引 / `cv_active` / `cv_data_<id>_zh` (源) / `cv_data_<id>_en` (派生物化) / `cv_data_<id>_en_meta` (翻译元数据)。
> 配置入口: 编辑器「页面设置」区下方新增「AI 翻译」配置块, 首页工具栏不出现。
> 界面 i18n (编辑器双语 / 英文渲染 label / CODE_LABELS 英译 / 英文日期) 由独立模块承担, 本文只管翻译管线。

## 0. CORS 调研结论 (2026-08 实测 + 文档)

实测方法: 以 `Origin: http://localhost:8000` 对各端点发 OPTIONS 预检 + 真实 POST, 观察 `access-control-allow-origin`。

| Provider | 端点 | 浏览器直连 | 结论 |
|---|---|---|---|
| DeepSeek | `https://api.deepseek.com/chat/completions` | ✅ | 反射 Origin, allow-headers 含 authorization/content-type。**推荐默认端点** |
| Moonshot (Kimi) | `https://api.moonshot.cn/v1/chat/completions` | ✅ | 预检 204 + ACAO 反射 (authorization,content-type) |
| SiliconFlow | `https://api.siliconflow.cn/v1/chat/completions` | ✅ | ACAO `*` |
| 阿里云百炼 (兼容模式) | `https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions` | ✅ | ACAO `*` |
| OpenRouter | `https://openrouter.ai/api/v1/chat/completions` | ✅ (文档公认) | 聚合网关, CORS 通配 |
| Claude (Anthropic) | `https://api.anthropic.com/v1/messages` | ⚠️ 官方支持 | 2024-08 起官方支持浏览器直连, 须带 `anthropic-dangerous-direct-browser-access: true` 头; 但 (a) 组织管理员可在 console 关掉浏览器访问 (SDK issue #741), (b) 不支持地区 IP 直接 403 (实测国内网络 403 "Request not allowed")。能用但要有报错兜底文案 |
| OpenAI 官方 | `https://api.openai.com/v1/chat/completions` | ❌ | 长期不发 CORS 头 (社区大量佐证), 浏览器直连不可用。UI 上不给 OpenAI 官方预设, 用户可自填任何「OpenAI 兼容」网关 (one-api/new-api/公司网关) |

**设计落点**: provider 预设两项 — `openai_compat` (默认端点填 DeepSeek, 可改任意兼容端点) + `claude`。端点可编辑 → OpenAI 官方不可直连的问题由「用户自填网关」自然消化, 不做特殊处理。

**流式**: 不需要。翻译按批拿完整 JSON, 流式对 JSON 解析只有害处; 进度感由「批」粒度提供 (每批完成更新进度条)。

## 1. Provider 适配层

统一接口 (内部契约, 不暴露 HTTP 细节):

```js
// adapter = {
//   id: 'openai_compat' | 'claude',
//   label: 'OpenAI 兼容端点' | 'Claude (Anthropic)',
//   defaultEndpoint: string,
//   defaultModel: string,
//   test(cfg) -> Promise<{ok:boolean, error?:string}>,   // 连通性+key 校验 (ponytail: 落地未单独造 test() — 「测试连接」复用 translate 发最小 ping)
//   translate(items, glossary, cfg) -> Promise<{ [id]: string }>
//      items: [{id, text}]  (id=源文 hash, 见 §5)
//      返回 id→译文 映射; 缺 id = 该条失败, 由管线层处理
// }
```

cfg 形状 (存 `cv_prefs.llm`, 属偏好不进导出):

```js
{ provider: 'openai_compat', endpoint: 'https://api.deepseek.com/chat/completions',
  model: 'deepseek-chat', apiKey: 'sk-...' }
```

### 1.1 openai_compat adapter

- POST `{endpoint}`, headers: `Authorization: Bearer <apiKey>`, `Content-Type: application/json`
- body: `{ model, temperature: 0.2, response_format: {type:'json_object'}, messages: [system, user] }`
- 响应: `choices[0].message.content` → JSON.parse
- // ponytail: response_format 不是所有兼容网关都支持 (one-api 旧版/某些代理会 400).
//   降级链: 带 response_format 400 → 去掉重试一次 → 还不行就裸文本里抠 JSON (_extractJson).

### 1.2 claude adapter

- POST `https://api.anthropic.com/v1/messages`
- headers: `x-api-key`, `anthropic-version: 2023-06-01`, `anthropic-dangerous-direct-browser-access: true`, `content-type`
- body: `{ model, max_tokens: 4096, system: <system prompt>, messages: [{role:'user', content: userPayload}] }`
- // ponytail: Claude 无 response_format. 用 assistant prefill 强制 JSON:
//   messages 末尾追加 {role:'assistant', content:'{'}, 响应文本前补回 '{' 再 parse.
//   这是官方推荐 structured-output 技巧, 比靠 prompt 自觉稳.
- 响应: `content[0].text`
- 错误特判: 403 → 「组织未允许浏览器访问或当前网络区域不受支持」; 401 → key 错。

### 1.3 统一错误归一

```js
// {type: 'auth'|'quota'|'network'|'cors'|'bad_response'|'aborted', status?, message}
// fetch reject (TypeError) 一律归 'network', UI 提示「可能是跨域/CORS被拦或网络不通」.
```

## 2. 翻译单元与分批

**单元 = 叶子字符串字段** (不是条目/模块)。从 `cv_data_<id>_zh` 按白名单走遍历收集 (`collectTranslatableUnits`, 白名单见 §3)。

**分批规则**:
- 按源文字符数累加, 批上限 `BATCH_CHARS = 2500` 或 `BATCH_ITEMS = 20` 条, 先到先切。
- // ponytail: 批不跨「长散文 vs 短标签」混在一起也行 — 单元自带 id, 模型只需按 id 回译;
//   但批上限压到 ~2.5k 字符是因为 JSON mode 输出越长越容易截断/跑飞, 2500 中文字 ≈ 2~3k output tokens, 安全.
- 单条超长 (`summary` 散文 > 2500 字) 独占一批, 不拆句 (保上下文连贯)。

**批请求 payload** (user message 内容, JSON 字符串):

```json
{
  "task": "translate zh-CN resume fields to en-US",
  "glossary": {"阿里巴巴": "Alibaba", "张三": "San Zhang"},
  "items": [{"id": "a1b2c3d4", "text": "负责订单系统核心链路重构..."}]
}
```

**system prompt 要点** (草案):

> 你是专业简历翻译 (中→英), 输出**仅为** JSON: `{"translations": {"<id>": "<译文>"}}`。
> 规则: ① id 原样回填, 不得增删; ② glossary 中的词必须用给定译法; ③ URL/邮箱/电话/日期/数字与度量单位原样保留; ④ 技术专有名词 (Spring/K8s/MySQL) 不译; ⑤ 时态用过去式, 省略主语, 动词开头 (简历惯例); ⑥ 不要解释, 不要 markdown 围栏。

**结构化输出保障三层**: ① `response_format:json_object` (openai_compat) / assistant prefill (claude); ② system prompt 强约束 id 映射; ③ 管线层校验: parse 失败 → `_extractJson` 抠 `{...}` 再 parse → 仍失败算该批失败进重试; 缺 id/空译文 → 该条记失败, **不阻塞整批其它条目入库**。

## 3. 翻什么 / 不翻什么

### 不翻 (原样复制到 en 数据)
- 日期类: `startDate`/`endDate`/`date`/`firstWorkDate`/`birthDate` (渲染层按语言换格式: `2022.01 - 至今` → `Jan 2022 – Present`, 属 i18n 模块)
- 枚举码: `jobStatus`/`degreeType` (存码, 渲染层 CODE_LABELS 英译, 数据不动)
- 联系/链接: `phone`/`email`/`github`/`wechat`/`link`/`url`/`avatar`/`serial`
- 数值: `expectJobs.salary.*`
- boolean: `isIntern`/`isUnified`/`overseasEdu`

### 静态映射翻 (不走 LLM, 内置对照表, 属 i18n 模块但在此登记)
- language 模块 select 值: 英语→English, 熟练→Proficient... (平台词汇表, 码表翻)
- `gender` 男/女 → Male/Female; `expectJobs.jobType` 全职/兼职/实习 → Full-time/Part-time/Internship
- // ponytail: 这些 select 中文值是平台词汇表 (schema v2 刻意例外), LLM 翻它们是浪费 token 且不稳, 静态表最准.

### LLM 翻 — 散文类 (规则: 意译, 动词开头)
`summary`, `highlights[]`, `detail` (skills), `thesis`, `campus[]`, text 模块 `content`, summary 模块 `items[]`, `heading`(timeline), `role`, `position`, `department`, `industry`, `major`, `degree`, `courses[]`, `expectJobs.title`, `expectJobs.cities[]`, `profile.title`, `nativePlace`, `expectIndustry`

### LLM 翻 — 专名类 (规则: **glossary 优先**, 未命中才交给模型)
`profile.name` (拼音, 必须用户 glossary 确认, 模型猜拼音不兜底), `company`, `school`, `issuer`, projects `name`, certificate `name`, skills `name`, timeline `tag`

## 4. 术语表 (glossary)

- **存哪**: `cv_data_<id>_en_meta.glossary = { "<中文原词>": "<English>" }`。
  // ponytail: 术语表是「版本×语言」的翻译资产, 跟 en_meta 同生命周期 — 删 en 版本即弃, 换版本互不影响.
  // 不进 cv_prefs (那是全局 UI 偏好), 不进 cv_data_<id>_en (那是物化简历数据).
- **注入**: 每批 user payload 全量带上 (glossary 通常 < 50 条, 体积可忽略)。
- **来源三路**:
  1. 首次翻译前 `seedGlossaryFromData`: 收集全简历的 姓名/公司/学校/issuer 值, 让模型先给一版建议译法, **弹出确认表让用户逐条改** (专名翻错最伤简历, 这步不能省)。
  2. 翻译完成后编辑器「AI 翻译」区可增删改任意条目。
  3. 模型翻译中新遇到的疑似专名不回写 glossary (防脏数据), 只在当批生效。
- **改动失效**: 用户改 glossary 条目 `K→V`, 扫 `cv_data_<id>_zh` 凡源文含 `K` 的单元 → 从 translations 表删对应 hash → 下次翻译自动重译这些字段 (增量机制天然支持, 见 §5)。

## 5. 增量重译 (内容寻址)

en_meta 完整形状:

```js
{
  version: 1,
  updatedAt: '2026-08-20T...',
  provider: 'openai_compat', model: 'deepseek-chat',
  glossary: { '阿里巴巴': 'Alibaba' },
  // ponytail: 内容寻址翻译表 — key=源文 hash, 不是字段路径.
  //   为什么不用路径 (s0.i2.summary): 条目重排/插删后路径全漂, 翻译会整版失效.
  //   用源文 hash: 重排零失效; 相同文本 (重复出现的技能名) 只译一次; 中文改一个字 → 新 hash 查无 → 只重译该字段.
  //   孤儿条目 (源文已删) 在每次翻译跑完 GC.
  translations: {
    'a1b2c3d4': { src: '负责订单系统...', dst: 'Led the revamp of...', at: '2026-08-20T...' }
  },
  overrides: { 'a1b2c3d4': '手工修正译文' },   // 可选: 单条人工覆盖, 优先于 translations
  stats: { runs: 2, chars: 8300 }
}
```

- **hash**: FNV-1a 32bit hex (`hashText(s)`, ~10 行, 无依赖; 8 位 hex 撞库概率对单简历 < 1k 字段可忽略)。
- **流程**: `buildTranslationPlan(zhData, meta)` = 收集单元 → 逐条 `translations[hash(text)]` 命中? → 未命中进 `pending[]`。中文改过的字段自然进 pending (新 hash), 未动字段全部命中 → **零 API 调用**。
- **物化**: `buildEnData(zhData, meta)` 深走 zh 数据, 可翻字段查表替换 (overrides > translations), 未命中留中文 + 收集 `missing[]` 供 UI 提示「N 处未翻译」; 产出整份 `cv_data_<id>_en`。en 是**只读派生物**, 用户改 en 不被保存, 引导去改 glossary / overrides。
- **过期标注**: 「中文改过后标过期」由内容寻址天然完成 — UI 侧显示 `pending.length` 即「有 N 处中文改动待重译」。

## 6. 隐私确认流 + key 存储

**配置** (`cv_prefs.llm`, 编辑器「AI 翻译」区, 不在首页工具栏):
- provider 下拉 / endpoint (可编辑, 预填默认) / model / apiKey (`type=password`) / 「测试连接」按钮。
- ponytail 落地状态 (round1 修复): 「测试连接」已实现 — llm.js llmTestConnection 复用 adapter.translate 发一条最小 ping (不单独造 test()); 密码可见性切换与「清除 Key」按钮**降级为后续迭代** (round1 review#9), 当前折衷: key 输入框 autocomplete=off + 下方常驻明文存储提示文案.
- key 旁固定文案:
  > API Key 仅以明文保存在当前浏览器的 localStorage (`cv_prefs.llm`), 除你配置的端点外不会发往任何服务器; 本项目无后端。公共/他人电脑请勿保存, 或用毕点「清除 Key」。
- // ponytail: 明文存 localStorage 是 BYOK 纯静态的固有取舍 (无后端可托管, 加密无密钥来源).
//   能做的是明示 + 一键清除 + 导出 JSON 时绝不带 cv_prefs (现有导出只走 cvData, 天然满足).

**首次翻译确认弹窗** (每 provider×endpoint 组合一次; endpoint 改了重新确认):
> ponytail 更正 (round1 review#10): 实现存独立键 `cv_llm_consent = { "<format>|<endpoint>": ts }`, 不进 cv_prefs — 与本节早先写的 cv_prefs.llmConsent 不符处以实现为准.
> 翻译会将本简历内容 (含姓名、电话、邮箱、公司与学校等个人信息) 通过 HTTPS 发送至 **{endpoint}** ({provider label})。请确认你信任该服务商的隐私政策。Key 仅存本机浏览器, 项目方不经手任何数据。
> [我已了解, 开始翻译] [取消]

## 7. 失败重试 / 断点续传 / 成本估算

- **重试**: 批级指数退避 1s→2s→4s, 最多 3 次。`auth`(401) 不重试直接中止; `quota`(429)/`5xx`/`network` 重试; `bad_response` 重试 1 次后整批标记失败, 单条缺失不重试 (下轮增量自然补)。
- **断点续传**: 每批成功即把结果 merge 进 `en_meta.translations` 并 `localStorage` 落盘 → 关页/断网/刷新后重开, `buildTranslationPlan` 重算 pending 只剩未完成部分, 天然续传 (内容寻址的红利, 不需要单独 checkpoint 文件)。
- **取消**: `AbortController`, 当前批结束后停; 已入库批次保留。
- **成本估算** (`estimateCost`, 翻译前展示):
  - token 粗估: 输入 ≈ pending 字符数 × 0.8 + glossary/系统开销 (~600/批), 输出 ≈ 字符数 × 1.2 (中英膨胀 + JSON 壳)。
  - 价目表: 内置已知模型刊例价 (deepseek-chat: ¥2/M in, ¥8/M out 等, 注明「以官网为准」); 未知模型只显示 token 估算不显示金额。
  - UI 文案: 「待翻译 23 处 / 4,120 字, 预计 ~9k tokens (约 ¥0.05)」。
- **并发**: 串行发批。简历总量小 (全量 < 20 批), 并发换来的 429 风险不值。

## 8. site/js/llm.js 函数签名草案 (ES5, 零依赖)

```js
/* ===========================================================
   CV 简历网页 — BYOK LLM 翻译管线 (zh → en)
   依赖: utils.js (showToast/hashText), data.js (版本存储键约定)
   =========================================================== */

// ---------- 配置 (cv_prefs.llm, 偏好层) ----------
function loadLlmConfig()            // -> {provider, endpoint, model, apiKey} (空 apiKey 允许)
function saveLlmConfig(cfg)
function clearLlmKey()              // 只删 apiKey, 留 endpoint/model
function llmConsentKey(cfg)         // '<provider>|<endpoint>'
function hasLlmConsent(cfg)         // cv_prefs.llmConsent 查
function markLlmConsent(cfg)
function testLlmConnection(cfg)     // Promise<{ok, error?}> — 发 1 条 'ping' 最小翻译批

// ---------- 翻译单元收集 (白名单驱动) ----------
// TRANSLATE_FIELDS: { 'experience': ['summary','highlights','tags'...], ..., profile: [...] }
// STATIC_MAP_FIELDS: language/gender/jobType 静态码表 (不走 LLM)
function collectTranslatableUnits(zhData)
  // -> [{hash, path, text, kind:'prose'|'proper'}]  path 仅用于 UI 展示定位, 不作存储键

// ---------- 增量计划 / 物化 ----------
function loadEnMeta(versionId)      // cv_data_<id>_en_meta, 无则 {version:1, glossary:{}, translations:{}}
function saveEnMeta(versionId, meta) // 顺手 GC 孤儿 translations
function buildTranslationPlan(zhData, meta)
  // -> {pending:[unit], hitCount, totalChars}
function estimateCost(plan, cfg)    // -> {tokensIn, tokensOut, price?: number}
function buildEnData(zhData, meta)  // -> {enData, missing:[path]} 物化 cv_data_<id>_en

// ---------- 主流程 ----------
function translateVersion(versionId, opts)
  // opts: {onProgress(done,total), signal}
  // Promise<{translated, failed:[{path,error}] }>
  // 内部: loadZh → plan → confirm 成本 → 分批串行 _callAdapter → 批落盘 → buildEnData → 存 cv_data_<id>_en

// ---------- 术语表 ----------
function seedGlossaryFromData(zhData, cfg)  // Promise<{term: suggestedEn}> — 专名收集+模型建议
function saveGlossaryEntry(versionId, zh, en) // 改/删 + 扫描失效受影响 translations
function applyGlossaryToPrompt(glossary)      // 序列化进 user payload

// ---------- adapter 内部 (不导出) ----------
var LLM_ADAPTERS = { openai_compat: {...}, claude: {...} };
// 每个 adapter: { id, label, defaultEndpoint, defaultModel, test(cfg), translate(items, glossary, cfg) }
function _extractJson(text)         // 抠首个平衡 {...} — 兼容模型加围栏/废话
function _parseBatchResponse(text, items) // -> {translations:{id:dst}, missing:[id]}
function _fetchWithRetry(fn, opts)  // 指数退避 1/2/4s ×3, AbortSignal 透传
```

**编辑器接线** (不在本文件, 仅登记):
- `buildEditorPrefs()` 后追加 `buildEditorLlm()` 配置块 (provider/endpoint/model/key/测试连接/术语表入口/「翻译为英文」按钮+进度条)。
- 「翻译为英文」按钮 = 当前 `cv_active` 版本下派生 `en` 变体; 按钮态: 无配置→引导配置 / 有 pending→显示 N 处待译 / 全新鲜→「已是最新」。

## 9. 测试策略 (frameworkless, 对齐现有 test/*.mjs 模式)

新增 `test/llm-pipeline.mjs` (readFileSync + new Function 加载 llm.js, mock fetch):
- 收集白名单: 日期/URL/邮箱/枚举码不进 units
- hash 稳定性 + 内容寻址: 重排 sections 后 pending=0; 改一字段 pending=1
- `_extractJson`: 围栏/废话包裹的 JSON 能抠出
- `_parseBatchResponse`: 缺 id 只记该条 missing
- glossary 改词 → 受影响条目失效
- buildEnData: overrides 优先 / missing 留中文并列出
- 成本估算单调性 (字符多→tokens 多)
