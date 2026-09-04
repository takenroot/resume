/* ===========================================================
   CV 简历网页 — 数据驱动渲染引擎
   =========================================================== */
function createSectionDOM(idx) {
  const s = cE('section', 'resume-section'); s.setAttribute('data-section-index', idx);
  const cls = (cvData.sections[idx] && SECTION_CONFIG[cvData.sections[idx].type] ? SECTION_CONFIG[cvData.sections[idx].type].containerClass : '') || '';
  s.innerHTML = '<div class="section-heading"><h2></h2></div><div data-render-list="' + idx + '" class="' + cls + '"></div>';
  return s;
}

function renderSectionContent(listEl, idx) {
  const sec = cvData.sections[idx], cfg = SECTION_CONFIG[sec.type]; if (!cfg) return;
  listEl.replaceChildren();
  if (cfg.contentField) { const el = cfg.renderContent(cfg.contentField === 'items' ? sec.items : sec.content); if (el) listEl.appendChild(el); return; }
  (sec.items || []).forEach(function (item) { listEl.appendChild(cfg.renderItem(item)); });
}

// ponytail: 必备行 icon — 统一 24 viewBox Material 风格路径, 只存 path 串, 使用时拼 svg.
const IDENTITY_ICONS = {
  title: 'M20 6h-4V4c0-1.11-.89-2-2-2h-4c-1.11 0-2 .89-2 2v2H4c-1.11 0-1.99.89-1.99 2L2 19c0 1.11.89 2 2 2h16c1.11 0 2-.89 2-2V8c0-1.11-.89-2-2-2zm-6 0h-4V4h4v2z',
  phone: 'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z',
  email: 'M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z',
  cities: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z',
  workYears: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.2 14.2L11 13V7h1.5v5.2l4.5 2.7-.8 1.3z'
};
function iconSvg(path) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" class="icon-svg"><path d="' + path + '"/></svg>'; }

// ponytail: 必备行 — icon + 值, 浓缩一行 (职位/电话/意向城市/经验), 空字段不显示.
// 电话保留点击复制 (identity-action 是 app.js 复制委托的钩子类). 意向城市取 expectJobs.cities, 显隐跟 expectJobs 开关走.
// 邮箱值长易挤破行, 放胶囊层 (renderIdentityLine).
function renderIdentityEssential(p) {
  const el = document.getElementById('identityEssential'); if (!el) return;
  el.replaceChildren();
  // ponytail: 必备行布局开关 — flow 自动换行 (默认) / grid 表格对齐, 存 prefs.essentialLayout.
  el.classList.toggle('layout-grid', typeof cvPrefs === 'object' && cvPrefs && cvPrefs.essentialLayout === 'grid');
  // ponytail: 纯文本模式 (prefs.plainText) — 无 icon, 值用 "|" 分隔 (分隔符走 CSS ::before).
  const plain = typeof cvPrefs === 'object' && cvPrefs && cvPrefs.plainText === true;
  el.classList.toggle('plain', plain);
  const ej = p.expectJobs || {};
  const cities = Array.isArray(ej.cities) && ej.cities.length ? ej.cities.join('/') : '';
  const items = [['title', p.title], ['phone', p.phone, 'copy'], ['cities', cities, null, 'expectJobs'], ['workYears', p.workYears]];
  let count = 0;
  items.forEach(function (it) {
    const iconKey = it[0], v = it[1], visKey = it[3] || iconKey;
    if (!v || !String(v).trim() || !isProfileShown(visKey)) return;
    let node;
    if (it[2] === 'copy') { node = document.createElement('button'); node.type = 'button'; node.dataset.copy = v; node.setAttribute('aria-label', (typeof t === 'function' ? t('aria.copyValue', { v: v }) : '复制' + v)); }
    else node = document.createElement('span');
    node.className = it[2] === 'copy' ? 'identity-item identity-action' : 'identity-item';
    node.innerHTML = plain ? '' : iconSvg(IDENTITY_ICONS[iconKey]);
    node.appendChild(document.createTextNode(v));
    el.appendChild(node);
    count++;
  });
  el.style.display = count ? '' : 'none';
}

