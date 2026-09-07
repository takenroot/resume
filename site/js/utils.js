/* ===========================================================
   CV 简历网页 — 通用工具函数
   =========================================================== */
function esc(s) { return s ? String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;') : ''; }
function cE(t, c) { const e = document.createElement(t); if (c) e.className = c; return e; }
function lis(arr) { return (arr || []).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join(''); }
function mli(arr) { return (arr || []).map(function (x) { return '- ' + x; }).join('\n'); }
// ponytail: 两种数组字段拆法 — 散文列表 (highlights/campus) 只按换行拆, 文本里可能带顿号逗号;
// token 列表 (tags/courses/cities, 字段声明 tok:true) 按逗号/顿号/换行拆, md 导出的「、」join 往返靠它拆回.
function arr(v) { return Array.isArray(v) ? v : (v ? String(v).split(/\n+/).map(function (t) { return t.trim(); }).filter(Boolean) : []); }
function arrTok(v) { return Array.isArray(v) ? v : (v ? String(v).split(/[,、\n]+/).map(function (t) { return t.trim(); }).filter(Boolean) : []); }
// ponytail: select 是/否字段存 boolean, 渲染层判「是」统一走这里 (2026-08 起不兼容老 string 数据).
function isYes(v) { return v === true; }
// ponytail: 日期区间 (schema v2) — 数据存 startDate/endDate「YYYY-MM」(end 省略=至今), 显示仍「2022.01 - 至今」.
// parseDateRange 兼容 v1 period 文本 (./- 分隔, 1 位月份), 迁移和 markdown 导入共用; 解析失败返回 null (调用方保原文).
const DATERANGE_RE = /^\s*(\d{4})[.\-/](\d{1,2})\s*-\s*(?:(\d{4})[.\-/](\d{1,2})|至今)\s*$/, DATE_SINGLE_RE = /^\s*(\d{4})[.\-/](\d{1,2})\s*$/, DATE_ISO_RE = /^\d{4}-\d{2}$/;
// ponytail: 模糊日期容错 — 手写/老简历常见变体: 仅年份区间 (2020-2024 / 2020至今), 连接词 至/到/~/—/–, 中文年月 (2020年9月),
// end 写 现在/目前/present. 仅年份补默认月 (起=01 止=12) 是近似不是精确, 用户可在编辑器里改.
// 月份须 1-12 否则整条判失败 — 防 "2020-2024" 这类年份区间被贪心吃成非法月份后静默通过 (回退保原文 + warning).
const DATERANGE_LOOSE_RE = /^\s*(\d{4})(?:\s*年\s*(\d{1,2})\s*月?|[.\-/](\d{1,2}))?\s*(?:[-–—~～]+|至|到)\s*(?:(\d{4})(?:\s*年\s*(\d{1,2})\s*月?|[.\-/](\d{1,2}))?|(至今|现在|目前|今|present|now))\s*$/i;
const DATE_SINGLE_LOOSE_RE = /^\s*(\d{4})\s*年\s*(\d{1,2})\s*月?\s*$/;
// ponytail: 英文月格式 (en md 导出回导配套, review major#3) — 「Jan 2022 – Jun 2024」/「May 2023」.
// 前 3 字母查表, 全名 (September) 与缩写都中; 不识别的月份名整条判失败回退保原文.
const EN_MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const DATERANGE_EN_RE = /^\s*([A-Za-z]{3,9})\.?\s+(\d{4})\s*[-–—]\s*(?:([A-Za-z]{3,9})\.?\s+(\d{4})|(present|now|current))\s*$/i;
const DATE_SINGLE_EN_RE = /^\s*([A-Za-z]{3,9})\.?\s+(\d{4})\s*$/;
function _enMonth(m) { return EN_MONTHS[String(m).slice(0, 3).toLowerCase()] || null; }
function _ym(y, m) { return y + '-' + ('0' + m).slice(-2); }
function _ymOk(y, m) { const n = parseInt(m, 10); return n >= 1 && n <= 12 ? _ym(y, m) : null; }
function parseDateRange(s) {
  if (typeof s !== 'string') return null;
  const m = s.match(DATERANGE_RE);
  if (m) return { startDate: _ym(m[1], m[2]), endDate: m[3] ? _ym(m[3], m[4]) : null };
  const l = s.match(DATERANGE_LOOSE_RE);
  if (!l) return _parseDateRangeEn(s); // ponytail: 中文两个 RE 都不中再试英文月格式 (en md 回导).
  const sm = l[2] || l[3], start = sm ? _ymOk(l[1], sm) : l[1] + '-01';
  if (!start) return null;
  if (l[7]) return { startDate: start, endDate: null }; // 至今类: endDate 省略 = 至今 (schema v2).
  const em = l[5] || l[6], end = em ? _ymOk(l[4], em) : l[4] + '-12';
  if (!end) return null;
  return { startDate: start, endDate: end };
}

// ponytail: 英文月区间 — 月份名前 3 字母查表, 不在表内返回 null (调用方保原文 + warning).
function _parseDateRangeEn(s) {
  const e = s.match(DATERANGE_EN_RE);
  if (!e) return null;
  const sm = _enMonth(e[1]);
  if (!sm) return null;
  if (e[5]) return { startDate: _ym(e[2], sm), endDate: null }; // Present/Now: endDate 省略 = 至今.
  const em = _enMonth(e[3]);
  if (!em) return null;
  return { startDate: _ym(e[2], sm), endDate: _ym(e[4], em) };
}
function parseDateSingle(s) {
  if (typeof s !== 'string') return null;
  const m = s.match(DATE_SINGLE_RE);
  if (m) return _ym(m[1], m[2]);
  const l = s.match(DATE_SINGLE_LOOSE_RE); // ponytail: 中文年月 (2020年6月) 也收; 裸年份太模糊, 仍保原文.
  if (l) return _ymOk(l[1], l[2]);
  const e = s.match(DATE_SINGLE_EN_RE); // ponytail: 英文月 (May 2023, en md 回导).
  return e && _enMonth(e[1]) ? _ym(e[2], _enMonth(e[1])) : null;
}
// ponytail: 非 ISO 值 (迁移解析失败的原文) 原样透出显示, 不吞数据.
// 语言第三参可选, 默认内容语言 (i18n.js contentLang); i18n 未加载的测试环境兜底 zh (typeof 守卫).
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function _dateLang(lang) { return lang || (typeof contentLang === 'function' ? contentLang() : 'zh'); }
function fmtDate(d, lang) {
  lang = _dateLang(lang);
  if (typeof d !== 'string' || !DATE_ISO_RE.test(d)) return d || '';
  if (lang === 'en') { const p = d.split('-'); return MONTHS_EN[+p[1] - 1] + ' ' + p[0]; }
  return d.replace('-', '.');
}
// zh「2022.01 - 至今」/ en「Jan 2022 – Present」 (en dash \u2013). 现有调用点零改动, 测试可显式传 lang.
function fmtDateRange(start, end, lang) {
  lang = _dateLang(lang);
  if (!start && !end) return '';
  const present = lang === 'en' ? 'Present' : (typeof ct === 'function' ? ct('date.present') : '至今');
  return fmtDate(start, lang) + (lang === 'en' ? ' \u2013 ' : ' - ') + (end ? fmtDate(end, lang) : present);
}
// ponytail: 拖拽重排纯函数 — 移动语义 (splice 出再插入); from==to/越界原样返回不动数组.
// ↑↓ 按钮保留 swap 语义在 editor.js moveSection/moveItem, 不走这里.
function reorderArray(arr, from, to) {
  if (!Array.isArray(arr)) return arr;
  if (from === to || from < 0 || to < 0 || from >= arr.length || to >= arr.length) return arr;
  const x = arr.splice(from, 1)[0]; arr.splice(to, 0, x); return arr;
}
// ponytail: 落点换算 — 拖拽指示线的「目标上方/下方」转成移动语义的目标下标: 源在目标之前时, 源先删导致下标前移 1.
// 返回恒在 [0, len-1], 交给 reorderArray 直接消费.
function dndInsertIndex(from, targetIdx, after, len) {
  let to = targetIdx + (after ? 1 : 0);
  if (from < to) to--;
  return Math.max(0, Math.min(len - 1, to));
}
// ponytail: 折叠记忆身份键 — sections/items 无稳定 id, 用内容签名: 重排后跟随内容走, 改名/改首字段后自然失效回落「展开」, 绝不误折叠.
// defaultLabel 由调用方给 (editor.js 查 SECTION_CONFIG), 保持这里无 DOM/config 依赖可测.
function sectionSig(sec, defaultLabel) { return 'sec:' + ((sec && sec.type) || '') + ':' + ((sec && sec.title) || defaultLabel || ''); }
// 同模块内首字段值相同的条目按出现顺序加序号后缀消歧 — 同名条目重排后签名可能对调, 是可接受误差 (见 docs).
function itemSigs(sec, defaultLabel, firstField) {
  const seen = {}, base = sectionSig(sec, defaultLabel);
  return ((sec && sec.items) || []).map(function (it) {
    const b = 'it:' + base + ':' + String((it && firstField && it[firstField]) || '');
    const n = seen[b] || 0; seen[b] = n + 1; return b + ':' + n;
  });
}
function toggleSig(list, sig) { const i = list.indexOf(sig); if (i >= 0) list.splice(i, 1); else list.push(sig); return list; }
function debounce(fn, ms) { let timer; return function () { const ctx = this, args = arguments; clearTimeout(timer); timer = setTimeout(function () { fn.apply(ctx, args); }, ms); }; }
// ponytail: Markdown 快捷插入 (backlog: 富文本低成本替代) — 纯函数, 编辑器工具条 [B/•/🔗] 的核心.
// 入参 = textarea 的 value/selectionStart/selectionEnd + 工具 + 占位文案 (调用方按界面语言给).
// 返回 {text, selStart, selEnd}: 新全文 + 插入后的选区 (选中新插入的占位/语法位, 用户直接打字即替换).
// bold: 有选区 **包裹** (选中原文), 无选区插 **占位** (选中占位); list: 选区覆盖的每行行首补 '- ' (幂等, 已有不重复),
// 光标落改动块尾; link: 有选区 [选区](url) 选中 url 占位, 无选区 [占位](url) 选中占位.
function mdInsertSnippet(text, selStart, selEnd, tool, ph) {
  text = String(text === null || text === undefined ? '' : text);
  ph = ph || {};
  const boldPh = ph.bold || 'bold', linkPh = ph.link || 'link text';
  selStart = Math.max(0, Math.min(text.length, selStart | 0));
  selEnd = Math.max(selStart, Math.min(text.length, selEnd | 0));
  const before = text.slice(0, selStart), sel = text.slice(selStart, selEnd), after = text.slice(selEnd);
  if (tool === 'bold') {
    if (sel) return { text: before + '**' + sel + '**' + after, selStart: selStart + 2, selEnd: selEnd + 2 };
    return { text: before + '**' + boldPh + '**' + after, selStart: selStart + 2, selEnd: selStart + 2 + boldPh.length };
  }
  if (tool === 'link') {
    if (sel) { const us = selStart + 1 + sel.length + 2; return { text: before + '[' + sel + '](url)' + after, selStart: us, selEnd: us + 3 }; }
    return { text: before + '[' + linkPh + '](url)' + after, selStart: selStart + 1, selEnd: selStart + 1 + linkPh.length };
  }
  if (tool === 'list') {
    const ls = text.lastIndexOf('\n', selStart - 1) + 1;
    let le = text.indexOf('\n', selEnd); if (le < 0) le = text.length;
    const nb = text.slice(ls, le).split('\n').map(function (l) { return l.slice(0, 2) === '- ' ? l : '- ' + l; }).join('\n');
    const end = ls + nb.length;
    return { text: text.slice(0, ls) + nb + text.slice(le), selStart: end, selEnd: end };
  }
  return { text: text, selStart: selStart, selEnd: selEnd };
}
// ponytail: 年龄后缀走内容语言 — zh「28岁」/ en「28」 (date.ageSuffix en 为空串).
function computeAge(birthDate, lang) { if (!birthDate) return ''; const d = new Date(birthDate); if (isNaN(d.getTime())) return ''; const today = new Date(); let age = today.getFullYear() - d.getFullYear(); const m = today.getMonth() - d.getMonth(); if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--; lang = _dateLang(lang); const suffix = lang === 'en' ? '' : (typeof ct === 'function' ? ct('date.ageSuffix') : '岁'); return age + suffix; }
function showToast(m, t, d) { t = t || 'info'; d = d || 2400; const c = document.getElementById('toastContainer'); if (!c) { alert(m); return; } const o = cE('div', 'toast toast--' + t); o.textContent = m; c.appendChild(o); const r = function () { if (o && o.parentNode) { o.classList.add('toast--out'); setTimeout(function () { if (o && o.parentNode) o.remove(); }, 220); } }; setTimeout(r, d); }
