// i18n 渲染自检 — 英文默认标题 / 枚举 label / 日期格式 (design-i18n-audit §7.5). node test/i18n-render.mjs 直接跑.
// 加载模式同 render-tags (readFileSync + new Function); 内容语言用 globalThis.activeLang stub 切 (contentLang 的运行时查找点).
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

globalThis.document = { createElement: function () { return { className: '', innerHTML: '', textContent: '' }; } };
let stubLang = 'zh';
globalThis.activeLang = function () { return stubLang; };

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'js');
const src = ['i18n.js', 'utils.js', 'config.js'].map(function (f) { return readFileSync(join(root, f), 'utf8'); }).join('\n');
const api = new Function(src + '; return { I18N: I18N, tIn: tIn, t: t, ct: ct, ctEnum: ctEnum, contentLang: contentLang, invalidateLangCache: invalidateLangCache, fmtDate: fmtDate, fmtDateRange: fmtDateRange, computeAge: computeAge, codeLabel: codeLabel, defaultModuleTitle: defaultModuleTitle, sectionDisplayTitle: sectionDisplayTitle, jobTypeLabel: jobTypeLabel, SECTION_CONFIG: SECTION_CONFIG };')();
// ponytail: contentLang 有渲染期缓存 (review nit#19) — stub 切语言后必须手动失效, 与 data.js 写 cv_active 调钩子同约定.
function switchLang(l) { stubLang = l; api.invalidateLangCache(); }

function assert(cond, msg) { if (!cond) { console.error('FAIL: ' + msg); process.exit(1); } }

// 1. zh/en 键集一致 (zh 是全量基准)
const zk = Object.keys(api.I18N.zh).sort(), ek = Object.keys(api.I18N.en).sort();
assert(zk.join(',') === ek.join(','), 'en 键集与 zh 不一致: ' + zk.filter(function (k) { return ek.indexOf(k) < 0; }).concat(ek.filter(function (k) { return zk.indexOf(k) < 0; })).join(','));
console.log('i18n keys: ' + zk.length);

// 2. 回落: en 缺键回落 zh, 双双缺键回落 key 本身; {name} 插值
assert(api.tIn('en', 'chrome.save') === 'Save', 'en 正常查表');
delete api.I18N.en['chrome.save'];
assert(api.tIn('en', 'chrome.save') === '保存', 'en 缺键回落 zh');
assert(api.tIn('en', 'no.such.key') === 'no.such.key', '缺键回落 key');
assert(api.tIn('zh', 'render.pageBanner', { x: 2, y: 5 }) === '第 2 页 / 共 5 页', 'zh 插值');
assert(api.tIn('en', 'render.pageBanner', { x: 2, y: 5 }) === 'Page 2 of 5', 'en 插值');

// 3. 日期格式 (显式 lang 参, 不依赖 contentLang)
assert(api.fmtDate('2022-01', 'en') === 'Jan 2022', 'fmtDate en');
assert(api.fmtDate('2022-01', 'zh') === '2022.01', 'fmtDate zh 不变');
assert(api.fmtDate('2022年1月', 'en') === '2022年1月', '非 ISO 原文透出');
assert(api.fmtDateRange('2022-01', null, 'en') === 'Jan 2022 \u2013 Present', 'fmtDateRange en 至今');
assert(api.fmtDateRange('2022-01', '2024-06', 'en') === 'Jan 2022 \u2013 Jun 2024', 'fmtDateRange en 区间');
assert(api.fmtDateRange('2022-01', null, 'zh') === '2022.01 - 至今', 'fmtDateRange zh 不变');
assert(api.fmtDateRange('2022-01', null) === '2022.01 - 至今', '默认 contentLang 兜底 zh');
const age = api.computeAge('1990-01-01', 'en');
assert(/^[0-9]+$/.test(age), 'computeAge en 无后缀, 实际 ' + age);
assert(/^[0-9]+岁$/.test(api.computeAge('1990-01-01', 'zh')), 'computeAge zh 带岁');