// ponytail: 胶囊行均衡装箱 — 纯函数, 可单测. 视觉优先于语义顺序 (用户已确认).
// 目标: 长短搭配 — 每行先放剩余最长, 再反复填"剩余最短且塞得下"的 (双指针贪心). ≥0.8W 独占行.
// 行序: 按填充宽降序 (第一行铺满原则; GitHub 这种塞不进任何搭档的长胶囊即使填充率不高也不抢第一行).
// 已知边缘: 全是 ~0.7W 的尴尬尺寸时会出现 <80% 的中间行, 放行不 DP.
function packPillRows(widths, W, gap) {
  const rows = [], pool = [];
  widths.map(function (w, i) { return [w, i]; }).sort(function (a, b) { return b[0] - a[0]; })
    .forEach(function (wi) { if (wi[0] >= 0.8 * W) rows.push({ idxs: [wi[1]], w: wi[0] }); else pool.push(wi); });
  while (pool.length) {
    const row = [pool.shift()]; // 最长开头
    let rw = row[0][0], progress = true;
    while (progress) {
      progress = false;
      for (let j = pool.length - 1; j >= 0; j--) { // 从最短往长找第一个塞得下的
        if (rw + gap + pool[j][0] <= W) { rw += gap + pool[j][0]; row.push(pool.splice(j, 1)[0]); progress = true; break; }
      }
    }
    rows.push({ idxs: row.map(function (wi) { return wi[1]; }), w: rw });
  }
  rows.sort(function (a, b) { return b.w - a.w; });
  return rows.map(function (r) { return r.idxs; });
}

// ponytail: 渲染后测宽重排 — 两遍布局. W = 必备行内容宽 (maxRight − minLeft),
// 不是元素宽 (flex 容器尾部有空白), 也兼容居中 (nameAlign=center 时 minLeft 自动去掉左侧空白).
// 缩放 (transform scale) 下 rect 是缩放坐标, offsetWidth 是布局坐标,
// 除以 scale 归一. 量不到 (隐藏/测试桩) 直接跳过.
// 调用点: renderIdentityLine 末尾 (source 可见时, 移动端) + paginateResume 末尾 (桌面分页克隆).
function reflowPillRows(el) {
  if (!el) return;
  // ponytail: 纯文本模式不装箱 — 期望类的换行符是有意插的, 装箱会把两行混排.
  if (el.classList && el.classList.contains && el.classList.contains('plain')) return;
  const hd = el.parentElement;
  const ess = hd && hd.querySelector ? hd.querySelector('.identity-essential') : null;
  let W = 0, minL = Infinity;
  if (ess && ess.offsetWidth && ess.children.length && ess.getBoundingClientRect) {
    const er = ess.getBoundingClientRect(), sc = er.width / ess.offsetWidth || 1;
    for (let i = 0; i < ess.children.length; i++) {
      const cr = ess.children[i].getBoundingClientRect();
      if (cr.left < minL) minL = cr.left;
      if (cr.right > W) W = cr.right;
    }
    W = (W - minL) / sc;
  }
  if (!W) W = (ess && ess.offsetWidth) || el.offsetWidth;
  if (!W) return;
  // ponytail: 幂等 — 先清掉上次装箱留下的分隔符, 否则重复装箱 (source 预装箱→paginate 克隆再装箱 /
  // plain→modern 切换) 会把旧分隔符当胶囊一起打包.
  if (el.querySelectorAll) Array.prototype.slice.call(el.querySelectorAll('.pill-row-break')).forEach(function (b) { b.parentNode.removeChild(b); });
  const pills = Array.prototype.slice.call(el.children);
  if (pills.length < 2) return;
  const gap = parseFloat(getComputedStyle(el).columnGap) || 8;
  const rows = packPillRows(pills.map(function (n) { return n.offsetWidth; }), W, gap);
  rows.forEach(function (row, ri) {
    if (ri > 0) { const br = document.createElement('span'); br.className = 'pill-row-break'; el.appendChild(br); }
    row.forEach(function (pi) { el.appendChild(pills[pi]); }); // appendChild 已有节点 = 移动, DOM 顺序即行顺序
  });
}

