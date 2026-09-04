// 折叠记忆自检 — utils.js sectionSig / itemSigs / toggleSig 签名键纯函数.
// 签名语义: 重排后跟随内容; 改名/改首字段后失效回落展开; 同名条目按出现序消歧.
// node test/collapse-persist.mjs 直接跑.
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'js');
const src = readFileSync(join(root, 'utils.js'), 'utf8');
const { sectionSig, itemSigs, toggleSig } = new Function(src + '; return { sectionSig: sectionSig, itemSigs: itemSigs, toggleSig: toggleSig };')();

function assert(cond, msg) { if (!cond) { console.error('FAIL: ' + msg); process.exit(1); } }

const exp = { type: 'experience', items: [{ company: '甲公司' }, { company: '乙公司' }] };
const expNamed = { type: 'experience', title: '实习经历', items: [{ company: '甲公司' }] };

// sectionSig: 有 title 用 title, 没用默认 label
assert(sectionSig(exp, '工作经历') === 'sec:experience:工作经历', '无 title 回退默认 label');
assert(sectionSig(expNamed, '工作经历') === 'sec:experience:实习经历', '有 title 用 title');
assert(sectionSig(null, 'X') === 'sec::X', '空 sec 不炸');
// 重排不影响签名 (无 index 成分)
assert(sectionSig(exp, '工作经历') === sectionSig({ type: 'experience', items: [] }, '工作经历'), 'items 变化不影响模块签名');

// itemSigs: 首字段值入签名, 同名按出现序消歧
const dup = { type: 'experience', items: [{ company: '甲' }, { company: '乙' }, { company: '甲' }] };
const sigs = itemSigs(dup, '工作经历', 'company');
assert(sigs[0] === 'it:sec:experience:工作经历:甲:0' && sigs[2] === 'it:sec:experience:工作经历:甲:1', '同名条目序号消歧');
assert(sigs[1] === 'it:sec:experience:工作经历:乙:0', '异名序号从 0');
assert(itemSigs({ type: 'summary' }, '自我评价', undefined).length === 0, '无 items 空数组');
assert(itemSigs(null, 'X', 'company').length === 0, '空 sec 不炸');

// toggleSig: 开关往返
const list = [];
toggleSig(list, 'a'); assert(list.length === 1 && list[0] === 'a', 'toggle 加');
toggleSig(list, 'a'); assert(list.length === 0, 'toggle 减');
toggleSig(list, 'a'); toggleSig(list, 'b'); assert(list.join(',') === 'a,b', '多键共存');

// 折叠签名在 en 界面/内容语言下的稳定性 (review 测试缺口) — 走真实 editor.js editorSectionSig (SECTION_CONFIG 默认 label
// 是中文常量, 不随 activeLang 漂移); 若将来误改成 defaultModuleTitle (按内容语言翻), 这里当场红.
let stubLang = 'zh';
globalThis.activeLang = function () { return stubLang; };
const src2 = ['i18n.js', 'utils.js', 'config.js', 'editor.js'].map(function (f) { return readFileSync(join(root, f), 'utf8'); }).join('\n');
const ed = new Function(src2 + '; return { editorSectionSig: editorSectionSig, editorItemSigs: editorItemSigs };')();
const secNoTitle = { type: 'experience', items: [{ company: '甲公司' }] };
stubLang = 'zh'; const sigZhS = ed.editorSectionSig(secNoTitle), sigZhI = ed.editorItemSigs(secNoTitle)[0];
stubLang = 'en'; const sigEnS = ed.editorSectionSig(secNoTitle), sigEnI = ed.editorItemSigs(secNoTitle)[0];
assert(sigZhS === sigEnS, '模块签名 en 界面下不变: ' + sigZhS + ' vs ' + sigEnS);
assert(sigZhI === sigEnI, '条目签名 en 界面下不变');
stubLang = 'zh';

console.log('PASS collapse-persist');
