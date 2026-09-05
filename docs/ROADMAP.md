# CV 项目路线图与已知问题

> 历史过程文档 (多版本+双语的设计/审查稿, 均已落地) 归档在 [archive/](archive/): design-versions-storage / design-llm-translate / design-i18n-audit / review-bilingual-round1.

## 一、需求对比 P0 缺口 (来自外部需求分析)

| 缺口 | 现状 | 预估成本 | 建议 |
|---|---|---|---|
| 多模板库 | 单一单栏版式 + 3 配色主题 (`academic`/`modern`/`simple` 在 `site/js/prefs.js:4`); `template/` 已有 5 种版式研究文档 (01~05) 沉淀但未落地; ATS 兼容性已实测通过 Boss直聘/智联招聘 (`README.md:11` / CHANGELOG [1.1.0]) | 中: 版式切换器 + 多套 CSS 主题 + 字段布局适配 | 模板多不等于版式多, 先做 1~2 种扩展版式 (双栏/分栏), 共享字段抽取走 `_EXP_SHARED` 模式 (`site/js/config.js:27`) 已铺好 |
| ~~多版本简历管理~~ ✅ 已交付 (feat/bilingual-versions) | `cv_versions` 索引 + `cv_data_<id>_<lang>` 槽位, 版本栏切换器 + ⚙ 管理面板 (新建/重命名/复制/删除), 老数据无感迁移 | — | 顺带交付中英双语: 英文版=版本级派生语言变体, BYOK LLM 翻译 |
| 富文本编辑 | 纯表单 + Markdown 导入导出 (`README.md:151`), 无所见即所得工具栏 | 中-高: WYSIWYG 库引入依赖 (与零依赖后端原则冲突), 或自写最小化 rich editor (contenteditable + 自定义命令) | 默认不做; 给 Markdown 增强快捷插入 (粗体/列表/链接按钮) 作为低成本替代 |
| 一页纸约束提示 | 自动分页 + bullet 级拆 (M3 bullet 级分页, CHANGELOG L63), 续页带续标记; 无精简提示 | 低-中: 加当前页数/预估行数统计 + 每模块字数超阈高亮 + 压缩模式按钮 (自动隐藏 summary 等) | 用户体验导向, 强烈建议做, 自动分页无法替代人工精简 |

**明确不做的 (与纯静态零后端架构冲突)**: 云端存储 / 分享链接 / 团队协作; AI 能力若加建议做成可选 BYOK 插件式 (用户自带 API key), 不引入服务端转发。

## 二、项目现存未解决问题

| 问题 | 出处 | 影响 | 建议 |
|---|---|---|---|
| ~~数据版本戳人工维护, 易漂移~~ ✅ 已交付 (feat/bilingual-versions) | 启动时 fetch fields.json 对齐, 不一致响亮 toast, fetch 失败静默降级 | — | 仍建议上游 vendor 升级时同步 bump version |
| 头像存 localStorage, 跨浏览器/设备需重传 | `README.md:192` 部署章节 + `site/js/data.js:152-155` (`AVATAR_PREFIX` 按姓名绑定槽位) | 用户换设备/清缓存即丢 | 已在文档告知; 长期可做导出/导入 base64 头像打包到 JSON 开关 |
| PNG 导出文字不可搜索 | `README.md:56` PDF/PNG 章节明确标注 | OCR 友好场景失效 | 已是设计取舍 (图片即图片, PDF 即 PDF), 文档已警示, 不修 |
| 编辑器 ↑↓ 排序无拖拽, 体验差 | `site/js/editor.js:26-27` (模块 ↑↓), `:66-67` (条目 ↑↓), 全是 button; CHANGELOG [1.2.0] L57 引入但未升级 | 长列表排序低效 | ~~本次迭代解决~~ ✅ 已解决 (见下一节) |
| 编辑器折叠状态刷新即丢 | `site/js/editor.js:367-369` (`classList.toggle('is-collapsed')`); CHANGELOG [1.2.0] L137 明示不持久化 | 大简历打开全展开, 反复点折叠 | ~~本次迭代解决~~ ✅ 已解决 (见下一节) |
| ~~单备份槽位易覆盖~~ ✅ 已交付 (feat/bilingual-versions) | `cv_backups` 滚动 5 份 {ts,reason,versionId,lang}, 恢复列表可选, 跨版本恢复明示 | — | diff 预览未做, 后续可加 |
| ~~Markdown 导入对模糊日期容错弱~~ ✅ 已交付 (feat/bilingual-versions) | parseDateRange 收仅年份/中文年月/present 等变体, warning 聚合上限 3 条+计数 | — | — |
| 招聘平台字段映射与 superset 易漂移 | `docs/SCHEMA_NAMING.md` 全文 + `test/fields-sync.mjs` | 加字段忘同步文档 | 已通过 tests 守住; 文档维护靠人工 |
| ~~THEMES 默认键顺序敏感~~ ✅ 已交付 (feat/bilingual-versions) | DEFAULT_THEME='modern' 显式化, FIRST_THEME 仅兜底 | — | — |
| ~~头像裁剪比例硬上限 2:1 静默丢旧裁剪~~ ✅ 丢弃时 toast 明示+即落盘防重复 | `site/js/prefs.js` 旗标 + app.js `flushPendingToasts` | — |零 | 备份里保留旧值 + 提示该比例不再支持, 已回 cover |
| cv_errors 本地队列不外发 | `site/js/app.js:42-50` (明确注释不外发) | 真实线上 bug 无法收集 | 设计取舍; 提供可选 URL 上报开关 (用户 opt-in) |
| 关键 bug fix 反映的脆弱点 | git log `fda277d` Ctrl+C / `135e92b` v2 重构 / `932eec9` avatar 13 项 / `a41d662` flex 挤扁 | 单点补丁模式易回归 | Playwright 回归 (CHANGELOG [1.2.0] 已有 30+ 场景) 应 CI 化 |

