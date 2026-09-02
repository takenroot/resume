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
function _ym(y, m) { return y + '-' + ('0' + m).slice(-2); }
function parseDateRange(s) { const m = typeof s === 'string' && s.match(DATERANGE_RE); if (!m) return null; return { startDate: _ym(m[1], m[2]), endDate: m[3] ? _ym(m[3], m[4]) : null }; }
function parseDateSingle(s) { const m = typeof s === 'string' && s.match(DATE_SINGLE_RE); return m ? _ym(m[1], m[2]) : null; }
// ponytail: 非 ISO 值 (迁移解析失败的原文) 原样透出显示, 不吞数据.
function fmtDate(d) { return typeof d === 'string' && DATE_ISO_RE.test(d) ? d.replace('-', '.') : (d || ''); }
function fmtDateRange(start, end) { if (!start && !end) return ''; return fmtDate(start) + ' - ' + (end ? fmtDate(end) : '至今'); }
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
function computeAge(birthDate) { if (!birthDate) return ''; const d = new Date(birthDate); if (isNaN(d.getTime())) return ''; const today = new Date(); let age = today.getFullYear() - d.getFullYear(); const m = today.getMonth() - d.getMonth(); if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age--; return age + '岁'; }
function showToast(m, t, d) { t = t || 'info'; d = d || 2400; const c = document.getElementById('toastContainer'); if (!c) { alert(m); return; } const o = cE('div', 'toast toast--' + t); o.textContent = m; c.appendChild(o); const r = function () { if (o && o.parentNode) { o.classList.add('toast--out'); setTimeout(function () { if (o && o.parentNode) o.remove(); }, 220); } }; setTimeout(r, d); }
