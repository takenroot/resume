// LLM 翻译管线自检 — 白名单收集/内容寻址增量/分块/prompt 组装/响应解析/物化/adapter 请求体 (mock fetch).
// node test/llm-chunk.mjs 直接跑. 加载模式同既有自检 (readFileSync + new Function).
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'js');
const src = ['i18n.js', 'utils.js', 'llm.js'].map(function (f) { return readFileSync(join(root, f), 'utf8'); }).join('\n');
const api = new Function(src + '; return { collectTranslatableUnits: collectTranslatableUnits, buildTranslationPlan: buildTranslationPlan, splitBatches: splitBatches, buildBatchPayload: buildBatchPayload, estimateCost: estimateCost, buildEnData: buildEnData, llmHashText: llmHashText, normalizeEnMeta: normalizeEnMeta, _extractJson: _extractJson, _parseBatchResponse: _parseBatchResponse, llmStaticMap: llmStaticMap, llmInvalidateTerm: llmInvalidateTerm, llmApplyGlossaryChange: llmApplyGlossaryChange, guessGlossaryTerms: guessGlossaryTerms, LLM_ADAPTERS: LLM_ADAPTERS, _fetchJson: _fetchJson, LLM_BATCH_CHARS: LLM_BATCH_CHARS, LLM_BATCH_ITEMS: LLM_BATCH_ITEMS };')();

function assert(cond, msg) { if (!cond) { console.error('FAIL: ' + msg); process.exit(1); } }

// ---- fixture: 全特征中文简历 ----
function fixture() {
  return {
    schemaVersion: '2026-08-19',
    profile: {
      name: '张三', title: '高级前端工程师', workYears: '5年', firstWorkDate: '2019-07',
      jobStatus: 'open', nativePlace: '江苏南京', gender: '男', birthDate: '1995-03-01',
      phone: '13800000000', email: 'a@b.com', github: 'github.com/x', wechat: 'wx',
      expectIndustry: '互联网',
      expectJobs: { title: '前端架构师', jobType: '全职', cities: ['上海', '杭州'], salary: { low: 30, high: 50 } }
    },
    sections: [
      { type: 'experience', title: '工作经历', items: [
        { company: '阿里巴巴', position: '前端工程师', industry: '电商', department: '订单部',
          startDate: '2022-01', endDate: '2024-06', summary: '负责订单系统核心链路重构。',
          highlights: ['性能提升 50%'], tags: ['Vue', '团队协作'], isIntern: false }
      ] },
      { type: 'education', items: [
        { school: '南京大学', major: '计算机科学', degree: '本科', degreeType: 'fulltime',
          isUnified: true, overseasEdu: false, startDate: '2015-09', endDate: '2019-06',
          courses: ['数据结构'], campus: ['学生会主席'], thesis: '基于图神经网络的推荐系统' }
      ] },
      { type: 'projects', items: [
        { name: '简历生成器', role: '独立开发者', link: 'https://x.dev', startDate: '2023-01',
          tags: ['React'], summary: '纯静态简历工具。', highlights: ['月活 1k'] }
      ] },
      { type: 'skills', items: [{ name: '前端框架', detail: '熟悉 Vue 与 React 生态' }] },
      { type: 'language', items: [{ name: '英语', proficiency: '熟练', level: 'CET-6', readingWriting: '良好' }] },
      { type: 'summary', items: ['自驱型工程师'] },
      { type: 'text', content: '补充说明文字。' },
      { type: 'timeline', items: [{ startDate: '2020-01', heading: '参军', tag: '军旅', summary: '服役两年。', highlights: ['优秀士兵'] }] },
      { type: 'certificate', items: [{ name: 'PMP', issuer: 'PMI 协会', date: '2021-06', serial: 'NO.1', url: 'https://verify.x' }] }
    ]
  };
}

/* 1. 白名单: 日期/URL/邮箱/电话/枚举码/数值/boolean/证书编号不进 units */
const units = api.collectTranslatableUnits(fixture());
const texts = units.map(function (u) { return u.text; });
['2022-01', '2024-06', '2019-07', '1995-03-01', '13800000000', 'a@b.com', 'github.com/x', 'wx',
 'https://x.dev', 'https://verify.x', 'NO.1', 'CET-6', 'open', 'fulltime', '2021-06'].forEach(function (v) {
  assert(texts.indexOf(v) < 0, '不翻字段进了 units: ' + v);
});
// 静态码表字段 (gender/jobType/language) 不进 LLM units
['男', '全职', '英语', '熟练', '良好'].forEach(function (v) {
  assert(texts.indexOf(v) < 0, '静态映射字段进了 units: ' + v);
});
// 散文/专名进 units, kind 正确
const byText = {}; units.forEach(function (u) { byText[u.text] = u; });
assert(byText['负责订单系统核心链路重构。'] && byText['负责订单系统核心链路重构。'].kind === 'prose', 'summary 散文缺失');
assert(byText['阿里巴巴'] && byText['阿里巴巴'].kind === 'proper', 'company 专名缺失');
assert(byText['南京大学'] && byText['南京大学'].kind === 'proper', 'school 专名缺失');
assert(byText['张三'] && byText['张三'].kind === 'proper', 'profile.name 专名缺失');
assert(byText['前端框架'] && byText['前端框架'].kind === 'proper', 'skills name 专名缺失');
assert(byText['PMI 协会'] && byText['PMI 协会'].kind === 'proper', 'issuer 专名缺失');
assert(byText['军旅'] && byText['军旅'].kind === 'proper', 'timeline tag 专名缺失');
assert(byText['自驱型工程师'] && byText['补充说明文字。'] && byText['上海'], 'summary/text/cities 散文缺失');
assert(byText['团队协作'], 'experience tags 缺失');
console.log('1. 白名单收集 ok (' + units.length + ' units)');