// ponytail: 胶囊层 — 必备行之外的可选字段 (籍贯/求职状态/GitHub/微信/邮箱) + 期望标签 (expectJobs 派生).
// GitHub 跳转, 邮箱点击复制 (identity-action + span 值, flashCopiedState 需要 span 子节点). 邮箱长值在这层不怕换行.
// expectJobs 关掉 = 期望职位/薪资全关 (意向城市在必备行, 同一开关). 空字段不渲染.
// ponytail: 纯文本模式 — 全部不带 em 标签 (用户拍板), 期望类用 pill-row-break 强制换一行, 不装箱 (自然换行).
function renderIdentityLine(p) {
  const el = document.getElementById('identityLine'); if (!el) return;
  el.replaceChildren();
  const plain = typeof cvPrefs === 'object' && cvPrefs && cvPrefs.plainText === true;
  el.classList.toggle('plain', plain);
  let count = 0;
  const addPill = function (node) { el.appendChild(node); count++; };
  const items = [['nativePlace', _ct('field.nativePlace', '籍贯')], ['jobStatus', _ct('field.jobStatus', '求职状态')], ['github', 'GitHub', 'link'], ['wechat', _ct('editor.tglWechat', '微信')], ['email', _ct('field.email', '邮箱'), 'copy']];
  items.forEach(function (it) {
    const k = it[0], v = p[k];
    if (!v || !String(v).trim() || !isProfileShown(k)) return;
    const dv = k === 'jobStatus' ? codeLabel('jobStatus', v) : String(v); // ponytail: 枚举存码, 显示走 CODE_LABELS.
    let node;
    if (it[2] === 'link') { node = document.createElement('a'); node.href = (String(v).startsWith('http') ? '' : 'https://') + v; node.target = '_blank'; node.rel = 'noopener noreferrer'; }
    else if (it[2] === 'copy') { node = document.createElement('button'); node.type = 'button'; node.dataset.copy = v; node.setAttribute('aria-label', (typeof t === 'function' ? t('aria.copyValue', { v: v }) : '复制' + v)); }
    else node = document.createElement('span');
    node.className = it[2] === 'copy' ? 'identity-pill identity-action' : 'identity-pill';
    const val = it[2] === 'copy' ? '<span>' + esc(dv) + '</span>' : esc(dv); // ponytail: copy 的值包 span, flashCopiedState 需要
    node.innerHTML = plain ? val : '<em>' + it[1] + '</em>' + val;
    addPill(node);
  });
  const ej = p.expectJobs || {};
  const sal = ej.salary || {};
  const tags = [];
  if (isProfileShown('expectJobs')) {
    if (ej.title && String(ej.title).trim()) tags.push({ k: _ct('render.expectTitle', '期望职位'), v: ej.title + (ej.jobType ? ' · ' + jobTypeLabel(ej.jobType) : '') });
    if (sal.low || sal.high) tags.push({ k: _ct('render.expectSalary', '期望薪资'), v: (sal.low || '?') + '-' + (sal.high || '?') + 'K' });
  }
  if (isProfileShown('expectIndustry') && p.expectIndustry && String(p.expectIndustry).trim()) tags.push({ k: _ct('field.expectIndustry', '期望行业'), v: p.expectIndustry });
  let broke = false;
  tags.forEach(function (t) {
    // ponytail: 纯文本模式下期望类单独一行 — 首个期望标签前插强制换行符.
    if (plain && !broke && count > 0) { const br = document.createElement('span'); br.className = 'pill-row-break'; el.appendChild(br); broke = true; }
    const tag = document.createElement('span');
    tag.className = 'identity-pill';
    tag.innerHTML = plain ? esc(t.v) : '<em>' + esc(t.k) + '</em>' + esc(t.v);
    addPill(tag);
  });
  el.style.display = count ? '' : 'none';
  if (!plain) reflowPillRows(el);
}

