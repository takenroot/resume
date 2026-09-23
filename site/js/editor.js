/* ===========================================================
   CV 简历网页 — 编辑器（表单构建 + CRUD + 事件绑定）
   =========================================================== */
function buildEditorForm() {
  if (!cvData) return; const ec = document.getElementById('editorContent'); if (!ec) return;
  const savedScrollTop = ec.scrollTop; // ponytail: 重建保滚动 — 拖拽/移动/增删触发的整表单重建不跳回顶部.
  // ponytail: en 槽「只读派生物」契约 (review major#2 短期方案) — en 视图下编辑器顶部常驻提示条:
  // 手改 en 会在下次翻译时被 buildEnData 全量物化覆盖, 专有名词引导去术语表.
  const enBanner = (typeof activeLang === 'function' && activeLang() === 'en')
    ? '<div class="en-derived-banner">' + esc(t('editor.enDerivedBanner')) + '</div>' : '';
  // ponytail: data-profile-heading 标记替代「h3 文本 === 个人信息」字面量比较 (scrollPreviewToSection) — 界面语言切换后仍命中.
  let hh = enBanner + buildEditorPrefs() + buildEditorLlm() + '<div class="editor-section collapsible-block" data-fixed-key="profile"><h3 data-profile-heading>' + t('editor.profile') + ' <button type="button" class="module-style-btn" data-style-modal="profile" aria-label="' + t('editor.profileStyleTitle') + '" title="' + t('editor.styleConfig') + '">⚙</button><button type="button" class="module-action-btn collapse-btn" data-action="toggle-fixed-collapse" title="' + t('editor.collapse') + '"></button></h3><div class="editor-module-body"><div class="editor-module-body-inner">' + buildProfileFields(cvData.profile) + '</div></div></div>';
  (cvData.sections || []).forEach(function (sec, idx) { hh += buildEditorSectionForm(sec, idx); });
  hh += '<div class="editor-add-section"><button type="button" class="editor-add-btn" id="addSectionBtn">' + t('editor.addSection') + '</button><div class="add-section-menu" id="addSectionMenu" hidden>' + Object.keys(SECTION_CONFIG).map(function (tp) { return '<button type="button" class="dropdown-item" data-add-type="' + tp + '">' + esc(defaultModuleTitle(tp) || tp) + '</button>'; }).join('') + '</div></div>';
  ec.innerHTML = hh;
  ec.scrollTop = savedScrollTop;
  restoreCollapseState();
  const ab = document.getElementById('addSectionBtn'), am = document.getElementById('addSectionMenu');
  if (ab && am) { ab.addEventListener('click', function (e) { e.stopPropagation(); am.hidden = !am.hidden; }); am.querySelectorAll('[data-add-type]').forEach(function (b) { b.addEventListener('click', function () { collectFormData(); cvData.sections.push(getDefaultSection(b.dataset.addType)); buildEditorForm(); }); }); }
  bindPrefChangeEvents();
  bindI18nPrefEvents();
}

// ponytail: 单一来源 — headerLabel / placeholder / liveSync label 刷新都走这个.
// 用户改过 sec.title 就用用户的 (他们会自定义模块名), 没改回退到 type 默认 label.
function moduleLabel(sec) { return sectionDisplayTitle(sec); }

// ponytail: 折叠记忆 — 签名键走 utils.js 纯函数, 这里补 SECTION_CONFIG 上下文 (默认 label / 首字段名).
function editorSectionSig(sec) { return sectionSig(sec, (SECTION_CONFIG[sec.type] || {}).label); }
function editorItemSigs(sec) { const cfg = SECTION_CONFIG[sec.type] || {}; return itemSigs(sec, cfg.label, cfg.fields && cfg.fields[0] && cfg.fields[0].n); }
// 每次 innerHTML 重建后按签名补 is-collapsed; 改名/删除导致匹配不上就自然展开, 不误折叠.
function restoreCollapseState() {
  if (!cvPrefs || !cvPrefs.collapsed) return;
  const secs = cvData.sections || [];
  document.querySelectorAll('.editor-section.editor-module').forEach(function (el) {
    const sec = secs[parseInt(el.dataset.sectionIndex, 10)];
    if (sec && cvPrefs.collapsed.sections.indexOf(editorSectionSig(sec)) >= 0) el.classList.add('is-collapsed');
  });
  document.querySelectorAll('.editor-item').forEach(function (el) {
    const sec = secs[parseInt(el.dataset.sectionIndex, 10)];
    if (!sec) return;
    const sig = editorItemSigs(sec)[parseInt(el.dataset.itemIndex, 10)];
    if (sig && cvPrefs.collapsed.items.indexOf(sig) >= 0) el.classList.add('is-collapsed');
  });
  document.querySelectorAll('[data-fixed-key]').forEach(function (el) {
    if ((cvPrefs.collapsed.fixed || []).indexOf(el.dataset.fixedKey) >= 0) el.classList.add('is-collapsed');
  });
}

function buildEditorSectionForm(sec, idx) {
  const cfg = SECTION_CONFIG[sec.type]; if (!cfg) return '';
  let hh = '<div class="editor-section editor-module" data-section-index="' + idx + '">';
  hh += '<div class="editor-module-header"><span class="module-type-label">' + esc(moduleLabel(sec)) + '</span><div class="module-actions">';
  // ponytail: 模块级样式弹窗 — 目前只有 education 有字段显隐开关, 其它模块不加按钮.
  if (sec.type === 'education') hh += '<button type="button" class="module-style-btn" data-style-modal="education" aria-label="' + t('editor.eduStyleTitle') + '" title="' + t('editor.styleConfig') + '">⚙</button>';
  hh += '<span class="drag-handle" draggable="true" data-drag="section" data-index="' + idx + '" title="' + t('editor.dragSort') + '">⠿</span>';
  hh += '<button type="button" class="module-action-btn collapse-btn" data-action="toggle-section-collapse" data-index="' + idx + '" title="' + t('editor.collapse') + '"></button>';
  hh += '<button type="button" class="module-action-btn" data-action="move-section-up" data-index="' + idx + '" title="' + t('editor.moveUp') + '"' + (idx === 0 ? ' disabled' : '') + '>↑</button>';
  hh += '<button type="button" class="module-action-btn" data-action="move-section-down" data-index="' + idx + '" title="' + t('editor.moveDown') + '"' + (idx === (cvData.sections || []).length - 1 ? ' disabled' : '') + '>↓</button>';
  hh += '<button type="button" class="module-action-btn module-action-remove" data-action="remove-section" data-index="' + idx + '" title="' + t('editor.removeSection') + '">×</button>';
  hh += '</div></div>';
  hh += '<div class="editor-module-body"><div class="editor-module-body-inner">';
  hh += '<div class="editor-field"><label>' + t('editor.sectionTitle') + '</label><input type="text" name="sectionTitle.' + idx + '" value="' + esc(sec.title || '') + '" placeholder="' + esc(defaultModuleTitle(sec.type)) + '"></div>';
  if (cfg.contentField && cfg.editorContent) { hh += cfg.editorContent(cfg.contentField === 'items' ? (sec.items || []) : (sec.content || '')).replace(/\{idx\}/g, idx); }
  else if (cfg.fields && cfg.fields.length > 0) { (sec.items || []).forEach(function (item, iIdx) { hh += buildItemCard(idx, iIdx, cfg.fields, item); }); hh += '<button type="button" class="editor-add-btn" data-add-item="' + idx + '">' + t('editor.addItem') + '</button>'; }
  hh += '</div></div></div>';
  return hh;
}

// ponytail: Markdown 快捷插入工具条 (backlog: 富文本低成本替代) — 所有条目/内容 textarea 上方的迷你条.
// 图标用文本/符号不引图标库; 点击行为在 bindEditorEvents 的 editorPanel 委托 ([data-md-tool]), 插入核心走 utils.js mdInsertSnippet.
function mdToolbarHtml() {
  return '<div class="md-toolbar">'
    + '<button type="button" class="md-tool-btn md-tool-bold" data-md-tool="bold" title="' + t('editor.mdBold') + '">B</button>'
    + '<button type="button" class="md-tool-btn" data-md-tool="list" title="' + t('editor.mdList') + '">\u2022</button>'
    + '<button type="button" class="md-tool-btn" data-md-tool="link" title="' + t('editor.mdLink') + '">\uD83D\uDD17</button>'
    + '</div>';
}

