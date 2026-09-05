/* ===========================================================
   CV 简历网页 — BYOK LLM 翻译管线 (zh → en, design-llm-translate)
   依赖: utils.js (esc/cE/showToast), i18n.js (t/tIn), data.js
   (版本存储键约定 loadEnMeta/saveEnMeta/ensureEnVariant/computeSourceHash),
   editor.js (openStyleModal/closeStyleModal/collectFormData/collectLlmConfig).
   纯函数 (收集/分块/prompt/解析/物化) 不碰 DOM 与 localStorage, 供
   test/llm-chunk.mjs 用 new Function 直接加载单测.
   =========================================================== */

/* ---- 分批与提示词常量 (design §2) ---- */
// ponytail: 批上限 2500 中文字 ≈ 2~3k output tokens — JSON mode 输出越长越容易截断/跑飞.
var LLM_BATCH_CHARS = 2500, LLM_BATCH_ITEMS = 20, LLM_TIMEOUT_MS = 60000;

var LLM_SYSTEM_PROMPT = '你是专业简历翻译（中→英）。输出仅为 JSON：{"translations": {"<id>": "<译文>"}}。'
  + '规则：1) id 原样回填，不得增删；2) glossary 中的词必须使用给定译法；'
  + '3) URL/邮箱/电话/日期/数字与度量单位原样保留；4) 技术专有名词（如 Spring/K8s/MySQL）不译；'
  + '5) 工作经历用过去式、省略主语、动词开头（简历惯例）；6) 不要解释，不要 markdown 围栏。';

/* ---- 翻译白名单 (design §3) ---- */
// ponytail: 单元 = 叶子字符串字段. 不在白名单的 (日期/枚举码/电话邮箱链接/数值/boolean) 原样复制不翻.
// kind: 'prose' 散文类 (意译) / 'proper' 专名类 (glossary 精确命中优先, 未命中才交给模型).
// '[]' 后缀 = 数组字段, 逐元素成单元. experience_other 复用 experience 白名单.
var LLM_PROFILE_PROSE = ['title', 'nativePlace', 'expectIndustry'];
var LLM_SECTION_FIELDS = {
  experience: [['company', 'proper'], ['position', 'prose'], ['industry', 'prose'], ['department', 'prose'], ['summary', 'prose'], ['highlights[]', 'prose'], ['tags[]', 'prose']],
  education: [['school', 'proper'], ['major', 'prose'], ['degree', 'prose'], ['courses[]', 'prose'], ['campus[]', 'prose'], ['highlights[]', 'prose'], ['thesis', 'prose']],
  projects: [['name', 'proper'], ['role', 'prose'], ['tags[]', 'prose'], ['summary', 'prose'], ['highlights[]', 'prose']],
  skills: [['name', 'proper'], ['detail', 'prose']],
  timeline: [['heading', 'prose'], ['tag', 'proper'], ['summary', 'prose'], ['highlights[]', 'prose']],
  certificate: [['name', 'proper'], ['issuer', 'proper']]
};

// ponytail: 静态码表翻 (design §3, 不走 LLM) — select 中文值是平台词汇表, LLM 翻浪费 token 且不稳.
// 首选 i18n 语言包 (enum.* 键, tIn 直查 en 包), 查不到回落本地表 (i18n 未加载的测试环境兜底).
var LLM_STATIC_LOCAL = {
  gender: { '男': 'Male', '女': 'Female' },
  jobType: { '全职': 'Full-time', '兼职': 'Part-time', '实习': 'Internship' },
  lang: { '英语': 'English', '汉语': 'Mandarin', '日语': 'Japanese', '法语': 'French', '德语': 'German', '俄语': 'Russian', '韩语': 'Korean', '西班牙语': 'Spanish', '其他': 'Other' },
  prof: { '一般': 'Fair', '良好': 'Good', '熟练': 'Proficient', '精通': 'Fluent' }
};
function llmStaticMap(group, v) {
  if (typeof v !== 'string' || !v) return null;
  if (typeof tIn === 'function') {
    var k = 'enum.' + group + '.' + v, en = tIn('en', k);
    if (en !== k) return en; // ponytail: tIn 未命中会回落 zh 再回落 key 本身, 等于 key 即未命中.
  }
  return (LLM_STATIC_LOCAL[group] || {})[v] || null;
}

/* ---- 源文 hash (design §5 内容寻址) ---- */
// ponytail: FNV-1a 32bit — key=源文 hash 而不是字段路径: 条目重排后路径全漂会整版失效,
// 内容寻址下重排零失效/相同文本只译一次/中文改一个字只重译该字段. 8 位 hex 对单简历 <1k 字段撞库可忽略.
function llmHashText(s) {
  var h = 0x811c9dc5;
  for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
  return ('0000000' + h.toString(16)).slice(-8);
}

/* ---- 翻译单元收集 (白名单驱动) ---- */
// -> [{hash, path, text, kind:'prose'|'proper'}]  path 仅用于 UI 展示定位, 不作存储键.
function collectTranslatableUnits(zh) {
  var units = [];
  function push(path, text, kind) {
    if (typeof text !== 'string' || !text.trim()) return;
    units.push({ hash: llmHashText(text), path: path, text: text, kind: kind });
  }
  zh = zh || {};
  var p = zh.profile || {};
  push('profile.name', p.name, 'proper');
  LLM_PROFILE_PROSE.forEach(function (f) { push('profile.' + f, p[f], 'prose'); });
  var ej = p.expectJobs || {};
  push('profile.expectJobs.title', ej.title, 'prose');
  (Array.isArray(ej.cities) ? ej.cities : []).forEach(function (c, i) { push('profile.expectJobs.cities.' + i, c, 'prose'); });
  (zh.sections || []).forEach(function (s, si) {
    if (!s) return;
    var base = 's' + si;
    if (s.type === 'summary') { (Array.isArray(s.items) ? s.items : []).forEach(function (txt, i) { push(base + '.items.' + i, txt, 'prose'); }); return; }
    if (s.type === 'text') { push(base + '.content', s.content, 'prose'); return; }
    var wl = LLM_SECTION_FIELDS[s.type === 'experience_other' ? 'experience' : s.type];
    if (!wl) return;
    (Array.isArray(s.items) ? s.items : []).forEach(function (it, ii) {
      if (!it || typeof it !== 'object') return;
      wl.forEach(function (fd) {
        var f = fd[0], kind = fd[1];
        if (f.slice(-2) === '[]') {
          var k = f.slice(0, -2);
          (Array.isArray(it[k]) ? it[k] : []).forEach(function (v, vi) { push(base + '.i' + ii + '.' + k + '.' + vi, v, kind); });
        } else push(base + '.i' + ii + '.' + f, it[f], kind);
      });
    });
  });
  return units;
}