function renderCv() {
  if (!cvData) return; const d = cvData;
  // ponytail: i18n/切换器刷新钩在 renderCv — 启动链 (app.js) 与 setActiveVersion (data.js) 都必经这里, 免改外部文件.
  if (typeof applyUiI18n === 'function') applyUiI18n();
  buildVersionSwitcher();
  document.querySelectorAll('[data-render]').forEach(function (el) {
    const key = el.dataset.render, ps = key.split('.');
    let v = d[ps[0]];
    for (let i = 1; v != null && i < ps.length; i++) v = v[ps[i]];
    if (el.tagName === 'A') { if (v) el.href = (v.startsWith('http') ? '' : 'https://') + v; }
    else if (el.tagName === 'BUTTON') { if (v) el.dataset.copy = v; }
    else if (el.classList.contains('resume-avatar')) {
      let url = v;
      if (!url) { const local = loadAvatar(); if (local) url = local; } // ponytail: 头像槽已绑版本 id (data.js avatarKey), 不再按姓名查.
      if (url) el.style.setProperty('--avatar-image', "url('" + url + "')");
      // ponytail: 头像显隐 = prefs 开关 && 有图. 无图时收起整个头像列, 不留空占位框.
      document.body.classList.toggle('no-avatar', !url || (typeof cvPrefs === 'object' && cvPrefs && cvPrefs.showAvatar === false));
    }
    else { if (v && !(el.children.length > 0 && el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA')) { el.textContent = v; el.classList.remove('is-empty'); } else if (!v) { el.classList.add('is-empty'); } }
  });
  renderIdentityEssential(d.profile || {});
  renderIdentityLine(d.profile || {});
  if (d.profile && d.profile.title) document.title = d.profile.name + ' - ' + d.profile.title;
  const rs = document.getElementById('resumeSource'); if (!rs) return;
  const hd = rs.querySelector('.resume-header'); rs.replaceChildren(); if (hd) rs.appendChild(hd);
  (d.sections || []).forEach(function (sec, i) { const dom = createSectionDOM(i); const h2 = dom.querySelector('h2'); if (h2) h2.textContent = sectionDisplayTitle(sec); rs.appendChild(dom); const le = dom.querySelector('[data-render-list]'); if (le) renderSectionContent(le, i); });
}

/* ---- 版本×语言切换器 (首页工具栏, design-i18n-audit §4 / 任务4) ---- */
// ponytail: 切换器是首页 chrome 但数据来自版本索引 (data.js) — renderCv 启动后必跑, 钩子挂这里免改 app.js.
// sig 指纹防重建: liveSync 每次击键都 renderCv, 签名不变不动 DOM (不打断用户正在展开的 select).
function buildVersionSwitcher() {
  const bar = document.getElementById('versionBar');
  if (!bar || typeof loadVersionIndex !== 'function') return;
  bindVersionSwitcher(bar);
  const idx = loadVersionIndex(), act = getActive();
  const sig = JSON.stringify([idx, act, uiLang()]);
  if (bar.dataset.sig === sig) return;
  bar.dataset.sig = sig;
  const sel = document.getElementById('versionSelect');
  if (sel) {
    sel.replaceChildren();
    idx.forEach(function (v) {
      const o = document.createElement('option');
      o.value = v.id; o.textContent = v.name;
      if (v.id === act.id) o.selected = true;
      sel.appendChild(o);
    });
  }
  const v = act.id ? findVersion(act.id) : null;
  const hasEn = !!(v && (v.langs || []).indexOf('en') >= 0);
  const zb = bar.querySelector('[data-lang="zh"]'), eb = bar.querySelector('[data-lang="en"]');
  if (zb) zb.classList.toggle('is-active', act.lang !== 'en');
  if (eb) {
    eb.classList.toggle('is-active', act.lang === 'en');
    // ponytail: EN 槽位不存在时按钮变「生成英文版」占位 — 点击走 requestEnGeneration 引导到编辑器 AI 翻译面板 (管线已接线 llm.js).
    eb.classList.toggle('is-placeholder', !hasEn);
    eb.textContent = hasEn ? 'EN' : t('version.genEn');
  }
}
function bindVersionSwitcher(bar) {
  if (bar.dataset.bound) return;
  bar.dataset.bound = '1';
  bar.addEventListener('change', function (ev) {
    if (ev.target.id !== 'versionSelect') return;
    // 目标版本没有当前语言槽时 setActiveVersion 自己回落 zh.
    setActiveVersion(ev.target.value, activeLang());
  });
  bar.addEventListener('click', function (ev) {
    if (ev.target.closest('#versionManageBtn')) { openVersionManager(); return; }
    const b = ev.target.closest('[data-lang]'); if (!b) return;
    const act = getActive(); if (!act.id) return;
    const lang = b.dataset.lang;
    if (lang === 'en') {
      const v = findVersion(act.id);
      if (!v || (v.langs || []).indexOf('en') < 0) { requestEnGeneration(); return; }
    }
    if (lang === act.lang) return;
    if (lang === 'en') maybeOfferEnProfileTrim(act.id);
    setActiveVersion(act.id, lang);
  });
}
// ponytail: 英文版首次切换提示 (每版本一次, 记 cv_prefs.enTrimOffered) — 一键隐藏 照片/籍贯/出生日期,
// 全走既有 showAvatar/profileHidden 视图机制, 不动数据; 用户可随时在「个人信息样式」改回.
function maybeOfferEnProfileTrim(versionId) {
  if (!cvPrefs) return;
  if (!cvPrefs.enTrimOffered || typeof cvPrefs.enTrimOffered !== 'object' || Array.isArray(cvPrefs.enTrimOffered)) cvPrefs.enTrimOffered = {};
  if (cvPrefs.enTrimOffered[versionId]) return;
  // ponytail: 标记只在 confirm 通过后落 (review#11) — 点取消不写, 下次切 en 还会再问.
  if (!confirm(t('confirm.enTrim'))) return;
  cvPrefs.enTrimOffered[versionId] = true; savePrefs();
  ['nativePlace', 'birthDate'].forEach(function (k) { if (cvPrefs.profileHidden.indexOf(k) < 0) cvPrefs.profileHidden.push(k); });
  cvPrefs.showAvatar = false;
  savePrefs(); applyPrefs();
  showToast(t('toast.enTrimDone'), 'success', 4000);
}
/* ---- 版本管理面板 (review major#1) — 版本栏 ⚙ 打开, 复用 styleModal 骨架.
   操作全走 data.js 存储层 (createVersion/renameVersion/deleteVersion/duplicateVersion),
   删除确认/最后一个拒绝/quota 回滚都在存储层; 这里只收集意图 + 操作后重建面板与切换器. ---- */
function buildVersionManagerHtml() {
  const idx = loadVersionIndex(), act = getActive();
  const rows = idx.map(function (v) {
    return '<div class="vm-row" data-vm-id="' + esc(v.id) + '">'
      + '<span class="vm-name">' + esc(v.name) + (v.id === act.id ? ' ●' : '') + '</span>'
      + '<div class="vm-actions">'
      + '<button type="button" class="editor-btn vm-btn" data-vm-op="rename">' + esc(t('version.rename')) + '</button>'
      + '<button type="button" class="editor-btn vm-btn" data-vm-op="dup">' + esc(t('version.duplicate')) + '</button>'
      + '<button type="button" class="editor-btn vm-btn" data-vm-op="del"' + (idx.length <= 1 ? ' disabled' : '') + '>' + esc(t('version.delete')) + '</button>'
      + '</div></div>';
  }).join('');
  return '<p class="prefs-hint">' + esc(t('version.managerHint')) + '</p>'
    + '<div id="vmRows">' + rows + '</div>'
    + '<div class="llm-actions"><input type="text" id="vmNewName" maxlength="40" placeholder="' + esc(t('version.newPlaceholder')) + '">'
    + '<button type="button" class="editor-btn primary" id="vmNewBtn">' + esc(t('version.create')) + '</button></div>';
}
function openVersionManager() {
  openStyleModal(t('version.managerTitle'), buildVersionManagerHtml());
  const body = document.getElementById('styleModalBody');
  if (!body) return;
  // ponytail: onclick 赋值而非 addEventListener (同术语表面板) — styleModalBody 是共享静态元素, 每次开弹窗累加监听会重复触发.
  body.onclick = function (ev) {
    if (ev.target.closest('#vmNewBtn')) {
      const inp = document.getElementById('vmNewName');
      // createVersion 内部 setActiveVersion 全链路刷新 (含切换器); 面板重建行列表.
      if (createVersion(inp ? inp.value : '')) openVersionManager();
      return;
    }
    const opBtn = ev.target.closest('[data-vm-op]'); if (!opBtn || opBtn.disabled) return;
    const row = ev.target.closest('.vm-row'); if (!row) return;
    const vid = row.dataset.vmId, op = opBtn.dataset.vmOp;
    if (op === 'rename') {
      const v = findVersion(vid);
      const nn = window.prompt(t('version.renamePrompt'), v ? v.name : '');
      if (nn !== null && renameVersion(vid, nn)) { renderCv(); openVersionManager(); }
      return;
    }
    if (op === 'dup') { if (duplicateVersion(vid)) openVersionManager(); return; }
    if (op === 'del') { if (deleteVersion(vid)) { renderCv(); openVersionManager(); } }
  };
}

// ponytail: LLM 管线入口 — EN 槽位不存在时的占位动作: 打开编辑器并滚动到「AI 翻译」面板引导配置.
function requestEnGeneration() {
  openEditor();
  showToast(t('toast.enGuide'), 'info', 6000);
  const panel = document.querySelector('.editor-section-llm');
  if (panel && panel.scrollIntoView) {
    panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    panel.classList.remove('preview-highlight'); void panel.offsetWidth; panel.classList.add('preview-highlight');
  }
}