// ponytail: 把 buildItemCard 里的 if/else if 链抽成 dispatch, 加新类型 (radio/date 等) 只改这里.
// 支持的 f.t: 'select' / 'textarea' / 默认 input. f.a=true 数组字段自动 join('\n' 或 ', ').
// 是/否字段全部用 select (options: ['是', '否']) 替代 checkbox — UI 布局统一, value 是 string.
function renderItemFieldInput(f, v, name) {
  if (f.t === 'select') {
    // ponytail: 是/否字段归一后存 boolean, 比较前映射回 '是'/'否', 否则 false 时浏览器回退显示第一项 (是) 误导用户.
    // ponytail: 枚举存码字段 (degreeType 等) value=码, 显示走 codeLabel; 无映射的选项 (是/否, 语种) 原样显示.
    // ponytail: 值未设置时补空占位 option — 否则浏览器默认选中第一项, 一次保存就把「是」/fulltime 污染进数据 (空值省略的对称面).
    const sv = typeof v === 'boolean' ? (v ? '是' : '否') : v;
    const has = (f.options || []).indexOf(sv) >= 0;
    // ponytail: 是/否是界面语言 (enum.yes/no); 枚举存码走 codeLabel (内容语言); 语种等平台词汇走 codeLabel 透传.
    const optLabel = function (o) { return o === '是' ? t('enum.yes') : o === '否' ? t('enum.no') : codeLabel(f.n, o); };
    const opts = (has ? '' : '<option value="" selected>—</option>') + (f.options || []).map(function (o) { return '<option value="' + esc(o) + '"' + (sv === o ? ' selected' : '') + '>' + esc(optLabel(o)) + '</option>'; }).join('');
    return '<select name="' + name + '">' + opts + '</select>';
  }
  if (f.t === 'textarea') {
    const dv = f.a ? (Array.isArray(v) ? v.join('\n') : v) : v;
    // ponytail: 工具条紧邻 textarea 前置 — 委托处理靠 .md-toolbar 的 nextElementSibling 找回目标 textarea.
    return mdToolbarHtml() + '<textarea name="' + name + '"' + (f.p ? ' placeholder="' + esc(f.pk ? t(f.pk) : f.p) + '"' : '') + '>' + esc(dv || '') + '</textarea>';
  }
  // ponytail: 短标签类 (tags) 单行逗号分隔走 arrTok, 长列表 (highlights 等) textarea 每行一条走 arr (只按行拆, 不碰文中顿号).
  const dv = f.a ? (Array.isArray(v) ? v.join(/tags/i.test(f.n) ? ', ' : '\n') : v) : v;
  return '<input name="' + name + '" value="' + esc(dv || '') + '"' + (f.p ? ' placeholder="' + esc(f.pk ? t(f.pk) : f.p) + '"' : '') + '>';
}

function buildItemCard(si, ii, fields, item) {
  let hh = '<div class="editor-item" data-section-index="' + si + '" data-item-index="' + ii + '">';
  // ponytail: header 带首字段值 (公司/项目名/学校) — 折叠后 #N 认不出是哪条.
  const fv = fields[0] && item[fields[0].n];
  hh += '<div class="editor-item-header"><span>#' + (ii + 1) + (fv ? ' ' + esc(fv) : '') + '</span><div class="item-header-actions">';
  hh += '<span class="drag-handle" draggable="true" data-drag="item" data-section-index="' + si + '" data-item-index="' + ii + '" title="' + t('editor.dragSort') + '">⠿</span>';
  hh += '<button type="button" class="item-action-btn collapse-btn" data-action="toggle-item-collapse" title="' + t('editor.collapse') + '"></button>';
  hh += '<button type="button" class="item-action-btn" data-action="move-item-up" data-section-index="' + si + '" data-item-index="' + ii + '" title="' + t('editor.moveUp') + '"' + (ii === 0 ? ' disabled' : '') + '>↑</button>';
  hh += '<button type="button" class="item-action-btn" data-action="move-item-down" data-section-index="' + si + '" data-item-index="' + ii + '" title="' + t('editor.moveDown') + '">↓</button>';
  hh += '<button type="button" class="item-action-btn" data-action="copy-item" data-section-index="' + si + '" data-item-index="' + ii + '" title="' + t('editor.copyItem') + '">⧉</button>';
  hh += '<button type="button" class="editor-item-remove" data-section-index="' + si + '" data-item-index="' + ii + '" aria-label="' + t('editor.removeItem') + '">×</button></div></div>';
  hh += '<div class="editor-item-content"><div class="editor-item-content-inner">';
  fields.forEach(function (f) { hh += '<div class="editor-field"><label>' + esc(f.lk ? t(f.lk) : f.l) + '</label>' + renderItemFieldInput(f, item[f.n], 'item.' + si + '.' + ii + '.' + f.n) + '</div>'; });
  hh += '</div></div></div>';
  return hh;
}

function buildEditorPrefs() {
  const to = Object.entries(THEMES).map(function (kv) { return '<option value="' + kv[0] + '"' + (cvPrefs.theme === kv[0] ? ' selected' : '') + '>' + t('enum.theme.' + kv[0]) + '</option>'; }).join('');
  const so = Object.entries(FONT_SIZES).map(function (kv) { return '<option value="' + kv[0] + '"' + (cvPrefs.fontSize === kv[0] ? ' selected' : '') + '>' + t('enum.fontSize.' + kv[0]) + '</option>'; }).join('');
  const fo = Object.entries(FONT_FAMILIES).map(function (kv) { return '<option value="' + kv[0] + '"' + (cvPrefs.fontFamily === kv[0] ? ' selected' : '') + '>' + t('enum.fontFamily.' + kv[0]) + '</option>'; }).join('');
  const uo = ['zh', 'en'].map(function (l) { return '<option value="' + l + '"' + (uiLang() === l ? ' selected' : '') + '>' + (l === 'zh' ? '中文' : 'English') + '</option>'; }).join('');
  return '<div class="editor-section editor-section-prefs collapsible-block" data-fixed-key="prefs"><h3>' + t('editor.pagePrefs') + '<button type="button" class="module-action-btn collapse-btn" data-action="toggle-fixed-collapse" title="' + t('editor.collapse') + '"></button></h3><div class="editor-module-body"><div class="editor-module-body-inner"><div class="prefs-row"><div class="editor-field"><label>' + t('editor.theme') + '</label><select id="prefTheme">' + to + '</select></div><div class="editor-field"><label>' + t('editor.fontSize') + '</label><select id="prefFontSize">' + so + '</select></div><div class="editor-field"><label>' + t('editor.fontFamily') + '</label><select id="prefFontFamily">' + fo + '</select></div><div class="editor-field"><label>' + t('editor.uiLang') + '</label><select id="prefUiLang">' + uo + '</select></div></div><p class="prefs-hint">' + t('editor.printHint') + '</p></div></div></div>';
}