/* 2. hash 稳定性 + 内容寻址: 重排 sections 后 pending=0; 改一字段 pending=1 */
const d0 = fixture();
let meta = api.normalizeEnMeta(null);
const plan0 = api.buildTranslationPlan(d0, meta);
assert(plan0.pending.length > 0 && plan0.hitCount === 0, '空 meta 全 pending');
plan0.pending.forEach(function (u) { meta.translations[u.hash] = { src: u.text, dst: 'EN:' + u.hash, at: 'x' }; });
// 相同文本只译一次: 塞个重复文本验证去重
const dup = fixture();
dup.sections[3].items.push({ name: '前端框架', detail: '熟悉 Vue 与 React 生态' });
assert(api.collectTranslatableUnits(dup).length === units.length + 2, '重复条目各算单元');
const planDup = api.buildTranslationPlan(dup, meta);
assert(planDup.pending.length === 0, '相同文本按 hash 去重, 已有翻译不重复 pending');
const reordered = fixture();
reordered.sections.reverse();
assert(api.buildTranslationPlan(reordered, meta).pending.length === 0, '重排 sections 后 pending=0 (内容寻址)');
const changed = fixture();
changed.sections[0].items[0].summary = '负责订单系统核心链路重构与稳定性治理。';
const planC = api.buildTranslationPlan(changed, meta);
assert(planC.pending.length === 1 && planC.pending[0].text === changed.sections[0].items[0].summary, '改一字段 pending=1');
console.log('2. 内容寻址增量 ok');

/* 3. 分块: 字符/条数双上限, 超长独占 */
const many = [];
for (let i = 0; i < 45; i++) many.push({ hash: 'h' + i, text: '短' + i, kind: 'prose' });
const b1 = api.splitBatches(many);
assert(b1.length === 3 && b1[0].length === 20 && b1[1].length === 20 && b1[2].length === 5, 'BATCH_ITEMS=20 切分, 实际 ' + b1.map(function (b) { return b.length; }));
const big = [];
for (let i = 0; i < 4; i++) big.push({ hash: 'b' + i, text: new Array(1001).join('字'), kind: 'prose' }); // 每条 1000 字
const b2 = api.splitBatches(big);
assert(b2.length === 2 && b2[0].length === 2 && b2[1].length === 2, 'BATCH_CHARS=2500 切分, 实际 ' + b2.map(function (b) { return b.length; }));
const huge = [{ hash: 'x', text: new Array(3001).join('字'), kind: 'prose' }, { hash: 'y', text: '短', kind: 'prose' }];
const b3 = api.splitBatches(huge);
assert(b3[0].length === 1 && b3[0][0].hash === 'x', '超长单条独占一批不拆句');
console.log('3. 分块 ok');

/* 4. prompt 组装: glossary 注入 + id/text 映射 */
const payload = JSON.parse(api.buildBatchPayload([{ hash: 'a1', text: '阿里巴巴' }], { '阿里巴巴': 'Alibaba' }));
assert(payload.glossary['阿里巴巴'] === 'Alibaba', 'glossary 注入 payload');
assert(payload.items[0].id === 'a1' && payload.items[0].text === '阿里巴巴', 'items id/text');
assert(/translate zh-CN/.test(payload.task), 'task 说明');
console.log('4. prompt 组装 ok');

/* 5. _extractJson: 围栏/废话/串内花括号 */
assert(api._extractJson('```json\n{"a":1}\n```') === '{"a":1}', '围栏抠 JSON');
assert(api._extractJson('好的，结果如下 {"a":{"b":"}{"}} 以上') === '{"a":{"b":"}{"}}', '废话包裹 + 串内花括号');
assert(api._extractJson('no json here') === null, '无 JSON 返回 null');
console.log('5. _extractJson ok');

