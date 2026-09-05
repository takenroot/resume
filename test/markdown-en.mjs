// 英文 Markdown 导出 + 回导自检 (review major#3) — buildMarkdown 全程走内容语言 ct()
// (头部/章节标题/字段名/skills 表头), parseMarkdown 章节表双语 (中文/英文标题都能回导),
// 英文日期区间 (Jan 2022 – Jun 2024) 经 utils.js EN 月格式解析回 startDate/endDate.
// node test/markdown-en.mjs 直接跑. 加载模式同 i18n-render (readFileSync + new Function, activeLang stub 切内容语言).
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

let stubLang = 'en';
globalThis.activeLang = function () { return stubLang; };

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'js');
const src = ['i18n.js', 'utils.js', 'config.js', 'markdown.js'].map(function (f) { return readFileSync(join(root, f), 'utf8'); }).join('\n');
const api = new Function(src + '; return { buildMarkdown: buildMarkdown, parseMarkdown: parseMarkdown, takeMarkdownImportWarnings: takeMarkdownImportWarnings, invalidateLangCache: invalidateLangCache };')();

function assert(cond, msg) { if (!cond) { console.error('FAIL: ' + msg); process.exit(1); } }

// fixture: en 槽数据 (翻译物化后的形状 — 内容是英文, 模块无自定义 title)
function fixture() {
  return {
    schemaVersion: '2026-08-19',
    profile: { name: 'San Zhang', title: 'Senior Frontend Engineer', workYears: '5 years', phone: '13800000000', email: 'a@b.com', jobStatus: 'open' },
    sections: [
      { type: 'experience', items: [{ company: 'Alibaba', position: 'Frontend Engineer', startDate: '2022-01', endDate: '2024-06', summary: 'Led order system revamp.', highlights: ['Improved perf by 50%'], tags: ['Vue'] }] },
      { type: 'education', items: [{ school: 'Nanjing University', major: 'Computer Science', startDate: '2015-09', endDate: '2019-06' }] },
      { type: 'skills', items: [{ name: 'Frontend', detail: 'Vue & React' }] },
      { type: 'summary', items: ['Self-driven engineer'] }
    ]
  };
}

// ---- 1. en 导出: 头部/章节标题/字段名/表头/日期全英文 ----
const md = api.buildMarkdown(fixture());
assert(md.indexOf('## Profile') === 0, '头部章节英文 (## Profile), 实际开头 ' + JSON.stringify(md.slice(0, 40)));
assert(md.indexOf('- **Name**: San Zhang') >= 0, '字段名英文 + 半角冒号');
assert(md.indexOf('- **Experience**: 5 years') >= 0, 'workYears 字段名英文');
assert(md.indexOf('- **Job Status**: Employed, open to opportunities') >= 0, '枚举码按内容语言英译');
assert(md.indexOf('- **Phone**: 13800000000') >= 0 && md.indexOf('- **Email**: a@b.com') >= 0, '电话邮箱字段名英文');
assert(md.indexOf('## Work Experience') >= 0 && md.indexOf('## Education') >= 0, '缺省章节标题英文 (module.*)');
assert(md.indexOf('## Skills') >= 0 && md.indexOf('## Professional Summary') >= 0, 'skills/summary 章节英文');
assert(md.indexOf('| Category | Details |') >= 0, 'skills 表头英文 (mdPrefix 函数化)');
assert(md.indexOf('**Jan 2022 – Jun 2024** | Alibaba | Frontend Engineer') >= 0, 'en 日期区间 (en dash)');
assert(md.indexOf('工作经历') < 0 && md.indexOf('个人信息') < 0 && md.indexOf('姓名') < 0, 'en 导出无硬编码中文框架文案');

// ---- 2. en md 回导: 英文章节标题/字段名/日期都能认 (双向) ----
const d2 = api.parseMarkdown(md);
assert(d2.profile.name === 'San Zhang' && d2.profile.title === 'Senior Frontend Engineer', 'en 字段名 Name/Title 回导');
assert(d2.profile.workYears === '5 years' && d2.profile.phone === '13800000000' && d2.profile.email === 'a@b.com', 'en Experience/Phone/Email 回导');
assert(d2.profile.jobStatus === 'Employed, open to opportunities', 'jobStatus 英文值原样回导 (导入侧转码归 migrate 管)');
const types = d2.sections.map(function (s) { return s.type; });
assert(types.join(',') === 'experience,education,skills,summary', '英文章节标题映射回 type, 实际 ' + types.join(','));
const e0 = d2.sections[0].items[0];
assert(e0.company === 'Alibaba' && e0.position === 'Frontend Engineer', 'experience 条目回导');
assert(e0.startDate === '2022-01' && e0.endDate === '2024-06', 'en 日期区间解析回 ISO, 实际 ' + JSON.stringify({ s: e0.startDate, e: e0.endDate }));
const ed0 = d2.sections[1].items[0];
assert(ed0.school === 'Nanjing University' && ed0.major === 'Computer Science' && ed0.startDate === '2015-09' && ed0.endDate === '2019-06', 'education 条目+日期回导');
const sk = d2.sections[2];
assert(sk.items.length === 1 && sk.items[0].name === 'Frontend' && sk.items[0].detail === 'Vue & React', 'skills 表回导 (英文表头 Category 行跳过)');
const su = d2.sections[3];
assert(su.items.length === 1 && su.items[0] === 'Self-driven engineer', 'summary 列表回导');

// ---- 3. 中文路径不回归: zh 导出仍全中文, 中文标题照常回导 ----
stubLang = 'zh';
api.invalidateLangCache(); // ponytail: contentLang 渲染期缓存 (review nit#19) — stub 切语言后手动失效, 同 data.js 钩子约定.
const mdZh = api.buildMarkdown({ profile: { name: '张三', title: '工程师' }, sections: [{ type: 'experience', items: [{ company: '甲公司', startDate: '2022-01' }] }] });
assert(mdZh.indexOf('## 个人信息') === 0 && mdZh.indexOf('- **姓名**：张三') >= 0 && mdZh.indexOf('## 工作经历') >= 0, 'zh 导出不变 (全角冒号+中文标题)');
const d3 = api.parseMarkdown(mdZh);
assert(d3.profile.name === '张三' && d3.sections[0].type === 'experience' && d3.sections[0].items[0].company === '甲公司', '中文标题回导不变');

console.log('markdown-en self-check OK (export en + round-trip + zh 回归)');