## 三、本次迭代 (✅ 已完成)

| 功能 | 说明 |
|---|---|
| 拖拽排序 ✅ | 模块/条目加 ⠿ 拖拽手柄 (HTML5 DnD, `reorderArray`/`dndInsertIndex` 纯函数 + `test/reorder-array.mjs`), ↑↓ 保留作触屏兜底, 落点指示线, 条目限同模块内 |
| 折叠状态记忆 ✅ | 编辑器模块/条目折叠状态按内容签名键 (`sectionSig`/`itemSigs`) 存 `cv_prefs.collapsed`, 重建/排序/刷新后 `restoreCollapseState` 回放 (`test/collapse-persist.mjs`); Playwright 冒烟验证通过 |

## 四、第二轮迭代: 多版本+中英双语 (✅ 已完成, feat/bilingual-versions)

| 功能 | 说明 |
|---|---|
| 多版本管理 ✅ | 版本×语言存储模型 (cv_versions/cv_active/cv_data_<id>_<lang>), 老数据无感迁移, 切换器+⚙管理面板, 头像绑版本 id |
| 中英双语 BYOK ✅ | OpenAI兼容/Claude 双 adapter 直连, 术语表/增量重译/隐私确认/断点续传/取消/测试连接; en 渲染适配 (日期/枚举/默认标题); en 槽只读派生物契约 |
| 界面 i18n ✅ | 307 键双语包, t/ct 双通道, 默认中文 |
| 流程资产 | 设计文档 docs/design-*.md ×3, 审查报告 docs/review-bilingual-round1.md, 自检 18 套件 + Playwright 冒烟 59 断言 |

## 五、第三轮迭代: 外壳 UI + backlog 清理 (✅ 已完成, feat/ui-shell-polish)

- 外壳 Notion/Linear 风精化 (设计令牌/折叠动画/动效护栏), 拖拽指示线误导+排序不实时渲染修复
- backlog 七项清零: overrides 单字段覆盖 (en 手改自动存 hash 级覆盖, 翻译不再冲掉, 术语表面板可移除) / 清除 Key+密码可见性 / review#14 孤儿老键补灌 / 渲染期语言缓存 / 备份恢复 diff 预览 / 裁剪超限 toast / Markdown 快捷工具条 (B/列表/链接)

遗留 (下轮候选): Claude CORS 实网复测 (需用户 key); 海外 ATS 实测; 成本估算覆盖更多模型; 一页纸提示; 多模板库; 头像跨设备打包导出; Playwright 冒烟 CI 化; cv_errors opt-in 上报 实测 (Workday/Greenhouse)。