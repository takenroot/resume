# HTML 拼接安全审计 — 修复任务清单 (2026-09)

> 来源: 后台子代理审计报告 (只审不改)。22 个 HTML 构建函数经动态验证当前全部平衡, 无活跃 bug; 以下是温床/放大器/不对称项的修复清单。
> 执行约束: 纯静态零依赖 ES5; 新文案 zh/en 双侧入 site/js/i18n.js; 完成后逐文件 node --check + 全量 test/*.mjs 绿; 禁止 git 写操作 (由主 agent 验收提交)。

## 1. 永久防线: test/html-balance.mjs (最重要)
把审计用的「栈式配对校验」固化成自检: 在 node 里 stub document/localStorage, 实际调用 site/js 里全部 HTML 构建函数 (buildProfileFields / buildEditorPrefs / buildEditorLlm / buildEditorSectionForm / buildItemCard / mdToolbarHtml / buildVisToggles / buildEduToggles / renderItemFieldInput / renderProfileFieldInput / SECTION_CONFIG 各 renderItem / buildEduHead / editorContent 各函数), 对每个返回值做标签栈式配对断言 (开闭平衡 + 嵌套正确)。参考 test/llm-chunk.mjs 的 readFileSync+new Function 加载模式。AGENTS.md 自检清单登记。

## 2. H2: 折叠选择器改子选择器 (styles.css ~1587-1589)
`.editor-section.editor-module.is-collapsed .editor-module-body` 等三处的后代选择器 (空格) 改 ` > ` 子选择器; 同区域的折叠箭头 ::after 规则 (~1557) 同样处理。body 恒为直接子级, 零行为差异; 意外嵌套从「静默吞没」降级为「折叠失效但可见」。

## 3. M1: 证书链接协议白名单 (config.js:206)
projects renderItem (~148-150) 有 new URL + /^https?:$/ 守卫; 抽出公共 safeHref(url) 小函数 (放 config.js 顶部或 utils.js), certificate 的 cert-url 复用。非法协议不渲染链接 (或渲染纯文本)。

## 4. M2: {idx} 占位符误伤用户文本 (editor.js:64)
`cfg.editorContent(...).replace(/\{idx\}/g, idx)` 会把用户正文里的字面量 {idx} 改掉。改为只替换 name 属性里的占位 (如 name="sectionSummary.{idx}" 定点替换), 或换不可能出现在文本里的占位符 (如 \x00IDX\x00 再替换)。注意 config.js 两个 editorContent (summary/text) 都走这条路。

## 5. L3: firstElementChild 空值守卫 (editor.js applySectionReorderDom/applyItemReorderDom)
buildEditorSectionForm 对未知 type 返回 '' 时 tmp.firstElementChild=null, replaceWith(null) 插入文本 "null"。替换前断言非空, 否则回退 buildEditorForm() 全量重建。

## 6. L1+L2 顺手修
- editor.js:336 / renderer.js:177 头像 URL 进 CSS url(): 进 url() 前校验 data:/https?: 前缀 (或剔除 ' " \\ ( ) 字符), 不合法则当作无头像。
- llm.js:738 data-override-del 的 hash 键补 esc()。

## 验收
- 新自检 html-balance.mjs 绿 + 既有 20 套全绿 + 逐文件 node --check
- 冒烟: 折叠/展开模块正常 (H2 改动后行为不变), 证书链接 https 正常渲染
- CHANGELOG 记录