// 4. 内容语言切 en (activeLang stub) — 枚举 label / 默认标题 / 渲染
switchLang('en');
assert(api.contentLang() === 'en', 'contentLang 读 activeLang');
assert(api.codeLabel('degreeType', 'fulltime') === 'Full-time', 'codeLabel en');
assert(api.codeLabel('jobStatus', 'open') === 'Employed, open to opportunities', 'jobStatus en');
assert(api.ctEnum('lang', '英语') === 'English', '语种码表 en');
assert(api.ctEnum('prof', '精通') === 'Fluent', '熟练度码表 en');
assert(api.ctEnum('prof', '生疏') === '生疏', '非词汇表值原样透传');
assert(api.jobTypeLabel('全职') === 'Full-time', 'jobType en');
assert(api.defaultModuleTitle('experience') === 'Work Experience', '默认模块标题 en');
assert(api.sectionDisplayTitle({ type: 'experience' }) === 'Work Experience', '缺省 title en');
assert(api.sectionDisplayTitle({ type: 'experience', title: '工作经历' }) === 'Work Experience', '回填的默认中文 title 在 en 下视为缺省');
assert(api.sectionDisplayTitle({ type: 'experience', title: '我的经历' }) === '我的经历', '用户自定义 title 永不翻');

let h = api.SECTION_CONFIG.experience.renderItem({ company: 'C', position: 'P', startDate: '2022-01', isIntern: true, highlights: ['x'], tags: ['y'] }).innerHTML;
assert(h.indexOf('P (Intern)') >= 0, 'experience en 实习后缀, 实际 ' + h.slice(0, 120));
assert(h.indexOf('Jan 2022 \u2013 Present') >= 0, 'experience en 日期');
assert(h.indexOf('Key Achievements') >= 0 && h.indexOf('Skill Tags') >= 0, 'experience en 小节标题');
h = api.SECTION_CONFIG.education.renderItem({ school: 'S', degree: 'B', degreeType: 'fulltime', startDate: '2020-09', isUnified: true, overseasEdu: true }).innerHTML;
assert(h.indexOf('Full-time') >= 0 && h.indexOf('Overseas Study') >= 0, 'education en 枚举+tag');
h = api.SECTION_CONFIG.certificate.renderItem({ name: 'Cert', date: '2023-05', serial: 'NO1', url: 'https://x.com' }).innerHTML;
assert(h.indexOf('No. NO1') >= 0 && h.indexOf('Verify \u2197') >= 0 && h.indexOf('May 2023') >= 0, 'certificate en, 实际 ' + h);
h = api.SECTION_CONFIG.language.renderItem({ name: '英语', proficiency: '熟练', readingWriting: '良好' }).innerHTML;
assert(h.indexOf('English') >= 0 && h.indexOf('Listening/Speaking: Proficient') >= 0, 'language en 码表');

// 5. zh 回归 (stub 切回 zh) — 既有渲染一律不变
switchLang('zh');
assert(api.codeLabel('degreeType', 'fulltime') === '全日制', 'codeLabel zh');
assert(api.defaultModuleTitle('experience') === '工作经历', '默认模块标题 zh');
assert(api.sectionDisplayTitle({ type: 'experience', title: '工作经历' }) === '工作经历', 'zh 下回填 title 原样');
h = api.SECTION_CONFIG.experience.renderItem({ company: 'C', position: 'P', startDate: '2022-01', isIntern: true, highlights: ['x'] }).innerHTML;
assert(h.indexOf('P（实习）') >= 0 && h.indexOf('2022.01 - 至今') >= 0 && h.indexOf('工作业绩') >= 0, 'experience zh 不变');
h = api.SECTION_CONFIG.language.renderItem({ name: '英语', proficiency: '熟练' }).innerHTML;
assert(h.indexOf('英语') >= 0 && h.indexOf('听/说: 熟练') >= 0, 'language zh 不变');

console.log('i18n-render OK');
