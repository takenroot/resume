// 模糊日期容错 + md 导入 warning 聚合自检 — parseDateRange 常见变体 (仅年份/中文连接词/中文年月/present),
// parseMarkdown 未识别章节与日期 warning 攒一处由导入方聚合 toast (上限3条+计数). node test/date-fuzzy.mjs 直接跑.
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'js');
const utilSrc = readFileSync(join(root, 'utils.js'), 'utf8');
const mdSrc = readFileSync(join(root, 'markdown.js'), 'utf8');
const utils = new Function(utilSrc + '; return { parseDateRange: parseDateRange, parseDateSingle: parseDateSingle };')();
const md = new Function(utilSrc + '\n' + mdSrc + '; return { parseMarkdown: parseMarkdown, takeMarkdownImportWarnings: takeMarkdownImportWarnings };')();
const pdr = utils.parseDateRange, pds = utils.parseDateSingle;

function assert(cond, msg) { if (!cond) { console.error('FAIL: ' + msg); process.exit(1); } }
function eq(got, want, msg) { assert(JSON.stringify(got) === JSON.stringify(want), msg + ' — got ' + JSON.stringify(got)); }

// ---- 原有严格格式不回归 ----
eq(pdr('2022.01 - 至今'), { startDate: '2022-01', endDate: null }, '标准格式 + 至今');
eq(pdr('2019/3-2021/12'), { startDate: '2019-03', endDate: '2021-12' }, '斜杠/单位月份/无空格');
eq(pdr('2020.01-2024.06'), { startDate: '2020-01', endDate: '2024-06' }, '点分隔无空格');

// ---- 仅年份变体 (补默认月: 起=01 止=12, 是近似) ----
eq(pdr('2020-2024'), { startDate: '2020-01', endDate: '2024-12' }, '仅年份区间');
eq(pdr('2020至今'), { startDate: '2020-01', endDate: null }, '仅年份至今无分隔符');
eq(pdr('2020 至 今'), { startDate: '2020-01', endDate: null }, '中文 至 连接');
eq(pdr('2020 ~ 2024'), { startDate: '2020-01', endDate: '2024-12' }, '波浪号连接');
eq(pdr('2020到2024'), { startDate: '2020-01', endDate: '2024-12' }, '中文 到 连接');

// ---- 连接词/破折号变体 (带年月) ----
eq(pdr('2020.09—2024.06'), { startDate: '2020-09', endDate: '2024-06' }, 'em dash 连接');
eq(pdr('2020.09–2024.06'), { startDate: '2020-09', endDate: '2024-06' }, 'en dash 连接');
eq(pdr('2020年9月-2024年6月'), { startDate: '2020-09', endDate: '2024-06' }, '中文年月');
eq(pdr('2020年9月至2024年6月'), { startDate: '2020-09', endDate: '2024-06' }, '中文年月 + 至');

// ---- end 的其他「至今」写法 ----
eq(pdr('2020.01 - 现在'), { startDate: '2020-01', endDate: null }, '现在');
eq(pdr('2020.01 - present'), { startDate: '2020-01', endDate: null }, 'present');
eq(pdr('2020.01 - Now'), { startDate: '2020-01', endDate: null }, 'Now 大小写');

// ---- 仍判失败 (保原文 + warning, 不静默吞) ----
assert(pdr('2020年疫情期间') === null, '非日期文本判失败');
assert(pdr('2020-13 至 2024') === null, '月份 13 非法判失败');
assert(pdr('大概去年') === null, '纯自然语言判失败');
assert(pdr(null) === null && pdr(undefined) === null && pdr(123) === null, '非字符串判失败');

// ---- parseDateSingle: 中文年月收, 裸年份仍保原文 ----
assert(pds('2020年6月') === '2020-06', '中文年月单日期');
assert(pds('2020.06') === '2020-06', '标准单日期不回归');
assert(pds('2020') === null, '裸年份单日期判失败 (太模糊)');

// ---- md 导入 warning 聚合: 未识别章节 + 未识别日期 攒一处 ----
const d = md.parseMarkdown('## 个人信息\n- **姓名**：王五\n\n## 工作经历\n**某年某月 - 至今** | A公司 | 前端\n\n*   *   *\n\n**2020-2024** | B公司 | 后端\n\n## 兴趣爱好\n- 打球');
const w = md.takeMarkdownImportWarnings();
assert(w.length === 2, 'warning 攒齐 (1 未识别日期 + 1 未识别章节), got ' + w.length);
assert(w.some(function (x) { return x.indexOf('某年某月 - 至今') >= 0 && x.indexOf('保留原文') >= 0; }), '未识别日期 warning 含原文');
assert(w.some(function (x) { return x.indexOf('兴趣爱好') >= 0 && x.indexOf('跳过') >= 0; }), '未识别章节 warning');
assert(md.takeMarkdownImportWarnings().length === 0, 'take 后清空 (防跨导入串味)');
const exp = d.sections.filter(function (s) { return s.type === 'experience'; })[0];
assert(exp.items[0].startDate === '某年某月 - 至今', '未识别日期保原文进 startDate');
eq({ s: exp.items[1].startDate, e: exp.items[1].endDate }, { s: '2020-01', e: '2024-12' }, 'md 里仅年份区间走容错解析');

console.log('date-fuzzy self-check OK (25 assertions)');