/* ---- en_meta 归一 (data.js 有裸 loadEnMeta/saveEnMeta, 这里补形状) ---- */
function normalizeEnMeta(m) {
  m = m && typeof m === 'object' && !Array.isArray(m) ? m : {};
  if (typeof m.version !== 'number') m.version = 1;
  if (!m.glossary || typeof m.glossary !== 'object' || Array.isArray(m.glossary)) m.glossary = {};
  if (!m.translations || typeof m.translations !== 'object' || Array.isArray(m.translations)) m.translations = {};
  if (!m.overrides || typeof m.overrides !== 'object' || Array.isArray(m.overrides)) m.overrides = {};
  if (!m.stats || typeof m.stats !== 'object') m.stats = { runs: 0, chars: 0 };
  return m;
}

/* ---- 增量计划 (design §5): 命中 = override > 专名 glossary 直中 > translations ---- */
function buildTranslationPlan(zh, meta) {
  meta = normalizeEnMeta(meta);
  var units = collectTranslatableUnits(zh), seen = {}, pending = [], hitCount = 0, totalChars = 0;
  units.forEach(function (u) {
    if (seen[u.hash]) return; // ponytail: 相同文本 (重复技能名) 只译一次.
    seen[u.hash] = true;
    var hit = meta.overrides[u.hash]
      || (u.kind === 'proper' && meta.glossary[u.text])
      || (meta.translations[u.hash] && meta.translations[u.hash].dst);
    if (hit) hitCount++;
    else { pending.push(u); totalChars += u.text.length; }
  });
  return { units: units, pending: pending, hitCount: hitCount, totalChars: totalChars };
}

/* ---- 分批 (design §2): 字符/条数双上限先到先切; 单条超长独占一批不拆句 (保上下文连贯) ---- */
function splitBatches(units) {
  var batches = [], cur = [], curChars = 0;
  (units || []).forEach(function (u) {
    if (u.text.length > LLM_BATCH_CHARS) {
      if (cur.length) { batches.push(cur); cur = []; curChars = 0; }
      batches.push([u]);
      return;
    }
    if (cur.length >= LLM_BATCH_ITEMS || curChars + u.text.length > LLM_BATCH_CHARS) { batches.push(cur); cur = []; curChars = 0; }
    cur.push(u); curChars += u.text.length;
  });
  if (cur.length) batches.push(cur);
  return batches;
}

/* ---- 批请求 payload (design §2): glossary 每批全量带上 (通常 <50 条, 体积可忽略) ---- */
function buildBatchPayload(batch, glossary) {
  return JSON.stringify({
    task: 'translate zh-CN resume fields to en-US',
    glossary: glossary || {},
    items: (batch || []).map(function (u) { return { id: u.hash, text: u.text }; })
  });
}

/* ---- 成本估算 (design §7): token 粗估 + 已知模型刊例价 (以官网为准) ---- */
var LLM_PRICES = { 'deepseek-chat': { input: 2, output: 8 } }; // ¥/M tokens (2026-08 刊例)
function estimateCost(plan, cfg) {
  var batches = splitBatches(plan.pending).length || 1;
  var tokensIn = Math.round(plan.totalChars * 0.8 + batches * 600);
  var tokensOut = Math.round(plan.totalChars * 1.2);
  var out = { tokensIn: tokensIn, tokensOut: tokensOut, batches: batches };
  var pr = cfg && LLM_PRICES[cfg.model];
  if (pr) out.price = Math.max(0.01, (tokensIn * pr.input + tokensOut * pr.output) / 1000000);
  return out;
}

/* ---- 响应解析 (design §2 三层保障的第 ③ 层) ---- */
// ponytail: 抠首个平衡 {...} — 兼容模型加 markdown 围栏/前后废话; 字符串内的引号/转义/花括号不计数.
function _extractJson(text) {
  if (typeof text !== 'string') return null;
  var start = text.indexOf('{');
  if (start < 0) return null;
  var depth = 0, inStr = false, escNext = false;
  for (var i = start; i < text.length; i++) {
    var ch = text.charAt(i);
    if (inStr) { if (escNext) escNext = false; else if (ch === '\\') escNext = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (!depth) return text.slice(start, i + 1); }
  }
  return null;
}

function llmError(type, status, message) { var e = new Error(message || type); e.llmType = type; e.status = status || 0; return e; }