/* ---- AI 翻译配置面板 (管线已接线 site/js/llm.js; 本块只管 UI 与 cv_prefs.llm 偏好存储) ---- */
// ponytail: provider 预设两项 (design-llm-translate §0 CORS 结论) — openai=兼容端点默认 DeepSeek, claude=官方直连.
// OpenAI 官方不发 CORS 头不可浏览器直连, 不给预设; 用户可自填任何兼容网关.
const LLM_PRESETS = {
  openai: { baseURL: 'https://api.deepseek.com/chat/completions', model: 'deepseek-chat' },
  claude: { baseURL: 'https://api.anthropic.com/v1/messages', model: 'claude-sonnet-4-5' }
};
function llmCfg() { return (cvPrefs && cvPrefs.llm) || {}; }
function buildEditorLlm() {
  const c = llmCfg();
  const fmt = c.format === 'claude' ? 'claude' : 'openai';
  const ph = LLM_PRESETS[fmt];
  const po = ['openai', 'claude'].map(function (f) { return '<option value="' + f + '"' + (fmt === f ? ' selected' : '') + '>' + t(f === 'openai' ? 'editor.llmProviderOpenai' : 'editor.llmProviderClaude') + '</option>'; }).join('');
  return '<div class="editor-section editor-section-llm collapsible-block" data-fixed-key="llm"><h3>' + t('editor.llmTitle') + '<button type="button" class="module-action-btn collapse-btn" data-action="toggle-fixed-collapse" title="' + t('editor.collapse') + '"></button></h3><div class="editor-module-body"><div class="editor-module-body-inner">' +
    '<div class="editor-field"><label>' + t('editor.llmProvider') + '</label><select id="llmProvider">' + po + '</select></div>' +
    '<div class="editor-field"><label>' + t('editor.llmBaseUrl') + '</label><input type="text" id="llmBaseUrl" value="' + esc(c.baseURL || '') + '" placeholder="' + esc(ph.baseURL) + '"></div>' +
    '<div class="editor-field"><label>' + t('editor.llmModel') + '</label><input type="text" id="llmModel" value="' + esc(c.model || '') + '" placeholder="' + esc(ph.model) + '"></div>' +
    '<div class="editor-field"><label>' + t('editor.llmKey') + '</label><div class="llm-key-row"><input type="password" id="llmApiKey" value="' + esc(c.apiKey || '') + '" autocomplete="off">' +
    '<button type="button" class="editor-btn llm-key-btn" id="llmKeyVisBtn" title="' + t('editor.llmKeyShow') + '">\uD83D\uDC41</button>' +
    '<button type="button" class="editor-btn llm-key-btn" id="llmKeyClearBtn">' + t('editor.llmKeyClear') + '</button></div>' +
    '<p class="prefs-hint">' + t('editor.llmKeyHint') + '</p></div>' +
    '<div class="llm-actions"><button type="button" class="editor-btn" id="llmTestBtn">' + t('editor.llmTest') + '</button>' +
    '<button type="button" class="editor-btn" id="llmGlossaryBtn">' + t('editor.llmGlossary') + '</button>' +
    '<button type="button" class="editor-btn primary" id="llmTranslateBtn">' + t('editor.llmTranslate') + '</button></div></div></div></div>';
}
// ponytail: 空值省略 — 四项全空且 format 是默认 openai 时 llm 整个置 null (与 loadPrefs 归一对称).
function collectLlmConfig() {
  const g = function (id) { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
  const fmt = g('llmProvider') === 'claude' ? 'claude' : 'openai';
  const cfg = { format: fmt };
  if (g('llmBaseUrl')) cfg.baseURL = g('llmBaseUrl');
  if (g('llmModel')) cfg.model = g('llmModel');
  if (g('llmApiKey')) cfg.apiKey = g('llmApiKey'); // ponytail: apiKey 不过 trim 外的任何处理, 原样存本机.
  if (Object.keys(cfg).length === 1 && fmt === 'openai') cvPrefs.llm = null; else cvPrefs.llm = cfg;
  savePrefs();
}
function bindI18nPrefEvents() {
  const ul = document.getElementById('prefUiLang');
  // ponytail: 界面语言切换 — chrome 走 applyUiI18n 重扫 data-i18n, 编辑器动态内容必须重建表单才换 label;
  // renderCv 不需要重跑 (内容语言没变); 切换器文案随界面语言自愈 — select 的重建挂在 renderCv 钩子, liveSync 链路 50ms 内触发 (冒烟已验证).
  if (ul) ul.addEventListener('change', function () { cvPrefs.uiLang = ul.value === 'en' ? 'en' : 'zh'; savePrefs(); applyUiI18n(); buildEditorForm(); });
  ['llmProvider', 'llmBaseUrl', 'llmModel', 'llmApiKey'].forEach(function (id) {
    const el = document.getElementById(id); if (!el) return;
    el.addEventListener('change', function () {
      // ponytail: 换 provider 时, baseURL/model 若为空或仍是另一家默认值则跟随换新预设, 用户手改过的保留.
      if (id === 'llmProvider') {
        const p = LLM_PRESETS[el.value === 'claude' ? 'claude' : 'openai'];
        ['llmBaseUrl', 'llmModel'].forEach(function (fid) {
          const f = document.getElementById(fid); if (!f) return;
          const known = Object.keys(LLM_PRESETS).map(function (k) { return LLM_PRESETS[k][fid === 'llmBaseUrl' ? 'baseURL' : 'model']; });
          if (!f.value.trim() || known.indexOf(f.value.trim()) >= 0) f.value = p[fid === 'llmBaseUrl' ? 'baseURL' : 'model'];
        });
      }
      collectLlmConfig();
    });
  });
  // ponytail: Key 行工具 (design §6 / review#9) — 👁 只切 input type (password↔text) 不动存储;
  // 「清除」清空输入框后走 collectLlmConfig 落 prefs (空 apiKey + 空其余 → llm 整块置 null, 空值省略对称).
  const vib = document.getElementById('llmKeyVisBtn');
  if (vib) vib.addEventListener('click', function () {
    const ki = document.getElementById('llmApiKey'); if (!ki) return;
    const show = ki.type === 'password';
    ki.type = show ? 'text' : 'password';
    vib.title = t(show ? 'editor.llmKeyHide' : 'editor.llmKeyShow');
  });
  const kcb = document.getElementById('llmKeyClearBtn');
  if (kcb) kcb.addEventListener('click', function () {
    const ki = document.getElementById('llmApiKey'); if (ki) ki.value = '';
    collectLlmConfig();
    showToast(t('toast.llmKeyCleared'), 'success');
  });
  const gb = document.getElementById('llmGlossaryBtn'); if (gb) gb.addEventListener('click', openGlossaryPanel);
  const tb2 = document.getElementById('llmTranslateBtn'); if (tb2) tb2.addEventListener('click', startEnTranslation);
  const cb2 = document.getElementById('llmTestBtn'); if (cb2) cb2.addEventListener('click', llmTestConnection);
}
// ponytail: LLM 管线钩子 — 实现在 site/js/llm.js (llmStartTranslation/llmOpenGlossaryPanel), 按钮 id 与函数名即接口.
function startEnTranslation() { llmStartTranslation(); }
function openGlossaryPanel() { llmOpenGlossaryPanel(); }

// ponytail: 头部显示开关 — 可切的是「头部会渲染的字段」全集 (含 expectJobs 派生块和头像).
// 状态存 prefs.profileHidden (视图层), 不进 profile 数据, 不影响导出/平台填充.
// ponytail: 通用样式配置弹窗 — open 时现取 cvPrefs 渲染 body (checkbox 状态总是最新),
// 里面的开关仍走 document 级 change 委托 (data-vis / data-vis-avatar / data-vis-layout), 挪位置不影响逻辑.
function openStyleModal(title, bodyHtml) {
  const m = document.getElementById('styleModal'); if (!m) return;
  document.getElementById('styleModalTitle').textContent = title;
  document.getElementById('styleModalBody').innerHTML = bodyHtml;
  m.hidden = false;
}
function closeStyleModal() { const m = document.getElementById('styleModal'); if (m) m.hidden = true; }

// ponytail: 头像裁剪弹窗 — 状态 {ox,oy,iw,ih,fw,fh} 就是 prefs.avatarCrop 的原型;
// 拖拽/缩放/改框都只改这组数, 保存时原样存 prefs, 换算成 background 变量在 avatarCropVars (prefs.js).
// 拖拽暂存 (cropDrag*) 和元素引用是模块级变量 — 不污染 cropState (它要原样存 prefs), 也不每帧查 DOM.
let cropState = null, cropDragging = false, cropDragX = 0, cropDragY = 0, cropFrameEl = null, cropImgEl = null;
const CROP_FW = 260; // ponytail: 框宽对渲染无影响 (最终只吃比例 fh/fw), 固定常量, UI 不暴露.
function closeAvatarCrop() { const m = document.getElementById('avatarCropModal'); if (m) m.hidden = true; cropState = null; }
function clampCrop() {
  cropState.ox = Math.min(0, Math.max(cropState.fw - cropState.iw, cropState.ox));
  cropState.oy = Math.min(0, Math.max(cropState.fh - cropState.ih, cropState.oy));
}
function renderCrop() {
  if (!cropFrameEl || !cropImgEl) return;
  cropFrameEl.style.width = cropState.fw + 'px';
  cropFrameEl.style.height = cropState.fh + 'px';
  cropImgEl.style.width = cropState.iw + 'px';
  cropImgEl.style.transform = 'translate(' + cropState.ox + 'px, ' + cropState.oy + 'px)';
}
function syncCropFrame() { // 框高或缩放变了: 保持 zoom 倍率, 重算图片宽, 收拢偏移
  const zoom = parseFloat(document.getElementById('cropZoom').value) || 1;
  const base = Math.max(cropState.fw, cropState.fh * cropState.nat);
  cropState.iw = base * zoom;
  cropState.ih = cropState.iw / cropState.nat;
  clampCrop();
  renderCrop();
}
// ponytail: 形状挪进裁剪弹窗 — 1:1 形状 (圆形/正方形) 锁方框并禁用框高/比例按钮; 弹窗内切形状实时重锁.
function applyShapeToCropFrame() {
  const sq = avatarShapeIsSquare();
  if (sq) cropState.fh = cropState.fw;
  clampCrop();
  document.getElementById('cropFH').value = cropState.fh;
  document.getElementById('cropFH').disabled = sq;
  Array.from(document.querySelectorAll('[data-crop-ratio]')).forEach(function (b) { b.disabled = sq; });
  renderCrop();
}
function openAvatarCrop(url) {
  const m = document.getElementById('avatarCropModal'); if (!m) return;
  const probe = new Image();
  probe.onerror = function () { showToast(t('toast.avatarLoadFail'), 'info'); };
  probe.onload = function () {
    const nat = probe.naturalWidth / probe.naturalHeight, saved = cvPrefs.avatarCrop;
    if (!(nat > 0) || !isFinite(nat)) { showToast(t('toast.avatarSizeBad'), 'info'); return; } // ponytail: 无固有尺寸的 SVG 会报 0/0.
    // ponytail: 旧裁剪按 CROP_FW 等比缩放重放; 1:1 形状的锁框在 applyShapeToCropFrame 统一做.
    const fw = CROP_FW;
    const fh = saved ? Math.round(saved.fh * fw / saved.fw) : (avatarShapeIsSquare() ? fw : 364);
    if (saved) { const k = fw / saved.fw; cropState = { ox: saved.ox * k, oy: saved.oy * k, iw: saved.iw * k, ih: saved.ih * k, fw: fw, fh: fh, nat: nat }; }
    else { const base = Math.max(fw, fh * nat); cropState = { iw: base, ih: base / nat, ox: (fw - base) / 2, oy: 0, fw: fw, fh: fh, nat: nat }; } // ponytail: 顶对齐 — 与无裁剪时的 cover center top 一致, 「打开就保存」不变脸.
    clampCrop();
    cropImgEl.src = url;
    const sr = document.querySelector('input[data-vis-pref="avatarShape"][value="' + cvPrefs.avatarShape + '"]');
    if (sr) sr.checked = true;
    applyShapeToCropFrame();
    document.getElementById('cropZoom').value = (cropState.iw / Math.max(fw, cropState.fh * nat)).toFixed(2);
    renderCrop();
    m.hidden = false;
  };
  probe.src = url;
}

// ponytail: 教育背景显隐 — 抄 profileHidden 同模式, 存 prefs.eduHidden (视图层), 数据/导出不动.
function buildEduToggles() {
  return '<div class="editor-field"><label>' + t('editor.eduVisTitle') + '</label><div class="vis-toggles">' +
    '<label class="vis-toggle"><input type="checkbox" data-edu-vis="degreeType"' + (isEduShown('degreeType') ? ' checked' : '') + '>' + t('editor.eduVisDegree') + '</label>' +
    '<label class="vis-toggle"><input type="checkbox" data-edu-vis="isUnified"' + (isEduShown('isUnified') ? ' checked' : '') + '>' + t('editor.eduVisUnified') + '</label>' +
    '</div><p class="vis-hint">' + t('editor.eduVisHint') + '</p></div>';
}

// ponytail: 第二位是 i18n key (null = 不翻, 如 GitHub); wechat 用 editor.tglWechat (微信) 而非 field.wechat (微信号) — 文案本就不同.
const HEADER_TOGGLES = [['title', 'field.title'], ['workYears', 'field.workYears'], ['phone', 'field.phone'], ['email', 'field.email'], ['nativePlace', 'field.nativePlace'], ['jobStatus', 'field.jobStatus'], ['github', null], ['wechat', 'editor.tglWechat'], ['expectJobs', 'editor.tglExpectJobs'], ['expectIndustry', 'field.expectIndustry']];

// ponytail: 版式预设 — 只是 ⚙ 开关组合的一键套餐, 派生不存储: 当前开关值全匹配才点亮,
// 改任何细节后两个预设都不亮 (= 自定义), 零状态同步问题.
const HEADER_PRESETS = [
  ['modern', 'editor.presetModern', { showAvatar: true, nameAlign: 'left', essentialIcons: true, plainText: false }],
  ['plain', 'editor.presetPlain', { showAvatar: false, nameAlign: 'center', essentialIcons: false, plainText: true }]
];

// ponytail: 样式 radio 行 — label + 两/三选, name 带 pref. 前缀 (不匹配 collectFormData 白名单, 物理安全).
function styleRadioRow(label, pref, opts) {
  return '<div class="vis-toggles"><span class="vis-hint">' + label + '</span>' +
    opts.map(function (o) { return '<label class="vis-toggle"><input type="radio" name="pref.' + pref + '" data-vis-pref="' + pref + '" value="' + o[0] + '"' + (cvPrefs[pref] === o[0] ? ' checked' : '') + '>' + o[1] + '</label>'; }).join('') + '</div>';
}

function buildVisToggles() {
  return '<div class="editor-field"><label>' + t('editor.presetTitle') + '</label><div class="vis-toggles">' +
    HEADER_PRESETS.map(function (pr) {
      const on = Object.keys(pr[2]).every(function (k) { return cvPrefs[k] === pr[2][k]; });
      return '<label class="vis-toggle"><input type="radio" name="headerPreset" data-vis-preset="' + pr[0] + '"' + (on ? ' checked' : '') + '>' + t(pr[1]) + '</label>';
    }).join('') +
    '</div><p class="vis-hint">' + t('editor.presetHint') + '</p></div>' +
    '<div class="editor-field"><label>' + t('editor.headerVis') + '</label><div class="vis-toggles">' +
    HEADER_TOGGLES.map(function (tg) { return '<label class="vis-toggle"><input type="checkbox" data-vis="' + tg[0] + '"' + (isProfileShown(tg[0]) ? ' checked' : '') + '>' + (tg[1] ? t(tg[1]) : 'GitHub') + '</label>'; }).join('') +
    '<label class="vis-toggle"><input type="checkbox" data-vis-avatar' + (cvPrefs.showAvatar !== false ? ' checked' : '') + '>' + t('editor.tglAvatar') + '</label>' +
    '</div><p class="vis-hint">' + t('editor.headerVisHint') + '</p></div>' +
    '<div class="editor-field"><label>' + t('editor.detailStyle') + '</label>' +
    '<div class="vis-toggles"><span class="vis-hint">' + t('editor.essentialLayout') + '</span>' +
    '<label class="vis-toggle"><input type="radio" name="essentialLayout" data-vis-layout="flow"' + (cvPrefs.essentialLayout !== 'grid' ? ' checked' : '') + '>' + t('editor.layoutFlow') + '</label>' +
    '<label class="vis-toggle"><input type="radio" name="essentialLayout" data-vis-layout="grid"' + (cvPrefs.essentialLayout === 'grid' ? ' checked' : '') + '>' + t('editor.layoutGrid') + '</label>' +
    '</div>' +
    styleRadioRow(t('editor.nameAlign'), 'nameAlign', [['left', t('editor.alignLeft')], ['center', t('editor.alignCenter')]]) +
    styleRadioRow(t('editor.pillDensity'), 'pillDensity', [['compact', t('editor.densityCompact')], ['loose', t('editor.densityLoose')]]) +
    '<div class="vis-toggles"><span class="vis-hint">' + t('editor.misc') + '</span>' +
    '<label class="vis-toggle"><input type="checkbox" data-vis-plain' + (cvPrefs.plainText === true ? ' checked' : '') + '>' + t('editor.plainText') + '</label>' +
    '<label class="vis-toggle"><input type="checkbox" data-vis-icons' + (cvPrefs.essentialIcons !== false ? ' checked' : '') + '>' + t('editor.essentialIcons') + '</label>' +
    '<label class="vis-toggle"><input type="checkbox" data-vis-rule' + (cvPrefs.headerRule === true ? ' checked' : '') + '>' + t('editor.headerRule') + '</label>' +
    '</div></div>';
}

function buildProfileFields(profile) {
  const av = profile && profile.avatar ? profile.avatar : '';
  const localAvatar = av ? av : loadAvatar(); // ponytail: 头像槽已绑版本 id (data.js avatarKey), 不再按姓名查.
  const hasLocalAvatar = !!loadAvatar();
  // ponytail: 隐藏字段 (currentSalary 等) 不在 PROFILE_FIELDS 里出现, 用户手写 JSON 才能填. cv-autofill 引擎读 schema.json 知道存在.
  // ponytail: 头部显示开关组已挪进 ⚙ 样式弹窗 (openStyleModal + buildVisToggles), 编辑区只留数据字段.
  let hh = '';
  hh += '<div class="editor-field editor-field-avatar"><label>' + t('field.avatar') + '</label><div class="avatar-upload"><div class="avatar-preview" id="avatarPreview" title="' + t('editor.avatarCropTip') + '" style="' + (localAvatar ? "background-image: url('" + esc(localAvatar) + "')" : '') + '"></div><div class="avatar-upload-inputs"><input type="file" id="avatarFileInput" accept="image/*">' + (hasLocalAvatar ? '<button type="button" class="editor-btn" id="clearAvatarBtn" style="font-size:12px;padding:4px 8px">' + t('editor.clearAvatar') + '</button>' : '') + '<input type="text" name="profile.avatar" value="' + esc(av) + '" placeholder="' + t('editor.avatarUrlPh') + '"><p style="font-size:11px;color:var(--text-soft);margin:0">' + t('editor.avatarHint') + '</p></div></div></div>'; // ponytail: 第 4 个 </div> 关 editor-field-avatar — 历史遗漏, div 平衡长期靠外层拼接收尾碰巧吸收 (2026-09 个人信息折叠化时爆雷: 后续模块被吞进 profile 区块). // ponytail: hint 必须在 inputs 列内 — 放 .avatar-upload 直接子级会变成 flex 行第三项挤扁输入列.
  hh += PROFILE_FIELDS.filter(function (f) { return !f.custom; }).map(function (f) { return '<div class="editor-field"><label>' + esc(f.lk ? t(f.lk) : f.l) + '</label>' + renderProfileFieldInput(f, profile) + '</div>'; }).join('');
  // ponytail: expectJobs 单对象 (schema v2 去掉 wrap1 数组包装), 编辑器拍平.
  // 2026-08: expectSalary/expectCities 独立字段已删, 头部展示从 expectJobs 派生 (renderer.js renderHeaderExtra).
  const ej = (profile && profile.expectJobs) || {};
  const ejs = ej.salary || {};
  hh += '<div class="editor-field"><label>' + t('editor.expectTitle') + '</label><div class="expect-salary-row">' +
    '<input type="text" name="expectJobs.title" value="' + esc(ej.title || '') + '" placeholder="' + t('editor.expectTitlePh') + '">' +
    // ponytail: jobType 选项值是中文数据 (平台词汇表), 显示按内容语言 (jobTypeLabel), value 不动.
    '<select name="expectJobs.jobType">' + ['', '全职', '兼职', '实习'].map(function (o) { return '<option value="' + o + '"' + ((ej.jobType || '') === o ? ' selected' : '') + '>' + (o ? esc(jobTypeLabel(o)) : t('editor.jobTypePh')) + '</option>'; }).join('') + '</select>' +
    '<input type="number" name="expectJobs.salaryLow" value="' + esc(ejs.low !== undefined ? ejs.low : '') + '" placeholder="' + t('editor.salaryLowPh') + '" min="0">' +
    '<span> - </span>' +
    '<input type="number" name="expectJobs.salaryHigh" value="' + esc(ejs.high !== undefined ? ejs.high : '') + '" placeholder="' + t('editor.salaryHighPh') + '" min="0">' +
    '</div></div>';
  hh += '<div class="editor-field"><label>' + t('editor.expectCities') + '</label><textarea name="expectJobs.cities">' + esc((Array.isArray(ej.cities) ? ej.cities.join('\n') : '') || '') + '</textarea></div>';
  return hh;
}

// ponytail: profile 字段的 input 拼接抽到顶层, 跟 renderItemFieldInput 对称.
// 支持的 f.t: 'select' / 'date' / 'textarea' (f.a 数组 join('\n')) / 默认 text. value 走 esc, 走 profile[f.n] 读现值.
function renderProfileFieldInput(f, profile) {
  const v = profile && profile[f.n];
  if (f.t === 'select') {
    const has = (f.options || []).indexOf(v) >= 0;
    const opts = (has ? '' : '<option value="" selected>—</option>') + (f.options || []).map(function (o) { return '<option value="' + esc(o) + '"' + (v === o ? ' selected' : '') + '>' + esc(codeLabel(f.n, o)) + '</option>'; }).join('');
    return '<select name="profile.' + f.n + '">' + opts + '</select>';
  }
  if (f.t === 'textarea') {
    const dv = f.a && Array.isArray(v) ? v.join('\n') : v;
    return '<textarea name="profile.' + f.n + '"' + (f.p ? ' placeholder="' + esc(f.pk ? t(f.pk) : f.p) + '"' : '') + '>' + esc(dv || '') + '</textarea>';
  }
  return '<input type="' + (f.t === 'date' ? 'date' : 'text') + '" name="profile.' + f.n + '" value="' + esc(v || '') + '"' + (f.p ? ' placeholder="' + esc(f.pk ? t(f.pk) : f.p) + '"' : '') + '>';
}

// ponytail: 复合字段通用收集器 — 按 PROFILE_COMPOSITES 声明读 input (名字 = "复合名.后缀"),
// 类型 n=number / lines=每行一条数组, 可选目标路径 ('salary.low'). 空值叶子不落盘 (''/空数组直接跳过),
// 全空返回 undefined (调用端 delete). number 0 是合法薪资, 不当空值.
function collectComposite(name, spec, root) {
  const out = {}; let any = false;
  spec.fields.forEach(function (fd) {
    const el = root.querySelector('[name="' + name + '.' + fd[0] + '"]'); if (!el) return;
    let v = el.value;
    if (fd[1] === 'n') { if (v === '') return; v = Number(v); }
    else if (fd[1] === 'lines') { v = arrTok(v); if (v.length === 0) return; } // ponytail: 城市名不含顿号, tok 拆法兼容「北京、上海」粘贴
    if (v === '' || v === undefined) return;
    const path = (fd[2] || fd[0]).split('.');
    let cur = out; for (let i = 0; i < path.length - 1; i++) { cur[path[i]] = cur[path[i]] || {}; cur = cur[path[i]]; }
    cur[path[path.length - 1]] = v;
    any = true;
  });
  if (!any) return undefined;
  return out;
}

function collectFormData(opts) {
  const ec = document.getElementById('editorContent'); if (!ec) return;
  const nd = { profile: Object.assign({}, cvData.profile || {}), sections: cvData.sections ? cvData.sections.map(function (s) {
    // ponytail: Object.assign 是浅拷, sections[i].items 仍指向原数组. 若两份 sections 共用
    // 同一个 items 引用 (历史数据/外部导入异常), push 会越界加到所有共用方. 用 slice 拆掉
    // 数组级引用即可, 内部对象仍共享 — collectFormData 只在已有 item 上写字段, 不替换对象本身.
    const copy = Object.assign({}, s);
    if (Array.isArray(s.items)) copy.items = s.items.slice();
    return copy;
  }) : [] };
  const pSpecs = {}; PROFILE_FIELDS.forEach(function (f) { pSpecs[f.n] = f; });
  ec.querySelectorAll('[name^="profile."]').forEach(function (el) {
    const key = el.name.slice('profile.'.length);
    const spec = pSpecs[key];
    // ponytail: 白名单 — 未声明的 profile.* 输入不进数据. 复合字段 input 用 "复合名.后缀" (不带 profile. 前缀), 物理隔开.
    if (!spec) return;
    nd.profile[key] = spec.a ? arr(el.value) : el.value;
  });
  Object.keys(PROFILE_COMPOSITES).forEach(function (cn) {
    const out = collectComposite(cn, PROFILE_COMPOSITES[cn], ec);
    if (out === undefined) delete nd.profile[cn]; else nd.profile[cn] = out;
  });
  ec.querySelectorAll('[name^="sectionTitle."]').forEach(function (el) { const i = parseInt(el.name.split('.')[1], 10); if (nd.sections[i]) nd.sections[i].title = el.value; });
  ec.querySelectorAll('[name^="sectionSummary."]').forEach(function (el) { const i = parseInt(el.name.split('.')[1], 10); if (nd.sections[i]) {
    // ponytail: 默认占位 items: [""], 空 textarea 经过 filter(Boolean) 会变成 [], 让新建的空
    // summary 模块在首次 collectFormData 后被预览当成空模块隐藏掉. 若原 items 是 [""] 占位且
    // 用户没输入, 保留原 items; 否则按行切.
    const orig = cvData.sections[i] && cvData.sections[i].items;
    const isPlaceholder = orig && orig.length === 1 && orig[0] === '';
    if (el.value === '' && isPlaceholder) { /* keep nd.sections[i].items as-is (shallow copy of [""]) */ }
    else nd.sections[i].items = el.value.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
  } });
  ec.querySelectorAll('[name^="sectionText."]').forEach(function (el) { const i = parseInt(el.name.split('.')[1], 10); if (nd.sections[i]) nd.sections[i].content = el.value; });
  ec.querySelectorAll('[name^="item."]').forEach(function (el) {
    const ps = el.name.split('.'), si = parseInt(ps[1], 10), ii = parseInt(ps[2], 10), fi = ps[3];
    if (!nd.sections[si]) return;
    if (!nd.sections[si].items) nd.sections[si].items = [];
    if (!nd.sections[si].items[ii]) nd.sections[si].items[ii] = {};
    // ponytail: 统一走 el.value (input/textarea/select/select 是-否). checkbox 全部改 select 是/否 后不再有 el.type 区分.
    nd.sections[si].items[ii][fi] = el.value;
  });
  (nd.sections || []).forEach(function (s) {
    const cfg = SECTION_CONFIG[s.type];
    // ponytail: contentField 模块 (summary/text) 无 item 对象, 跳过数组字段归一.
    if (!cfg || cfg.contentField) return;
    const arrKeys = arrFieldsOf(cfg);
    (s.items || []).forEach(function (item) {
      arrKeys.forEach(function (f) { if (item[f.n] && typeof item[f.n] === 'string') item[f.n] = (f.tok ? arrTok : arr)(item[f.n]); });
    });
  });
  cvData = nd;
  // ponytail: 统一归一 select 是/否 → boolean, 跟 loadCvData 一致, 避免老 string / 新 boolean 混在 localStorage.
  normalizeYesNoFields(cvData);
  // ponytail: 空值省略 (同 normalizeSavedData 收尾) — 编辑器清空字段后数据里立即消失, 不等下次 load.
  if (cvData.profile) stripEmpties(cvData.profile);
  (cvData.sections || []).forEach(function (s) { (s.items || []).forEach(function (it) { if (it && typeof it === 'object') stripEmpties(it); }); });
  if (!(opts && opts.skipSave)) saveCvData();
}
let liveSyncTimer = null;
function liveSyncPreview() {
  if (liveSyncTimer) clearTimeout(liveSyncTimer);
  liveSyncTimer = setTimeout(function () {
    collectFormData({ skipSave: true });
    // ponytail: 同步更新编辑器里 module-type-label — 用户改了 sec.title 后 headerLabel 跟着变,
    // 避免视觉上 "label 跟 title 输入框内容不一致". 只改文字, 不重建 DOM, 保留 input focus.
    (cvData.sections || []).forEach(function (s, i) {
      const mod = document.querySelector('.editor-section.editor-module[data-section-index="' + i + '"]');
      if (mod) { const lb = mod.querySelector('.module-type-label'); if (lb) lb.textContent = moduleLabel(s); }
    });
    renderCv();
    syncResumeLayout();
    const focused = document.activeElement;
    if (focused && focused.matches && focused.matches('input, textarea, select')) scrollPreviewToSection(focused);
  }, 50);
}
function scrollPreviewToSection(input) { if (!input || !input.closest) return; const section = input.closest('.editor-section'); if (!section) return; if (section.classList.contains('editor-section-prefs')) return; let el = null; const itemMatch = (input.name || '').match(/^item\.(\d+)\.(\d+)\./); if (itemMatch) { const items = document.querySelectorAll('.resume-pages .resume-section[data-section-index="' + itemMatch[1] + '"] [data-render-list] > *'); el = items[parseInt(itemMatch[2], 10)] || null; } else { const dataIdx = section.dataset.sectionIndex; if (dataIdx !== undefined) el = document.querySelector('.resume-pages .resume-section[data-section-index="' + dataIdx + '"]'); else { if (section.querySelector('[data-profile-heading]')) el = document.querySelector('.resume-pages .resume-header'); } } if (!el) return; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.remove('preview-highlight'); void el.offsetWidth; el.classList.add('preview-highlight'); }

function openEditor() { const ep = document.getElementById('editorPanel'), mb = document.getElementById('menuBtn'); if (!ep) return; ep.hidden = false; ep.classList.add('is-open'); if (mb) mb.textContent = '×'; buildEditorForm(); updateStageSize(); }
function closeEditor() { const ep = document.getElementById('editorPanel'), mb = document.getElementById('menuBtn'); if (!ep) return; ep.classList.remove('is-open'); ep.hidden = true; if (mb) mb.textContent = '☰'; renderCv(); syncResumeLayout(); updateStageSize(); }
function toggleEditor() { const ep = document.getElementById('editorPanel'); if (!ep) return; if (ep.classList.contains('is-open')) closeEditor(); else openEditor(); }
function closeAllDropdowns() { document.querySelectorAll('.dropdown.open').forEach(function (d) { d.classList.remove('open'); }); const m = document.getElementById('addSectionMenu'); if (m) m.hidden = true; }

function moveSection(idx, dir) { collectFormData(); const ni = idx + dir; if (ni < 0 || ni >= cvData.sections.length) return; const t = cvData.sections[idx]; cvData.sections[idx] = cvData.sections[ni]; cvData.sections[ni] = t; saveCvData(); applySectionReorderDom(idx, ni); renderCv(); syncResumeLayout(); }
function removeSection(idx) { collectFormData(); if (!confirm(t('confirm.removeSection'))) return; cvData.sections.splice(idx, 1); saveCvData(); buildEditorForm(); }
function addItem(idx) { collectFormData(); const s = cvData.sections[idx]; if (!s) return; if (!s.items) s.items = []; s.items.push(getDefaultItem(s.type)); saveCvData(); buildEditorForm(); }
function removeItem(si, ii) { collectFormData(); const s = cvData.sections[si]; if (!s || !s.items) return; if (!confirm(t('confirm.removeItem'))) return; s.items.splice(ii, 1); saveCvData(); buildEditorForm(); }
function moveItem(si, ii, dir) { collectFormData(); const items = (cvData.sections[si] || {}).items; if (!items) return; const ni = ii + dir; if (ni < 0 || ni >= items.length) return; const t = items[ii]; items[ii] = items[ni]; items[ni] = t; saveCvData(); applyItemReorderDom(si, ii, ni); renderCv(); syncResumeLayout(); }
function copyItem(si, ii) { collectFormData(); const s = cvData.sections[si]; if (!s || !s.items) return; const clone = JSON.parse(JSON.stringify(s.items[ii])); s.items.splice(ii + 1, 0, clone); saveCvData(); buildEditorForm(); }

// ponytail: 新建模块不回填默认中文 title (design-i18n-audit §4.2) — title 空即缺省, 渲染/编辑器按内容语言出 module.*.
function getDefaultSection(type) { let cfg = SECTION_CONFIG[type]; if (!cfg) cfg = SECTION_CONFIG.experience; if (cfg.defaultSection) return cfg.defaultSection(); return { type: type, items: [JSON.parse(JSON.stringify(cfg.defaultItem))] }; }
function getDefaultItem(type) { const cfg = SECTION_CONFIG[type]; return cfg && cfg.defaultItem ? JSON.parse(JSON.stringify(cfg.defaultItem)) : {}; }

/* ponytail: 拖拽排序 — HTML5 DnD, 只有手柄 .drag-handle draggable, 事件走 document 委托 (innerHTML 重建不掉绑定).
   触屏不支持 HTML5 DnD, ↑↓ 按钮保留作兜底. 源信息存模块级变量 — dragover 阶段浏览器不让读 dataTransfer 数据.
   条目只允许同模块内拖 (跨模块 type schema 不同, 明确不做). */
let dndSrc = null; // {kind:'section'|'item', si, ii}
function dndCard(el, kind) { return el && el.closest ? el.closest(kind === 'section' ? '.editor-section.editor-module' : '.editor-item') : null; }
/* ponytail: 重排 DOM 更新策略 — 不再 buildEditorForm 全量重建 (整面板闪烁/丢焦点/打断折叠动画),
   改「物理挪节点 + 区间局部重渲染 + FLIP 位移动画」. 事件全部走 editorPanel/document 委托,
   局部替换节点无需重新绑定; 折叠态由 restoreCollapseState 按签名回放 (no-anim 抑制过渡防闪).
   FLIP (First-Last-Invert-Play): DOM 瞬移后 transform 补偿回旧位置再放掉 — 只动 transform 不触发
   layout, 与 Vue <TransitionGroup>/dnd-kit 同原理. */
function editorModuleEls() { return Array.prototype.slice.call(document.querySelectorAll('#editorContent .editor-section.editor-module')); }
function flipPlay(els, firstTops) {
  els.forEach(function (el, i) {
    if (!el || firstTops[i] === undefined) return;
    const dy = firstTops[i] - el.getBoundingClientRect().top;
    if (Math.abs(dy) < 1) return;
    el.style.transition = 'none';
    el.style.transform = 'translateY(' + dy + 'px)';
  });
  void document.body.offsetHeight; // 强制 reflow 让 inverted 状态先生效
  els.forEach(function (el) {
    if (!el || !el.style.transform) return;
    el.style.transition = 'transform 200ms var(--ui-ease, ease)';
    el.style.transform = '';
    el.addEventListener('transitionend', function h() { el.style.transition = ''; el.removeEventListener('transitionend', h); });
  });
}
// perm[newIdx] = oldIdx (move 语义: 摘除 from 插到 to)
function reorderPerm(from, to, len) { const p = []; for (let i = 0; i < len; i++) p.push(i); const m = p.splice(from, 1)[0]; p.splice(to, 0, m); return p; }

// 数据已在 cvData 里重排完毕再调用: 把 DOM 挪到一致 + 重渲染受影响区间.
function applySectionReorderDom(from, to) {
  const mods = editorModuleEls();
  if (mods.length !== (cvData.sections || []).length) { buildEditorForm(); return; } // 防御: 结构不符回退全量
  const first = mods.map(function (el) { return el.getBoundingClientRect().top; });
  const node = mods[from];
  if (to > from) mods[to].after(node); else mods[to].before(node);
  const lo = Math.min(from, to), hi = Math.max(from, to);
  const ec = document.getElementById('editorContent');
  ec.classList.add('no-anim');
  const fresh = editorModuleEls(); // 新顺序: fresh[i] 对应 cvData.sections[i]
  for (let i = lo; i <= hi; i++) {
    const tmp = document.createElement('div');
    tmp.innerHTML = buildEditorSectionForm(cvData.sections[i], i);
    fresh[i].replaceWith(tmp.firstElementChild);
  }
  restoreCollapseState();
  void ec.offsetHeight;
  ec.classList.remove('no-anim');
  const perm = reorderPerm(from, to, mods.length);
  flipPlay(editorModuleEls(), perm.map(function (o) { return first[o]; }));
}

function applyItemReorderDom(si, from, to) {
  const sec = cvData.sections[si];
  const cfg = sec && SECTION_CONFIG[sec.type];
  const mod = editorModuleEls()[si];
  if (!cfg || !cfg.fields || !mod) { buildEditorForm(); return; }
  const items = Array.prototype.slice.call(mod.querySelectorAll('.editor-item'));
  if (items.length !== (sec.items || []).length) { buildEditorForm(); return; }
  const first = items.map(function (el) { return el.getBoundingClientRect().top; });
  const node = items[from];
  if (to > from) items[to].after(node); else items[to].before(node);
  const lo = Math.min(from, to), hi = Math.max(from, to);
  const ec = document.getElementById('editorContent');
  ec.classList.add('no-anim');
  const fresh = Array.prototype.slice.call(mod.querySelectorAll('.editor-item'));
  for (let i = lo; i <= hi; i++) {
    const tmp = document.createElement('div');
    tmp.innerHTML = buildItemCard(si, i, cfg.fields, sec.items[i]);
    fresh[i].replaceWith(tmp.firstElementChild);
  }
  restoreCollapseState();
  void ec.offsetHeight;
  ec.classList.remove('no-anim');
  const perm = reorderPerm(from, to, items.length);
  flipPlay(Array.prototype.slice.call(mod.querySelectorAll('.editor-item')), perm.map(function (o) { return first[o]; }));
}

function dndCleanup() { dndSrc = null; document.querySelectorAll('.drag-over-top, .drag-over-bottom, .dragging').forEach(function (el) { el.classList.remove('drag-over-top', 'drag-over-bottom', 'dragging'); }); }
function onDragStart(ev) {
  const h = ev.target && ev.target.closest ? ev.target.closest('.drag-handle') : null; if (!h || !ev.dataTransfer) return;
  if (h.dataset.drag === 'section') dndSrc = { kind: 'section', si: parseInt(h.dataset.index, 10) };
  else dndSrc = { kind: 'item', si: parseInt(h.dataset.sectionIndex, 10), ii: parseInt(h.dataset.itemIndex, 10) };
  const card = dndCard(h, dndSrc.kind); if (card) card.classList.add('dragging');
  ev.dataTransfer.effectAllowed = 'move';
  ev.dataTransfer.setData('text/plain', ''); // ponytail: Firefox 不 setData 不起拖.
}
function dndClearIndicators() { document.querySelectorAll('.drag-over-top, .drag-over-bottom').forEach(function (el) { el.classList.remove('drag-over-top', 'drag-over-bottom'); }); }
// ponytail: 落点换算收敛一处 — dragover 亮线判断与 drop 实际重排共用, 防两处规则漂移.
// 落点 == 源当前位置 (源卡自身上/下方、相邻原位) 返回 from, 调用方据此不亮线/不重排.
function dndResolveTarget(card, after) {
  if (dndSrc.kind === 'section') return { from: dndSrc.si, to: dndInsertIndex(dndSrc.si, parseInt(card.dataset.sectionIndex, 10), after, (cvData.sections || []).length) };
  const items = ((cvData.sections || [])[dndSrc.si] || {}).items || [];
  return { from: dndSrc.ii, to: dndInsertIndex(dndSrc.ii, parseInt(card.dataset.itemIndex, 10), after, items.length) };
}
function onDragOver(ev) {
  if (!dndSrc) return;
  const card = dndCard(ev.target, dndSrc.kind);
  // 落在空隙/源卡/原位: 不亮线不允许 drop — 原位 no-op 亮线会让用户以为「拖这能生效」.
  if (!card) { dndClearIndicators(); return; }
  const si = parseInt(card.dataset.sectionIndex, 10);
  if (dndSrc.kind === 'item' && si !== dndSrc.si) { dndClearIndicators(); return; }
  const r = card.getBoundingClientRect(), after = ev.clientY > r.top + r.height / 2;
  const tgt = dndResolveTarget(card, after);
  if (tgt.to === tgt.from) { dndClearIndicators(); return; }
  dndClearIndicators();
  card.classList.add(after ? 'drag-over-bottom' : 'drag-over-top');
  ev.dataTransfer.dropEffect = 'move';
  ev.preventDefault(); // ponytail: 不 preventDefault 浏览器禁止 drop.
}
function onDrop(ev) {
  if (!dndSrc) return;
  const card = dndCard(ev.target, dndSrc.kind); if (!card) { dndCleanup(); return; }
  const si = parseInt(card.dataset.sectionIndex, 10);
  if (dndSrc.kind === 'item' && si !== dndSrc.si) { dndCleanup(); return; }
  ev.preventDefault();
  const r = card.getBoundingClientRect(), after = ev.clientY > r.top + r.height / 2;
  const tgt = dndResolveTarget(card, after);
  if (tgt.to === tgt.from) { dndCleanup(); return; } // 原位 drop 静默短路, 不重建不闪烁
  collectFormData();
  const si2 = dndSrc.si;
  if (dndSrc.kind === 'section') reorderArray(cvData.sections, tgt.from, tgt.to);
  else reorderArray(cvData.sections[si2].items, tgt.from, tgt.to);
  const kind = dndSrc.kind;
  dndCleanup(); saveCvData();
  if (kind === 'section') applySectionReorderDom(tgt.from, tgt.to); else applyItemReorderDom(si2, tgt.from, tgt.to);
  renderCv(); syncResumeLayout(); // ponytail: 拖拽重排实时刷预览 (此前只存数据, 要等下一次输入事件才渲染).
}
function bindEditorEvents() {
  document.getElementById('closeEditor') && document.getElementById('closeEditor').addEventListener('click', closeEditor);
  document.getElementById('menuBtn') && document.getElementById('menuBtn').addEventListener('click', toggleEditor);
  document.getElementById('saveData') && document.getElementById('saveData').addEventListener('click', function () { collectFormData(); closeEditor(); });
  // ponytail: 弹窗开着时 Esc 只关弹窗 (由下方另一个监听处理), 不连带收编辑器面板.
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { const cm = document.getElementById('avatarCropModal'), sm = document.getElementById('styleModal'); if ((cm && !cm.hidden) || (sm && !sm.hidden)) return; const ep = document.getElementById('editorPanel'); if (ep && ep.classList.contains('is-open')) closeEditor(); } });
  const editorPanelForSync = document.getElementById('editorPanel');
  if (editorPanelForSync) {
    editorPanelForSync.addEventListener('focusin', function (ev) { if (ev.target.matches && ev.target.matches('input, textarea, select')) scrollPreviewToSection(ev.target); });
    editorPanelForSync.addEventListener('input', liveSyncPreview);
    // ponytail: md 工具条点击委托 — 点按钮焦点离 textarea, 但 selectionStart/End 属性保留最后选区, 够 mdInsertSnippet 用;
    // 插完 focus 还原 + setSelectionRange 选中占位, dispatch input 走 liveSyncPreview 既有链路 (收集+预览刷新).
    editorPanelForSync.addEventListener('click', function (ev) {
      const btn = ev.target && ev.target.closest ? ev.target.closest('[data-md-tool]') : null;
      if (!btn) return;
      const tb = btn.closest('.md-toolbar'), ta = tb && tb.nextElementSibling;
      if (!ta || ta.tagName !== 'TEXTAREA') return;
      const r = mdInsertSnippet(ta.value, ta.selectionStart, ta.selectionEnd, btn.dataset.mdTool, { bold: t('editor.mdBoldPh'), link: t('editor.mdLinkPh') });
      ta.value = r.text;
      ta.focus();
      ta.setSelectionRange(r.selStart, r.selEnd);
      ta.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  document.addEventListener('dragstart', onDragStart);
  document.addEventListener('dragover', onDragOver);
  document.addEventListener('drop', onDrop);
  document.addEventListener('dragend', dndCleanup);
  document.addEventListener('click', function (ev) {
    const cb = ev.target.closest('[data-action="toggle-section-collapse"]'); if (cb) { const i = parseInt(cb.dataset.index, 10); const sec = document.querySelector('.editor-section.editor-module[data-section-index="' + i + '"]'); if (sec) { sec.classList.toggle('is-collapsed'); const d = (cvData.sections || [])[i]; if (d) { toggleSig(cvPrefs.collapsed.sections, editorSectionSig(d)); savePrefs(); } } return; }
    // ponytail: 条目级折叠 — 抄模块折叠同模式, class toggle + CSS 隐藏 content; 同步写签名键进 cv_prefs 记忆.
    const ib = ev.target.closest('[data-action="toggle-item-collapse"]'); if (ib) { const it = ib.closest('.editor-item'); if (it) { it.classList.toggle('is-collapsed'); const sd = (cvData.sections || [])[parseInt(it.dataset.sectionIndex, 10)]; if (sd) { const sig = editorItemSigs(sd)[parseInt(it.dataset.itemIndex, 10)]; if (sig) { toggleSig(cvPrefs.collapsed.items, sig); savePrefs(); } } } return; }
    // ponytail: 固定块 (页面设置/AI翻译/个人信息) 折叠 — 与模块折叠同模式, 但 key 是固定字符串存 collapsed.fixed (无内容签名概念).
    const fb = ev.target.closest('[data-action="toggle-fixed-collapse"]'); if (fb) { const blk = fb.closest('[data-fixed-key]'); if (blk) { blk.classList.toggle('is-collapsed'); const fixed = (cvPrefs.collapsed.fixed = cvPrefs.collapsed.fixed || []); toggleSig(fixed, blk.dataset.fixedKey); savePrefs(); } return; }
    const ab = ev.target.closest('[data-action]'); if (ab) { const a = ab.dataset.action;
      // ponytail: import-json / import-md 都触发同一个隐藏的 file input, 走 importData 根据扩展名分支解析.
      if (a === 'import-json' || a === 'import-md') { document.getElementById('fileImportInput').click(); return; }
      if (a === 'move-section-up' || a === 'move-section-down' || a === 'remove-section') { const i = parseInt(ab.dataset.index, 10); if (a === 'move-section-up') { moveSection(i, -1); return; } if (a === 'move-section-down') { moveSection(i, 1); return; } if (a === 'remove-section') { removeSection(i); return; } }
      else if (a === 'move-item-up' || a === 'move-item-down' || a === 'copy-item') { const si = parseInt(ab.dataset.sectionIndex, 10), ii = parseInt(ab.dataset.itemIndex, 10); if (a === 'move-item-up') { moveItem(si, ii, -1); return; } if (a === 'move-item-down') { moveItem(si, ii, 1); return; } if (a === 'copy-item') { copyItem(si, ii); return; } }
      else if (a === 'export-json') { collectFormData(); exportJson(); return; }
      else if (a === 'export-md') { collectFormData(); exportMarkdown(); return; }
      else if (a === 'print') { exportPdf(); return; }
      else if (a === 'export-png') { exportPng(); return; }
      else if (a === 'restore-backup') { restoreBackup(); return; }
      else if (a === 'copy-errors') { copyErrorReport(); return; }
      else if (a === 'reset-data') { if (confirm(t('confirm.resetData'))) { backupCvData('pre-reset'); resetCvData(); } return; }
    }
    const aib = ev.target.closest('[data-add-item]'); if (aib) { addItem(parseInt(aib.dataset.addItem, 10)); return; }
    const rib = ev.target.closest('.editor-item-remove'); if (rib) { removeItem(parseInt(rib.dataset.sectionIndex, 10), parseInt(rib.dataset.itemIndex, 10)); return; }
    if (ev.target.closest('#addSectionBtn')) return;
    if (ev.target.closest('[data-add-type]')) return;
    if (ev.target.closest('[data-dropdown]')) { ev.stopPropagation(); const dd = ev.target.closest('[data-dropdown]'); const p = dd.closest('.dropdown'); const wo = p && p.classList.contains('open'); closeAllDropdowns(); if (p && !wo) p.classList.add('open'); return; }
    const smb = ev.target.closest('[data-style-modal]'); if (smb) { if (smb.dataset.styleModal === 'education') openStyleModal(t('editor.eduStyleTitle'), buildEduToggles()); else openStyleModal(t('editor.profileStyleTitle'), buildVisToggles()); return; }
    // ponytail: 关闭约定单源 — 两个弹窗都挂 data-modal-close, 两个都关 (hidden 幂等).
    if (ev.target.closest('[data-modal-close]')) { closeStyleModal(); closeAvatarCrop(); return; }
    // ponytail: 头像裁剪 — 点编辑器头像预览开弹窗; 弹窗内按钮全在这里委托.
    const apv = ev.target.closest('.avatar-preview');
    if (apv) { const p = (cvData && cvData.profile) || {}; const url = p.avatar || loadAvatar(); if (!url) { showToast(t('toast.noAvatar'), 'info'); return; } openAvatarCrop(url); return; }
    const crb = ev.target.closest('[data-crop-ratio]');
    if (crb && cropState) { const pt = crb.dataset.cropRatio.split(':'); cropState.fh = Math.round(cropState.fw * parseInt(pt[1], 10) / parseInt(pt[0], 10)); document.getElementById('cropFH').value = cropState.fh; syncCropFrame(); return; }
    if (ev.target.closest('#cropSaveBtn')) { if (cropState) { cvPrefs.avatarCrop = { ox: Math.round(cropState.ox), oy: Math.round(cropState.oy), iw: Math.round(cropState.iw), ih: Math.round(cropState.ih), fw: cropState.fw, fh: cropState.fh }; savePrefs(); applyPrefs(); } closeAvatarCrop(); return; }
    if (ev.target.closest('#cropResetBtn')) { resetAvatarCrop(); closeAvatarCrop(); return; }
    closeAllDropdowns();
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') { closeStyleModal(); closeAvatarCrop(); }
  });
  // ponytail: 裁剪弹窗拖拽/滑块 — 元素是 index.html 静态的, 绑一次并缓存引用; cropState 为 null 时全短路.
  cropFrameEl = document.getElementById('cropFrame');
  cropImgEl = document.getElementById('cropImg');
  if (cropFrameEl) {
    cropFrameEl.addEventListener('pointerdown', function (ev) { if (!cropState) return; ev.preventDefault(); cropFrameEl.setPointerCapture(ev.pointerId); cropFrameEl.classList.add('dragging'); cropDragging = true; cropDragX = ev.clientX - cropState.ox; cropDragY = ev.clientY - cropState.oy; });
    cropFrameEl.addEventListener('pointermove', function (ev) { if (!cropState || !cropDragging) return; cropState.ox = ev.clientX - cropDragX; cropState.oy = ev.clientY - cropDragY; clampCrop(); renderCrop(); });
    const dragEnd = function () { cropDragging = false; cropFrameEl.classList.remove('dragging'); };
    cropFrameEl.addEventListener('pointerup', dragEnd);
    cropFrameEl.addEventListener('pointercancel', dragEnd);
  }
  document.addEventListener('input', function (ev) {
    if (!cropState) return;
    if (ev.target.id === 'cropZoom') { syncCropFrame(); return; }
    if (ev.target.id === 'cropFH') {
      const v = parseInt(ev.target.value, 10);
      if (!(v > 0)) return;
      // ponytail: 边界单源在 HTML min/max 属性; 另卡比例 ≤ 2:1 — 移动端绝对定位头像更高会溢出头部.
      cropState.fh = Math.min(+ev.target.max || 560, Math.max(+ev.target.min || 160, v), cropState.fw * 2);
      syncCropFrame();
    }
  });
  document.addEventListener('change', function (ev) {
    // ponytail: 换图清裁剪的另两条路 — 手改 avatar URL, 或改名导致命中的本地头像槽位变了 (仅当没填 URL).
    if (cvPrefs.avatarCrop && cvData && cvData.profile) {
      if (ev.target.name === 'profile.avatar' && ev.target.value !== (cvData.profile.avatar || '')) resetAvatarCrop();
      if (ev.target.name === 'profile.name' && !cvData.profile.avatar && ev.target.value !== cvData.profile.name) resetAvatarCrop();
    }
    // ponytail: 头部显示开关 — checkbox 无 name, collectFormData 的白名单 ([name^=...]) 物理碰不到它.
    if (ev.target.dataset && ev.target.dataset.vis) {
      const k = ev.target.dataset.vis, i = cvPrefs.profileHidden.indexOf(k);
      if (ev.target.checked && i >= 0) cvPrefs.profileHidden.splice(i, 1);
      if (!ev.target.checked && i < 0) cvPrefs.profileHidden.push(k);
      savePrefs(); renderCv(); syncResumeLayout();
      return;
    }
    // ponytail: 教育字段显隐 — 同 data-vis 模式, 只是状态存 eduHidden.
    if (ev.target.dataset && ev.target.dataset.eduVis) {
      const k = ev.target.dataset.eduVis, i = cvPrefs.eduHidden.indexOf(k);
      if (ev.target.checked && i >= 0) cvPrefs.eduHidden.splice(i, 1);
      if (!ev.target.checked && i < 0) cvPrefs.eduHidden.push(k);
      savePrefs(); renderCv(); syncResumeLayout();
      return;
    }
    if (ev.target.hasAttribute && ev.target.hasAttribute('data-vis-avatar')) {
      // ponytail: 头像显隐的实际判定在 renderCv (开关 && 有图), 这里重渲染即可.
      cvPrefs.showAvatar = ev.target.checked; savePrefs(); renderCv();
      return;
    }
    if (ev.target.dataset && ev.target.dataset.visLayout) {
      cvPrefs.essentialLayout = ev.target.dataset.visLayout; savePrefs(); renderCv(); syncResumeLayout();
      return;
    }
    // ponytail: 版式预设 — 批量赋 prefs 后重渲染弹窗 body, 让所有开关状态跟预设同步.
    if (ev.target.dataset && ev.target.dataset.visPreset) {
      const pr = HEADER_PRESETS.find(function (x) { return x[0] === ev.target.dataset.visPreset; });
      if (!pr) return;
      Object.assign(cvPrefs, pr[2]); savePrefs(); applyPrefs(); renderCv(); syncResumeLayout();
      const mb = document.getElementById('styleModalBody'); if (mb) mb.innerHTML = buildVisToggles();
      return;
    }
    if (ev.target.hasAttribute && ev.target.hasAttribute('data-vis-plain')) {
      cvPrefs.plainText = ev.target.checked; savePrefs(); renderCv(); syncResumeLayout();
      return;
    }
    // ponytail: 头部样式 radio — 纯 CSS 变量, applyPrefs 即生效, 不重渲染.
    if (ev.target.dataset && ev.target.dataset.visPref) {
      cvPrefs[ev.target.dataset.visPref] = ev.target.value; savePrefs(); applyPrefs();
      if (ev.target.dataset.visPref === 'avatarShape' && cropState) applyShapeToCropFrame(); // 弹窗内切形状 → 裁剪框实时锁/解锁
      return;
    }
    if (ev.target.hasAttribute && ev.target.hasAttribute('data-vis-icons')) {
      cvPrefs.essentialIcons = ev.target.checked; savePrefs(); applyPrefs();
      return;
    }
    if (ev.target.hasAttribute && ev.target.hasAttribute('data-vis-rule')) {
      cvPrefs.headerRule = ev.target.checked; savePrefs(); applyPrefs();
      return;
    }
    if (ev.target.id === 'avatarFileInput') {
      const f = ev.target.files[0];
      // ponytail: 选完即清空 input.value, 否则选同一文件不触发 change (换头像须切别的再切回来).
      ev.target.value = '';
      if (!f) return;
      const r = new FileReader();
      r.onload = function (e) {
        const base64 = e.target.result;
        saveAvatar(base64); // ponytail: 单参 — 头像槽绑版本 id, saveAvatar 两参兼容分支已随本任务清掉.
        // ponytail: 换了图旧裁剪无意义, 清掉回落 cover.
        resetAvatarCrop();
        const pv = document.getElementById('avatarPreview');
        if (pv) pv.style.backgroundImage = "url('" + base64 + "')";
        const ai = document.querySelector('input[name="profile.avatar"]');
        if (ai) ai.value = '';
        collectFormData();
        buildEditorForm();
      };
      r.readAsDataURL(f);
      return;
    }
    if (ev.target.id === 'fileImportInput') { if (ev.target.files[0]) importData(ev.target.files[0]); ev.target.value = ''; return; }
  });
  document.addEventListener('click', function (ev) {
    if (ev.target.closest('#clearAvatarBtn')) {
      clearAvatar();
      resetAvatarCrop(); // ponytail: 同上传路径 — 图没了裁剪也没意义.
      const ai = document.querySelector('input[name="profile.avatar"]');
      if (ai) ai.value = '';
      collectFormData();
      buildEditorForm();
      return;
    }
  });
}
