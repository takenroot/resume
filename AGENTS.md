# Project Instructions

This file provides context for AI assistants working on this project.

## Project Type: CV Resume Web (Vanilla HTML/CSS/JS)

## Build / Test Commands

No build step — edit source files directly, reload browser.

- **Dev server:** `cd site && python3 -m http.server 8000` (or `bash start.sh`)
- **Self-checks:** 全量跑 `for t in test/*.mjs; do node $t; done` (含 validate-schema / collect-form / render-tags / markdown-profile / fields-sync / header-visibility / avatar-crop / paginate-split / migrate-v2 / reorder-array / collapse-persist / versions-store / backup-rolling / date-fuzzy / i18n-render / llm-chunk / llm-flow / markdown-en / en-overrides / md-toolbar); 逐文件语法: `for f in site/js/*.js; do node --check $f; done` (node --check 多文件参数只查第一个, 必须逐个跑)。关键触发: `node test/validate-schema.mjs` / `collect-form.mjs` / `render-tags.mjs` / `markdown-profile.mjs` / `fields-sync.mjs` / `header-visibility.mjs` / `avatar-crop.mjs` / `paginate-split.mjs` / `migrate-v2.mjs` / `reorder-array.mjs` / `collapse-persist.mjs` (frameworkless, 直接跑; 改 config/data/editor/markdown 后必跑; 改字段后必跑 fields-sync; 改头部渲染/装箱后必跑 header-visibility; 改头像裁剪换算后必跑 avatar-crop; 改分页后必跑 paginate-split; 改迁移/归一逻辑后必跑 migrate-v2; 改拖拽重排/落点换算后必跑 reorder-array; 改折叠签名/记忆后必跑 collapse-persist)
- **Syntax:** `node --check site/js/*.js`

## Project Structure

| Path | Purpose |
|---|---|
| `site/` | Document root — deploy this directory |
| `site/index.html` | Resume page shell, CDN imports (html2canvas) |
| `site/styles.css` | All styles (layout, editor, toolbar, print @media) |
| `site/js/` | Modular JS — app.js (entry), editor.js, renderer.js, pagination.js, zoom.js, config.js, utils.js, markdown.js, data.js, prefs.js, i18n.js (语言包+t/ct), llm.js (BYOK 翻译管线: OpenAI兼容/Claude adapter) |
| `site/data.json` | Default resume data (tracked seed file, 不是个人数据) |
| `site/fields.json` | 字段全集, vendor 自 cv-autofill — 只读, 只能整体替换升级, 分歧由 test/fields-sync.mjs 抓住 |
| `test/` | Frameworkless node self-checks (*.mjs) |

## PDF / PNG Export

Two modes available:
- **导出 PNG（图片）** — html2canvas screenshot, one PNG per page (text not searchable)
- **导出 PDF（浏览器打印）** — `window.print()` via `@media print` (text searchable)

## Important Notes

- 字体策略：屏幕 + 打印均使用系统字体（`PingFang SC`、`Microsoft YaHei`、`Segoe UI` 等），不再引入 `@font-face` 自定义字体；早期 NotoSansSC 子集字体方案已在 `027ba5c` 撤回（Chrome print 会把自定义中文字体转路径，导致 PDF 文字层丢失）
- 头部两层约定：必备行 `.identity-essential` (icon+值： 职位/电话/意向城市/经验) + 胶囊层 `.identity-line` (其余可选字段 + 期望标签, `packPillRows` 装箱排版, 在可见克隆上 `reflowPillRows` 重测); 头部样式开关 (版式预设/显隐/对齐/头像形状/胶囊密度/分隔线/纯文本) 全存 `cv_prefs` localStorage, 永不进 cvData/导出
- 版本×语言存储模型：`cv_versions` 版本索引 / `cv_active {id,lang}` 指针 / `cv_data_<id>_<lang>` 数据槽 (老 `cv_data` 单槽首启自动迁移) / `cv_data_<id>_en_meta` 翻译元数据 (源hash+术语表); 英文版是版本下的派生语言变体 (非全局), 翻译永远 zh→en 单向, en 槽手改自动存为 hash 级字段覆盖 (overrides, 重译不冲掉, 术语表面板可逐条移除; 编辑器有常驻提示条); 头像绑版本 id (`__cv_avatar_v_<id>`); 备份 `cv_backups` 滚动 5 份
- i18n 约定：`t(key)`=界面语言 (`cv_prefs.uiLang` 默认 zh), `ct(key)`=内容语言 (当前版本语言槽); 新文案必须 zh/en 双侧入 `site/js/i18n.js` (test/i18n-render.mjs 断言键集相等); LLM 配置存 `cv_prefs.llm`, 只在编辑器「页面设置 → AI 翻译」, 首页不露
- `site/data.json` is initial seed only — after first browser edit, `localStorage` takes over
- 个人数据文件一律不进仓库 (docs/resume-data*.json 等保持 untracked, 提交显式列路径)