/* 6. _parseBatchResponse: 缺 id 只记该条 missing; 非 JSON 整批 throw */
const pr = api._parseBatchResponse('{"translations":{"h1":"Led X"}}', [{ hash: 'h1', text: 'a' }, { hash: 'h2', text: 'b' }]);
assert(pr.translations.h1 === 'Led X' && pr.missing.length === 1 && pr.missing[0] === 'h2', '缺 id 记 missing');
const pr2 = api._parseBatchResponse('```\n{"h1":"X"}\n```', [{ hash: 'h1', text: 'a' }]);
assert(pr2.translations.h1 === 'X', '围栏响应经 _extractJson 兜底');
let threw = false;
try { api._parseBatchResponse('totally not json', [{ hash: 'h1', text: 'a' }]); } catch (e) { threw = e.llmType === 'bad_response'; }
assert(threw, '整批非 JSON throw bad_response');
console.log('6. _parseBatchResponse ok');

/* 7. 成本估算单调性 + 价目表 */
const mkPlan = function (n) { return { pending: [{ hash: 'h', text: new Array(n + 1).join('字'), kind: 'prose' }], totalChars: n }; };
const eSmall = api.estimateCost(mkPlan(100), { model: 'deepseek-chat' });
const eBig = api.estimateCost(mkPlan(10000), { model: 'deepseek-chat' });
assert(eBig.tokensIn > eSmall.tokensIn && eBig.tokensOut > eSmall.tokensOut, 'token 估算单调');
assert(eSmall.price > 0, '已知模型出价');
assert(api.estimateCost(mkPlan(100), { model: 'unknown-x' }).price === undefined, '未知模型不出价');
console.log('7. 成本估算 ok');

/* 8. buildEnData: overrides 优先 / 专名 glossary 直中 / 静态码表 / missing 留中文 */
const d8 = fixture();
const m8 = api.normalizeEnMeta(null);
m8.glossary['阿里巴巴'] = 'Alibaba';
m8.glossary['南京大学'] = 'Nanjing University';
const hSummary = api.llmHashText('负责订单系统核心链路重构。');
const hPos = api.llmHashText('前端工程师');
m8.translations[hSummary] = { src: 'x', dst: 'Led order system revamp.', at: 'x' };
m8.overrides[hPos] = 'Staff Frontend Engineer'; // override 优先于 translations
m8.translations[hPos] = { src: 'x', dst: 'Frontend Engineer', at: 'x' };
const built = api.buildEnData(d8, m8);
assert(built.enData.profile.gender === 'Male', 'gender 静态映射');
assert(built.enData.profile.expectJobs.jobType === 'Full-time', 'jobType 静态映射');
const lang8 = built.enData.sections[4].items[0];
assert(lang8.name === 'English' && lang8.proficiency === 'Proficient' && lang8.readingWriting === 'Good' && lang8.level === 'CET-6', 'language 静态映射 + level 不动');
assert(built.enData.sections[0].items[0].company === 'Alibaba', '专名 glossary 直中 (无 translations 也翻)');
assert(built.enData.sections[0].items[0].summary === 'Led order system revamp.', 'translations 命中');
assert(built.enData.sections[0].items[0].position === 'Staff Frontend Engineer', 'overrides 优先');
assert(built.enData.sections[0].items[0].startDate === '2022-01', '日期原样');
assert(built.enData.profile.title === '高级前端工程师', '未译留中文');
assert(built.missing.indexOf('profile.title') >= 0, 'missing 收录未译路径, 实际 ' + built.missing.slice(0, 5));
console.log('8. buildEnData ok');

/* 9. glossary 改动失效: 含该词的已译字段 hash 被删 */
const d9 = fixture();
const m9 = api.normalizeEnMeta(null);
const hSum9 = api.llmHashText('在阿里巴巴负责支付链路。');
d9.sections[0].items[0].summary = '在阿里巴巴负责支付链路。';
m9.glossary = { '阿里巴巴': 'Alibaba' };
m9.translations[hSum9] = { src: 'x', dst: 'Worked on payment at Alibaba.', at: 'x' };
const n9 = api.llmApplyGlossaryChange(d9, m9, {}); // 删掉词条
assert(n9 === 1 && !m9.translations[hSum9], '删词条 → 含词译文失效');
assert(Object.keys(m9.glossary).length === 0, 'glossary 已更新');
// 预填猜词
const guess = api.guessGlossaryTerms(fixture());
assert(guess.indexOf('张三') >= 0 && guess.indexOf('阿里巴巴') >= 0 && guess.indexOf('南京大学') >= 0 && guess.indexOf('PMI 协会') >= 0, '空表预填 姓名/公司/学校/issuer');
console.log('9. glossary 失效 ok');