// -> {translations:{id:dst}, missing:[id]}; 整批 JSON 都解不出才 throw bad_response.
// 缺 id/空译文只记该条 missing, 不阻塞整批其它条目入库 (下轮增量自然补).
function _parseBatchResponse(text, items) {
  var obj = null;
  try { obj = JSON.parse(text); } catch (e) {
    var x = _extractJson(text);
    if (x) { try { obj = JSON.parse(x); } catch (e2) {} }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw llmError('bad_response', 0, 'LLM 响应不是合法 JSON');
  // ponytail: 宽容读取 — 规范是 {translations:{...}}, 有的模型直接回 {id:dst} 扁平对象也收.
  var tr = obj.translations && typeof obj.translations === 'object' ? obj.translations : obj;
  var out = { translations: {}, missing: [] };
  (items || []).forEach(function (u) {
    var v = tr[u.hash];
    if (typeof v === 'string' && v.trim()) out.translations[u.hash] = v.trim();
    else out.missing.push(u.hash);
  });
  return out;
}

/* ---- fetch 封装: 超时 / 取消 / 错误归一 (design §1.3) ---- */
// {type:'auth'|'quota'|'network'|'bad_request'|'server'|'bad_response'|'timeout'|'aborted', status, message}
// fetch reject (TypeError) 一律归 network — UI 提示「可能是跨域/CORS被拦或网络不通」.
function _fetchJson(url, opts, signal) {
  var ctrl = new AbortController(), timedOut = false;
  var timer = setTimeout(function () { timedOut = true; ctrl.abort(); }, LLM_TIMEOUT_MS);
  var onAbort = null;
  if (signal) {
    onAbort = function () { ctrl.abort(); };
    if (signal.aborted) ctrl.abort(); else signal.addEventListener('abort', onAbort);
  }
  var cleanup = function () { clearTimeout(timer); if (signal && onAbort) signal.removeEventListener('abort', onAbort); };
  var o = {};
  Object.keys(opts || {}).forEach(function (k) { o[k] = opts[k]; });
  o.signal = ctrl.signal;
  return fetch(url, o).then(function (res) {
    cleanup();
    if (res.ok) {
      return res.json().catch(function () { throw llmError('bad_response', res.status, '响应 JSON 解析失败 (HTTP ' + res.status + ')'); });
    }
    var status = res.status || 0;
    // ponytail: 读错误体摘要 — 兼容网关 400/401 常带可读原因, 截 160 字符防刷屏.
    return res.text().catch(function () { return ''; }).then(function (body) {
      var detail = (body || '').replace(/\s+/g, ' ').slice(0, 160);
      if (status === 401) throw llmError('auth', status, 'API Key 无效或未授权 (401)' + (detail ? '：' + detail : ''));
      if (status === 403) throw llmError('auth', status, '访问被拒绝 (403)' + (detail ? '：' + detail : ''));
      if (status === 429) throw llmError('quota', status, '额度不足或被限流 (429)');
      if (status === 400) throw llmError('bad_request', status, detail || '请求被拒绝 (400)');
      if (status >= 500) throw llmError('server', status, '服务商错误 (HTTP ' + status + ')');
      throw llmError('bad_response', status, 'HTTP ' + status + (detail ? '：' + detail : ''));
    });
  }, function (err) {
    cleanup();
    if (timedOut) throw llmError('timeout', 0, '请求超时 (' + (LLM_TIMEOUT_MS / 1000) + 's)');
    if (err && err.llmType) throw err;
    if (ctrl.signal.aborted || (err && err.name === 'AbortError')) throw llmError('aborted', 0, '已取消');
    throw llmError('network', 0, '网络请求失败（可能是跨域/CORS 被拦或网络不通）');
  });
}

// ponytail: 批级指数退避 1s→2s→4s 最多 3 次 (design §7) — quota/server/network/timeout 可重试;
// auth(401/403) 与 bad_request 重试无望直接抛; bad_response (解析失败) 只补 1 次.
function _fetchWithRetry(callFn) {
  var attempt = 0;
  function tryOnce() {
    return callFn().catch(function (err) {
      var ty = err && err.llmType;
      if (ty === 'auth' || ty === 'aborted' || ty === 'bad_request') throw err;
      var max = ty === 'bad_response' ? 1 : 3;
      if (attempt >= max) throw err;
      var delay = 1000 * Math.pow(2, attempt);
      attempt++;
      return new Promise(function (rs) { setTimeout(rs, delay); }).then(tryOnce);
    });
  }
  return tryOnce();
}

/* ---- Provider 适配层 (design §1): 统一 translate(batch, glossary, cfg, signal) -> Promise<{translations, missing}> ---- */
var LLM_ADAPTERS = {
  // ponytail: OpenAI 官方不发 CORS 头不可浏览器直连 (design §0), 默认端点给 DeepSeek, 用户可自填任何兼容网关.
  openai: {
    id: 'openai',
    defaultEndpoint: 'https://api.deepseek.com/chat/completions',
    defaultModel: 'deepseek-chat',
    translate: function (batch, glossary, cfg, signal) {
      var payload = buildBatchPayload(batch, glossary);
      var call = function (withRf) {
        var b = { model: cfg.model, temperature: 0.2, messages: [{ role: 'system', content: LLM_SYSTEM_PROMPT }, { role: 'user', content: payload }] };
        if (withRf) b.response_format = { type: 'json_object' };
        return _fetchJson(cfg.endpoint, {
          method: 'POST',
          headers: { 'Authorization': 'Bearer ' + cfg.apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify(b)
        }, signal).then(function (res) {
          var content = res && res.choices && res.choices[0] && res.choices[0].message && res.choices[0].message.content;
          if (typeof content !== 'string') throw llmError('bad_response', 0, '响应缺少 choices[0].message.content');
          return content;
        });
      };
      // ponytail: response_format 降级链 — 不是所有兼容网关都支持 (one-api 旧版 400), 带 rf 400 → 去掉重试一次,
      // 还不行就靠 _parseBatchResponse 里的 _extractJson 从裸文本抠 JSON.
      return _fetchWithRetry(function () {
        return call(true).catch(function (err) {
          if (err && err.llmType === 'bad_request') return call(false);
          throw err;
        });
      }).then(function (content) { return _parseBatchResponse(content, batch); });
    }
  },
  claude: {
    id: 'claude',
    defaultEndpoint: 'https://api.anthropic.com/v1/messages',
    defaultModel: 'claude-sonnet-4-5',
    translate: function (batch, glossary, cfg, signal) {
      // ponytail: Claude 无 response_format — 用 assistant prefill '{' 强制 JSON (官方 structured-output 技巧),
      // 响应文本前补回 '{' 再 parse. 浏览器直连须带 anthropic-dangerous-direct-browser-access 头.
      var body = JSON.stringify({
        model: cfg.model, max_tokens: 4096, system: LLM_SYSTEM_PROMPT,
        messages: [{ role: 'user', content: buildBatchPayload(batch, glossary) }, { role: 'assistant', content: '{' }]
      });
      return _fetchWithRetry(function () {
        return _fetchJson(cfg.endpoint, {
          method: 'POST',
          headers: {
            'x-api-key': cfg.apiKey, 'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true', 'content-type': 'application/json'
          },
          body: body
        }, signal).then(function (res) {
          var txt = res && res.content && res.content[0] && res.content[0].text;
          if (typeof txt !== 'string') throw llmError('bad_response', 0, '响应缺少 content[0].text');
          return '{' + txt;
        });
      }).then(function (content) { return _parseBatchResponse(content, batch); }, function (err) {
        // ponytail: Claude 403 特判 (design §0) — 组织可在 console 关掉浏览器访问, 不支持地区 IP 直接 403.
        if (err && err.status === 403) err.message = 'Claude 拒绝访问 (403)：组织未允许浏览器直连，或当前网络区域不受支持';
        throw err;
      });
    }
  }
};

/* ---- 配置 (cv_prefs.llm 偏好层, 面板字段归 editor.js collectLlmConfig) ---- */
function resolveLlmConfig() {
  var c = (typeof cvPrefs !== 'undefined' && cvPrefs && cvPrefs.llm) || {};
  var format = c.format === 'claude' ? 'claude' : 'openai';
  var ad = LLM_ADAPTERS[format];
  return { format: format, endpoint: c.baseURL || ad.defaultEndpoint, model: c.model || ad.defaultModel, apiKey: c.apiKey || '' };
}

/* ---- 隐私确认 (design §6): 每 provider×endpoint 组合确认一次, 记独立 localStorage 键 ---- */
// ponytail: cv_llm_consent 是独立键 (不进 cv_prefs) — 任务约定; key 仍按 format|endpoint 组合, endpoint 改了重新确认.
var LLM_CONSENT_KEY = 'cv_llm_consent';
function llmConsentKeyOf(cfg) { return cfg.format + '|' + cfg.endpoint; }
function _llmConsentAll() { try { var o = JSON.parse(localStorage.getItem(LLM_CONSENT_KEY) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }
function hasLlmConsent(cfg) { return !!_llmConsentAll()[llmConsentKeyOf(cfg)]; }
function markLlmConsent(cfg) { var all = _llmConsentAll(); all[llmConsentKeyOf(cfg)] = Date.now(); try { localStorage.setItem(LLM_CONSENT_KEY, JSON.stringify(all)); } catch (e) {} }

function confirmLlmPrivacy(cfg) {
  if (hasLlmConsent(cfg)) return Promise.resolve(true);
  return new Promise(function (resolve) {
    var settled = false;
    var m = document.getElementById('styleModal');
    // ponytail: 命名函数 + settle 里成对 removeEventListener (review#6) — 匿名监听每次开弹窗累加, 旧弹窗的 settle 已被
    // settled 旗标挡住不重复 resolve, 但监听器本身常驻 styleModal 是泄漏.
    function onModalClick(ev) { if (ev.target.closest('[data-modal-close]')) settle(false); }
    function settle(ok, dontAsk) {
      if (settled) return; settled = true;
      if (ok && dontAsk) markLlmConsent(cfg);
      closeStyleModal();
      if (m) m.removeEventListener('click', onModalClick);
      document.removeEventListener('keydown', onEsc);
      resolve(ok);
    }
    function onEsc(ev) { if (ev.key === 'Escape') settle(false); }
    var provider = t(cfg.format === 'claude' ? 'editor.llmProviderClaude' : 'editor.llmProviderOpenai');
    var html = '<p class="prefs-hint">' + esc(t('editor.llmConsentBody', { endpoint: cfg.endpoint, provider: provider })) + '</p>'
      + '<div class="vis-toggles"><label class="vis-toggle"><input type="checkbox" id="llmConsentDontAsk">' + esc(t('editor.llmConsentDontAsk')) + '</label></div>'
      + '<div class="llm-actions"><button type="button" class="editor-btn" id="llmConsentCancel">' + esc(t('editor.llmConsentCancel')) + '</button>'
      + '<button type="button" class="editor-btn primary" id="llmConsentOk">' + esc(t('editor.llmConsentOk')) + '</button></div>';
    openStyleModal(t('editor.llmConsentTitle'), html);
    var okB = document.getElementById('llmConsentOk'), noB = document.getElementById('llmConsentCancel');
    if (okB) okB.addEventListener('click', function () { var ck = document.getElementById('llmConsentDontAsk'); settle(true, !!(ck && ck.checked)); });
    if (noB) noB.addEventListener('click', function () { settle(false); });
    // ponytail: 遮罩/× 关闭走 editor.js 的 data-modal-close 委托, 这里只补 resolve (取消语义).
    if (m) m.addEventListener('click', onModalClick);
    document.addEventListener('keydown', onEsc);
  });
}

/* ---- 术语表 (design §4): 存 cv_data_<id>_en_meta.glossary {中文: 英文} ---- */
// ponytail: 改动失效 — 词条 K 改/删后, 凡源文含 K 的单元从 translations 删 hash, 下次翻译自动重译 (增量机制天然支持).
function llmInvalidateTerm(units, translations, term) {
  var n = 0;
  (units || []).forEach(function (u) {
    if (u.text.indexOf(term) >= 0 && translations && translations[u.hash]) { delete translations[u.hash]; n++; }
  });
  return n;
}
function llmApplyGlossaryChange(zh, meta, next) {
  var old = meta.glossary || {}, units = collectTranslatableUnits(zh), n = 0;
  Object.keys(old).forEach(function (k) {
    if (next[k] === old[k]) return;
    n += llmInvalidateTerm(units, meta.translations, k);
  });
  meta.glossary = next;
  return n;
}
// ponytail: 空表预填猜词 — 姓名/公司/学校/颁发机构 (专名翻错最伤简历), 英文列留空由用户确认后再存.
function guessGlossaryTerms(zh) {
  var terms = [], seen = {};
  function add(v) { if (typeof v === 'string' && v.trim() && !seen[v]) { seen[v] = true; terms.push(v.trim()); } }
  zh = zh || {};
  add((zh.profile || {}).name);
  (zh.sections || []).forEach(function (s) {
    if (!s || !Array.isArray(s.items)) return;
    s.items.forEach(function (it) {
      if (!it || typeof it !== 'object') return;
      if (s.type === 'experience' || s.type === 'experience_other') add(it.company);
      else if (s.type === 'education') add(it.school);
      else if (s.type === 'certificate') add(it.issuer);
    });
  });
  return terms;
}

function loadZhData(versionId) {
  try { var s = localStorage.getItem(dataKeyOf(versionId, 'zh')); return s ? JSON.parse(s) : null; } catch (e) { return null; }
}

/* ---- 物化 (design §5): 深走 zh 数据, 可翻字段查表替换 (overrides > 专名 glossary > translations),
   未命中留中文并收集 missing[]; 静态码表字段直接映射. 产出整份 cv_data_<id>_en (只读派生物). ---- */
function llmLookup(meta, text, kind) {
  var h = llmHashText(text);
  if (meta.overrides && meta.overrides[h]) return meta.overrides[h];
  if (kind === 'proper' && meta.glossary && meta.glossary[text]) return meta.glossary[text];
  var tr = meta.translations && meta.translations[h];
  return tr && tr.dst ? tr.dst : null;
}
function buildEnData(zh, meta) {
  meta = normalizeEnMeta(meta);
  var en = JSON.parse(JSON.stringify(zh || {}));
  var missing = [];
  function fix(obj, key, path, kind) {
    var v = obj && obj[key];
    if (typeof v !== 'string' || !v.trim()) return;
    var dst = llmLookup(meta, v, kind);
    if (dst) obj[key] = dst; else missing.push(path);
  }
  function fixArr(obj, key, path, kind) {
    var a = obj && obj[key];
    if (!Array.isArray(a)) return;
    a.forEach(function (v, i) {
      if (typeof v !== 'string' || !v.trim()) return;
      var dst = llmLookup(meta, v, kind);
      if (dst) a[i] = dst; else missing.push(path + '.' + i);
    });
  }
  function fixStatic(obj, key, group) {
    var m = llmStaticMap(group, obj && obj[key]);
    if (m) obj[key] = m; // ponytail: 未命中词汇表的值原样保留 (用户自填值, 不猜).
  }
  var p = en.profile || {};
  fix(p, 'name', 'profile.name', 'proper');
  LLM_PROFILE_PROSE.forEach(function (f) { fix(p, f, 'profile.' + f, 'prose'); });
  fixStatic(p, 'gender', 'gender');
  var ej = p.expectJobs;
  if (ej && typeof ej === 'object') {
    fix(ej, 'title', 'profile.expectJobs.title', 'prose');
    fixArr(ej, 'cities', 'profile.expectJobs.cities', 'prose');
    fixStatic(ej, 'jobType', 'jobType');
  }
  (en.sections || []).forEach(function (s, si) {
    if (!s) return;
    var base = 's' + si;
    if (s.type === 'summary') {
      (Array.isArray(s.items) ? s.items : []).forEach(function (txt, i) {
        if (typeof txt !== 'string' || !txt.trim()) return;
        var dst = llmLookup(meta, txt, 'prose');
        if (dst) s.items[i] = dst; else missing.push(base + '.items.' + i);
      });
      return;
    }
    if (s.type === 'text') { fix(s, 'content', base + '.content', 'prose'); return; }
    if (s.type === 'language') {
      (Array.isArray(s.items) ? s.items : []).forEach(function (it) {
        if (!it) return;
        fixStatic(it, 'name', 'lang'); fixStatic(it, 'proficiency', 'prof'); fixStatic(it, 'readingWriting', 'prof');
      });
      return;
    }
    var wl = LLM_SECTION_FIELDS[s.type === 'experience_other' ? 'experience' : s.type];
    if (!wl) return;
    (Array.isArray(s.items) ? s.items : []).forEach(function (it, ii) {
      if (!it || typeof it !== 'object') return;
      wl.forEach(function (fd) {
        var f = fd[0], kind = fd[1];
        if (f.slice(-2) === '[]') fixArr(it, f.slice(0, -2), base + '.i' + ii + '.' + f.slice(0, -2), kind);
        else fix(it, f, base + '.i' + ii + '.' + f, kind);
      });
    });
  });
  return { enData: en, missing: missing };
}

/* ---- overrides 单字段覆盖 (review major#2 正解): en 视图手改字段 → meta.overrides[源hash]=用户文本 ---- */
// ponytail: 纯函数 diff — 与 buildEnData 同形状并行深走 zh/en 两份数据, 逐可翻字段按 hash 聚合比对:
//   任一出现 != 自动译文且 != 现有 override → 记 override[h]=该值 (cand, 取首个新文本)
//   有出现 == 现有 override → 保持 (seenOverride)
//   override 存在但已无出现持有它, 且有出现回到了自动译文 → 删 (用户改回译文)
// ponytail: 同文多现 (profile.title 与 position 同文本共享 hash, 与 translations 内容寻址同语义) — 必须聚合到
// hash 级再裁决: 逐出现判会让「改了孪生之一」先 set 后 del 自相抵消;  override 生效时下次物化所有同文字段一起变.
// 结构漂移 (zh 翻译后改过/en 槽缺该字段, enVal 非字符串) 跳过不动既有覆盖; 清空字段 (空值省略后 enVal 缺失)
// 同理不动 — 下次物化 override 会重新填回, 与「覆盖优先」语义一致.
function diffEnOverrides(zh, en, meta) {
  meta = normalizeEnMeta(meta);
  var cand = {}, seenBase = {}, seenOverride = {};
  function autoOf(text, kind) { // 不含 override 的自动译文 (与 llmLookup 同序减一层)
    if (kind === 'proper' && meta.glossary[text]) return meta.glossary[text];
    var tr = meta.translations[llmHashText(text)];
    return tr && tr.dst ? tr.dst : null;
  }
  function cmp(src, val, kind) {
    if (typeof src !== 'string' || !src.trim()) return;
    if (typeof val !== 'string') return;
    var h = llmHashText(src), auto = autoOf(src, kind), base = auto || src;
    if (val === base) { seenBase[h] = true; return; }
    if (meta.overrides[h] !== undefined && val === meta.overrides[h]) { seenOverride[h] = true; return; }
    if (cand[h] === undefined) cand[h] = val;
  }
  zh = zh || {}; en = en || {};
  var zp = zh.profile || {}, ep = en.profile || {};
  cmp(zp.name, ep.name, 'proper');
  LLM_PROFILE_PROSE.forEach(function (f) { cmp(zp[f], ep[f], 'prose'); });
  var zj = zp.expectJobs || {}, ejs = ep.expectJobs || {};
  cmp(zj.title, ejs.title, 'prose');
  (Array.isArray(zj.cities) ? zj.cities : []).forEach(function (c, i) { cmp(c, (Array.isArray(ejs.cities) ? ejs.cities : [])[i], 'prose'); });
  (zh.sections || []).forEach(function (s, si) {
    if (!s) return;
    var es = (en.sections || [])[si];
    if (!es) return;
    if (s.type === 'summary') {
      (Array.isArray(s.items) ? s.items : []).forEach(function (txt, i) { cmp(txt, (Array.isArray(es.items) ? es.items : [])[i], 'prose'); });
      return;
    }
    if (s.type === 'text') { cmp(s.content, es.content, 'prose'); return; }
    var wl = LLM_SECTION_FIELDS[s.type === 'experience_other' ? 'experience' : s.type];
    if (!wl) return; // ponytail: language 等静态码表模块不可覆盖 (字段值是平台词汇, 改了也存不进 override 语义).
    (Array.isArray(s.items) ? s.items : []).forEach(function (it, ii) {
      if (!it || typeof it !== 'object') return;
      var eit = (Array.isArray(es.items) ? es.items : [])[ii];
      if (!eit || typeof eit !== 'object') return;
      wl.forEach(function (fd) {
        var f = fd[0], kind = fd[1];
        if (f.slice(-2) === '[]') {
          var k = f.slice(0, -2), ea = Array.isArray(eit[k]) ? eit[k] : [];
          (Array.isArray(it[k]) ? it[k] : []).forEach(function (v, vi) { cmp(v, ea[vi], kind); });
        } else cmp(it[f], eit[f], kind);
      });
    });
  });
  // ponytail: hash 级裁决 — set 优先于 del (用户把孪生 A 改成新文本、B 留译文: 记新覆盖不删).
  var set = {}, del = [];
  Object.keys(cand).forEach(function (h) { set[h] = cand[h]; });
  Object.keys(meta.overrides).forEach(function (h) {
    if (!set[h] && !seenOverride[h] && seenBase[h]) del.push(h);
  });
  return { set: set, del: del };
}

// ponytail: 入口在 data.js saveCvData (en 槽保存时). 落盘前重读 meta 再合并 — 与批落盘同一约定
// (review#5/llmTranslating 竞态: 翻译进行中别处刚写的 glossary/overrides 不被这里的整写冲掉).
function recordEnOverrides(versionId, enData) {
  var zh = loadZhData(versionId);
  if (!zh) return;
  var meta = normalizeEnMeta(loadEnMeta(versionId));
  var diff = diffEnOverrides(zh, enData, meta);
  var changed = false;
  Object.keys(diff.set).forEach(function (h) { meta.overrides[h] = diff.set[h]; changed = true; });
  diff.del.forEach(function (h) { delete meta.overrides[h]; changed = true; });
  if (changed) saveEnMeta(versionId, meta);
}

/* ---- 主流程 (编辑器「翻译 / 更新英文版」按钮) ---- */
var llmTranslating = false; // ponytail: 进行中标志 — 翻译期间切换器禁用, 重入直接 toast.
var llmAbortCtrl = null; // ponytail: 取消链路 (review#8) — llmRunTranslation 作用域逐批透传 signal, 进度 toast 取消按钮调 llmCancelTranslation.
function llmCancelTranslation() { if (llmAbortCtrl) llmAbortCtrl.abort(); }

function llmSetSwitchersDisabled(dis) {
  var sel = document.getElementById('versionSelect');
  if (sel) sel.disabled = dis;
  Array.prototype.forEach.call(document.querySelectorAll('#versionBar [data-lang]'), function (b) { b.disabled = dis; });
  // ponytail: 术语表/翻译/测试连接按钮翻译期间禁用 (review#5) — 翻译中途改 glossary 会和批落盘互相覆盖.
  ['llmGlossaryBtn', 'llmTranslateBtn', 'llmTestBtn'].forEach(function (id) { var b = document.getElementById(id); if (b) b.disabled = dis; });
}
// ponytail: 进度 toast 需要「原地更新」(第x/y块), showToast 只会堆新条 — 自维护一个无超时的固定条, 带取消按钮.
function llmProgressToast(text) {
  var c = document.getElementById('toastContainer'); if (!c) return;
  var el = document.getElementById('llmProgressToast');
  if (!el) {
    el = cE('div', 'toast toast--info llm-progress'); el.id = 'llmProgressToast';
    el.innerHTML = '<span class="llm-progress-text"></span><button type="button" class="llm-cancel-btn" id="llmCancelBtn"></button>';
    c.appendChild(el);
    var cb = el.querySelector('#llmCancelBtn');
    if (cb) { cb.textContent = t('toast.llmCancel'); cb.addEventListener('click', llmCancelTranslation); }
  }
  var tx = el.querySelector('.llm-progress-text');
  if (tx) tx.textContent = text; else el.textContent = text;
}
function llmProgressDone() { var el = document.getElementById('llmProgressToast'); if (el && el.parentNode) el.parentNode.removeChild(el); }

function llmStartTranslation() {
  if (llmTranslating) { showToast(t('toast.llmBusy'), 'info'); return; }
  var versionId = activeVersionId();
  if (!versionId) return;
  // ponytail: 翻译以 zh 槽为源 — en 是只读派生物, 在 en 视图下发起会拿错源数据, 直接引导切回.
  if (activeLang() !== 'zh') { showToast(t('toast.llmZhOnly'), 'info', 4000); return; }
  if (typeof collectLlmConfig === 'function') collectLlmConfig(); // 面板上未失焦的改动先落 prefs
  var cfg = resolveLlmConfig();
  if (!cfg.apiKey) { showToast(t('toast.llmNoKey'), 'info', 4000); return; }
  var ep = document.getElementById('editorPanel');
  if (ep && !ep.hidden) collectFormData(); // 编辑器未保存的改动先落 zh 槽
  ensureEnVariant(versionId); // 幂等: 已有 en 直接返回; 没有则注册 langs 并拷 zh 作初值
  var zh = loadZhData(versionId);
  if (!zh) { showToast(t('toast.llmNoData'), 'error', 4000); return; }
  var meta = normalizeEnMeta(loadEnMeta(versionId));
  var plan = buildTranslationPlan(zh, meta);
  if (!plan.pending.length) {
    // 全新鲜: 仍物化一次 (静态码表/glossary 可能刚改过), 不写 translations.
    var fresh = buildEnData(zh, meta);
    try { localStorage.setItem(dataKeyOf(versionId, 'en'), JSON.stringify(fresh.enData)); } catch (e) {}
    showToast(t('toast.llmUpToDate'), 'success', 3000);
    return;
  }
  var est = estimateCost(plan, cfg);
  var tokens = est.tokensIn + est.tokensOut;
  var msg = t('toast.llmPlan', { n: plan.pending.length, chars: plan.totalChars, tokens: tokens >= 1000 ? (tokens / 1000).toFixed(1) + 'k' : String(tokens) });
  if (est.price) msg += t('toast.llmPlanPrice', { price: est.price.toFixed(2) });
  showToast(msg, 'info', 6000);
  confirmLlmPrivacy(cfg).then(function (ok) { if (ok) llmRunTranslation(versionId, zh, meta, plan, cfg); });
}

function llmRunTranslation(versionId, zh, meta, plan, cfg) {
  llmTranslating = true;
  llmAbortCtrl = new AbortController();
  llmSetSwitchersDisabled(true);
  var batches = splitBatches(plan.pending);
  var adapter = LLM_ADAPTERS[cfg.format] || LLM_ADAPTERS.openai;
  var failedBatches = 0, abortAll = false, cancelled = false, bi = 0;
  function next() {
    if (abortAll || bi >= batches.length || llmAbortCtrl.signal.aborted) { finish(); return; }
    var batch = batches[bi]; bi++;
    llmProgressToast(t('toast.llmProgress', { x: bi, y: batches.length }));
    // ponytail: 串行发批 (design §7) — 简历总量小 (<20 批), 并发换来的 429 风险不值. signal 逐批透传 (取消=当前批中止).
    adapter.translate(batch, meta.glossary, cfg, llmAbortCtrl.signal).then(function (res) {
      var now = new Date().toISOString();
      batch.forEach(function (u) {
        if (res.translations[u.hash]) meta.translations[u.hash] = { src: u.text, dst: res.translations[u.hash], at: now };
      });
      // ponytail: 批落盘 = 断点续传 (design §7) — 关页/断网后重开, buildTranslationPlan 重算 pending 只剩未完成部分.
      // 落盘前重读 meta 合并 glossary (review#5 双保险, 按钮禁用之外): 翻译途中若 glossary 被改, 不覆盖用户新词.
      // overrides 同样重读合并 — 翻译进行中用户在 en 视图手改字段 (recordEnOverrides) 不被批落盘冲掉.
      var freshMeta = loadEnMeta(versionId);
      if (freshMeta && freshMeta.glossary) meta.glossary = freshMeta.glossary;
      if (freshMeta) meta.overrides = normalizeEnMeta(freshMeta).overrides;
      saveEnMeta(versionId, meta);
      next();
    }, function (err) {
      // ponytail: 取消不算失败批 — 当前批中止后直接收尾, 已入库批次保留 (断点续传).
      if (err && err.llmType === 'aborted') { cancelled = true; abortAll = true; next(); return; }
      failedBatches++;
      showToast(t('toast.llmBatchFail', { x: bi, msg: (err && err.message) || 'unknown' }), 'error', 6000);
      // ponytail: auth 无望重试整批中止; 其余单块失败跳过 — 已入库批次保留, 重跑只补缺口 (不整批重来).
      if (err && err.llmType === 'auth') abortAll = true;
      next();
    });
  }
  function finish() {
    // ponytail: 收尾整写前最后合并一次 — 翻译期间 recordEnOverrides/术语表面板可能刚写过 meta.
    var freshMeta2 = loadEnMeta(versionId);
    if (freshMeta2 && freshMeta2.glossary) meta.glossary = freshMeta2.glossary;
    if (freshMeta2 && freshMeta2.overrides) meta.overrides = normalizeEnMeta(freshMeta2).overrides;
    // ponytail: 孤儿 GC (design §5) — 源文已删的 hash 从 translations/overrides 清掉.
    var live = {};
    collectTranslatableUnits(zh).forEach(function (u) { live[u.hash] = true; });
    Object.keys(meta.translations).forEach(function (h) { if (!live[h]) delete meta.translations[h]; });
    Object.keys(meta.overrides).forEach(function (h) { if (!live[h]) delete meta.overrides[h]; });
    meta.sourceHash = computeSourceHash(zh);
    meta.provider = cfg.format; meta.model = cfg.model;
    meta.updatedAt = new Date().toISOString();
    meta.stats.runs = (meta.stats.runs || 0) + 1;
    meta.stats.chars = (meta.stats.chars || 0) + plan.totalChars;
    var built = buildEnData(zh, meta);
    var saved = true;
    try { localStorage.setItem(dataKeyOf(versionId, 'en'), JSON.stringify(built.enData)); }
    catch (e) { saved = false; if (typeof logError === 'function') logError('llm-save-en', e); }
    saveEnMeta(versionId, meta);
    llmTranslating = false;
    llmAbortCtrl = null;
    llmSetSwitchersDisabled(false);
    llmProgressDone();
    if (!saved) { showToast(t('toast.llmSaveFail'), 'error', 5000); return; }
    if (cancelled) { showToast(t('toast.llmCancelled'), 'info', 5000); return; }
    if (!failedBatches && !built.missing.length) {
      showToast(t('toast.llmDone'), 'success', 3000);
      setActiveVersion(versionId, 'en'); // 全绿自动切到 en; 有缺口则留在 zh 并 toast 引导
    } else {
      showToast(t('toast.llmDoneMissing', { n: built.missing.length + failedBatches }), 'info', 6000);
    }
  }
  next();
}

/* ---- 测试连接 (review#9 / design §6) — 复用 adapter.translate 发一条最小 ping, 不单独造 test().
   只发一个词, 不带简历内容, 不需要隐私确认; 成功=端点+Key+模型链路通 (译文内容不校验). ---- */
function llmTestConnection() {
  if (llmTranslating) { showToast(t('toast.llmBusy'), 'info'); return; }
  if (typeof collectLlmConfig === 'function') collectLlmConfig(); // 面板上未失焦的改动先落 prefs
  var cfg = resolveLlmConfig();
  if (!cfg.apiKey) { showToast(t('toast.llmNoKey'), 'info', 4000); return; }
  var btn = document.getElementById('llmTestBtn');
  if (btn) btn.disabled = true;
  showToast(t('toast.llmTesting'), 'info', 30000);
  var adapter = LLM_ADAPTERS[cfg.format] || LLM_ADAPTERS.openai;
  adapter.translate([{ hash: '00000000', text: '你好' }], {}, cfg).then(function () {
    showToast(t('toast.llmTestOk'), 'success', 3000);
  }, function (err) {
    showToast(t('toast.llmTestFail', { msg: (err && err.message) || 'unknown' }), 'error', 6000);
  }).then(function () { if (btn) btn.disabled = false; }, function () { if (btn) btn.disabled = false; });
}

/* ---- 术语表弹窗 (编辑器「术语表」按钮, 复用 styleModal 骨架) ---- */
function _glossaryRowHtml(zh, en) {
  return '<div class="glossary-row"><input type="text" data-glossary-zh value="' + esc(zh) + '" placeholder="' + esc(t('editor.llmGlossaryZh')) + '">'
    + '<input type="text" data-glossary-en value="' + esc(en) + '" placeholder="' + esc(t('editor.llmGlossaryEn')) + '">'
    + '<button type="button" class="module-action-btn module-action-remove" data-glossary-del title="">\u00d7</button></div>';
}
function llmOpenGlossaryPanel() {
  // ponytail: 翻译进行中拒开 (review#5) — 面板保存会整写 en_meta, 和批落盘互相覆盖; 按钮同时也被禁用, 这是双保险.
  if (llmTranslating) { showToast(t('toast.llmBusy'), 'info'); return; }
  var versionId = activeVersionId();
  if (!versionId) return;
  var zh = loadZhData(versionId) || { profile: {}, sections: [] };
  var meta = normalizeEnMeta(loadEnMeta(versionId));
  var rows = [];
  Object.keys(meta.glossary).forEach(function (k) { rows.push([k, meta.glossary[k]]); });
  if (!rows.length) guessGlossaryTerms(zh).forEach(function (term) { rows.push([term, '']); }); // 空表自动预填猜词
  // ponytail: 已覆盖字段只读列表 (backlog: overrides 闭环的 UI 面) — hash → 中文源文经 collectTranslatableUnits 反查
  // (override 只存 hash+译文, 不存源文); 源文已删的孤儿 hash 显示 hash 本身 (下次翻译 finish() 的 GC 会清).
  var srcByHash = {};
  collectTranslatableUnits(zh).forEach(function (u) { if (!srcByHash[u.hash]) srcByHash[u.hash] = u.text; });
  var ovKeys = Object.keys(meta.overrides);
  var ovHtml = '';
  if (ovKeys.length) {
    ovHtml = '<div class="override-block"><h4 class="override-title">' + esc(t('editor.llmOverridesTitle')) + '</h4>'
      + '<p class="prefs-hint">' + esc(t('editor.llmOverridesHint')) + '</p>'
      + ovKeys.map(function (h) {
        return '<div class="glossary-row override-row"><span class="override-src" title="">' + esc(srcByHash[h] || h) + '</span>'
          + '<span class="override-arrow">→</span><span class="override-dst">' + esc(meta.overrides[h]) + '</span>'
          + '<button type="button" class="module-action-btn module-action-remove" data-override-del="' + h + '" title="">×</button></div>';
      }).join('') + '</div>';
  }
  var html = '<p class="prefs-hint">' + esc(t('editor.llmGlossaryHint')) + '</p>'
    + '<p class="prefs-hint">' + esc(t('editor.llmOverridesNote')) + '</p>'
    + ovHtml
    + '<div id="glossaryRows">' + rows.map(function (r) { return _glossaryRowHtml(r[0], r[1]); }).join('') + '</div>'
    + '<div class="llm-actions"><button type="button" class="editor-btn" id="glossaryAddBtn">' + esc(t('editor.llmGlossaryAdd')) + '</button>'
    + '<button type="button" class="editor-btn primary" id="glossarySaveBtn">' + esc(t('chrome.save')) + '</button></div>';
  openStyleModal(t('editor.llmGlossaryTitle'), html);
  var body = document.getElementById('styleModalBody');
  if (!body) return;
  // ponytail: 用 onclick 赋值而非 addEventListener — styleModalBody 是共享静态元素, 每次开弹窗累加监听会重复触发保存.
  body.onclick = function (ev) {
    var odel = ev.target.closest('[data-override-del]');
    // ponytail: 移除覆盖即时落盘 (不等「保存」按钮 — 它只管术语表行); 移除的是钉住关系, en 槽现有文本不动,
    // 下次翻译物化时该字段恢复自动译文. 重读合并同 recordEnOverrides 约定.
    if (odel) {
      var h2 = odel.getAttribute('data-override-del');
      var m2 = normalizeEnMeta(loadEnMeta(versionId));
      if (m2.overrides[h2] !== undefined) { delete m2.overrides[h2]; saveEnMeta(versionId, m2); meta.overrides = m2.overrides; }
      var orow = odel.closest('.override-row'); if (orow) orow.parentNode.removeChild(orow);
      var oblock = body.querySelector('.override-block');
      if (oblock && !oblock.querySelector('.override-row')) oblock.parentNode.removeChild(oblock);
      showToast(t('toast.llmOverrideRemoved'), 'info', 3000);
      return;
    }
    var del = ev.target.closest('[data-glossary-del]');
    if (del) { var r = del.closest('.glossary-row'); if (r) r.parentNode.removeChild(r); return; }
    if (ev.target.closest('#glossaryAddBtn')) {
      var box = document.getElementById('glossaryRows');
      if (box) box.insertAdjacentHTML('beforeend', _glossaryRowHtml('', ''));
      return;
    }
    if (ev.target.closest('#glossarySaveBtn')) {
      var next = {};
      Array.prototype.forEach.call(document.querySelectorAll('#glossaryRows .glossary-row'), function (row) {
        var zi = row.querySelector('[data-glossary-zh]'), ei = row.querySelector('[data-glossary-en]');
        var k = zi ? zi.value.trim() : '', v = ei ? ei.value.trim() : '';
        if (k && v) next[k] = v; // ponytail: 空中文/空英文行丢弃 (预填猜词不填 = 不要这条)
      });
      var n = llmApplyGlossaryChange(zh, meta, next);
      saveEnMeta(versionId, meta);
      closeStyleModal();
      showToast(t('toast.llmGlossarySaved', { n: n }), 'success', 3600);
    }
  };
}