/* 10. adapter 请求体格式 (mock fetch) */
const realFetch = globalThis.fetch;
let calls = [];
function mockRespond(handler) {
  calls = [];
  globalThis.fetch = function (url, opts) {
    calls.push({ url: url, opts: opts });
    return Promise.resolve(handler(url, opts));
  };
}
function okJson(obj) { return { ok: true, status: 200, json: function () { return Promise.resolve(obj); }, text: function () { return Promise.resolve(JSON.stringify(obj)); } }; }

// 10a. openai_compat: response_format/messages/Authorization + 响应 choices[0].message.content
mockRespond(function () { return okJson({ choices: [{ message: { content: JSON.stringify({ translations: { h1: 'Led X' } }) } }] }); });
let out = await api.LLM_ADAPTERS.openai.translate([{ hash: 'h1', text: '负责重构' }], { '阿里': 'Alibaba' }, { endpoint: 'https://gw.example/v1/chat/completions', model: 'deepseek-chat', apiKey: 'sk-1' });
assert(out.translations.h1 === 'Led X', 'openai 响应解析');
let req = JSON.parse(calls[0].opts.body);
assert(calls[0].opts.headers['Authorization'] === 'Bearer sk-1', 'openai Authorization 头');
assert(req.model === 'deepseek-chat' && req.temperature === 0.2, 'openai body model/temperature');
assert(req.response_format && req.response_format.type === 'json_object', 'openai response_format');
assert(req.messages[0].role === 'system' && req.messages[1].role === 'user', 'openai messages 结构');
assert(JSON.parse(req.messages[1].content).glossary['阿里'] === 'Alibaba', 'openai user payload 带 glossary');
console.log('10a. openai adapter 请求体 ok');

// 10b. response_format 400 降级: 第一次带 rf 被 400, 重试不带 rf 成功
let first = true;
mockRespond(function () {
  if (first) { first = false; return { ok: false, status: 400, text: function () { return Promise.resolve('response_format not supported'); } }; }
  return okJson({ choices: [{ message: { content: '{"translations":{"h1":"Led Y"}}' } }] });
});
out = await api.LLM_ADAPTERS.openai.translate([{ hash: 'h1', text: '负责重构' }], {}, { endpoint: 'https://gw.example', model: 'm', apiKey: 'k' });
assert(out.translations.h1 === 'Led Y' && calls.length === 2, '400 降级重试');
assert(!('response_format' in JSON.parse(calls[1].opts.body)), '降级后去掉 response_format');
console.log('10b. response_format 降级 ok');

// 10c. 401 → auth, 不重试 (一次调用即抛)
mockRespond(function () { return { ok: false, status: 401, text: function () { return Promise.resolve('invalid key'); } }; });
threw = false;
try { await api.LLM_ADAPTERS.openai.translate([{ hash: 'h1', text: 'x' }], {}, { endpoint: 'e', model: 'm', apiKey: 'k' }); }
catch (e) { threw = e.llmType === 'auth' && e.status === 401; }
assert(threw && calls.length === 1, '401 归一 auth 且不重试, calls=' + calls.length);
console.log('10c. 错误归一 (auth) ok');

// 10d. fetch reject (TypeError) → network, 由 _fetchJson 直测 (避开重试退避等待)
globalThis.fetch = function () { return Promise.reject(new TypeError('Failed to fetch')); };
threw = false;
try { await api._fetchJson('https://x', { method: 'POST' }); } catch (e) { threw = e.llmType === 'network' && /CORS/.test(e.message); }
assert(threw, 'fetch reject 归一 network + CORS 提示');
console.log('10d. 错误归一 (network) ok');

// 10e. claude: prefill assistant '{' + 头 + 响应 content[0].text 补 '{' 解析
mockRespond(function () { return okJson({ content: [{ text: '"translations":{"h1":"Led Z"}}' }] }); });
out = await api.LLM_ADAPTERS.claude.translate([{ hash: 'h1', text: '负责重构' }], {}, { endpoint: 'https://api.anthropic.com/v1/messages', model: 'claude-sonnet-4-5', apiKey: 'sk-ant' });
assert(out.translations.h1 === 'Led Z', 'claude prefill 响应解析');
req = JSON.parse(calls[0].opts.body);
assert(calls[0].opts.headers['x-api-key'] === 'sk-ant', 'claude x-api-key 头');
assert(calls[0].opts.headers['anthropic-version'] === '2023-06-01', 'claude anthropic-version');
assert(calls[0].opts.headers['anthropic-dangerous-direct-browser-access'] === 'true', 'claude 浏览器直连头');
assert(req.messages[req.messages.length - 1].role === 'assistant' && req.messages[req.messages.length - 1].content === '{', 'claude assistant prefill');
assert(req.system && req.max_tokens === 4096, 'claude system/max_tokens');
console.log('10e. claude adapter 请求体 ok');

globalThis.fetch = realFetch;
console.log('llm-chunk.mjs: all checks passed');
