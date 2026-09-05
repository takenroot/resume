# 代码审查 Round 1 — 多版本+中英双语 (feat/bilingual-versions)

> 审查时点: 开发三阶段完成后 / 测试修复阶段前。16/16 自检绿。
> 结论: 0 blocker / 4 major / 10 minor / 5 nit。合入前至少修 4 个 major + 补导出隔离与 deleteVersion 断言。

## Major (合入前必修)

1. **版本管理无 UI 入口** — createVersion/renameVersion/deleteVersion/duplicateVersion 无调用点, 切换器永远只有一个版本 → 版本栏加管理 UI (⚙/＋) 或编辑器设置区加版本管理块
2. **en 槽「只读派生物」契约未执行** — en 视图下编辑器照常写 en 槽, 但翻译 finish() 用 buildEnData 全量物化, 手改 en 下次翻译静默清空 (真实数据丢失风险) → 短期: en 视图编辑/导入/恢复时明示 toast; 正解: overrides 编辑 UI 或 en 只读
3. **en 渲染四处漏接线** — pagination.js 页眉/「(续)」、markdown.js 导出标题与章节、config.js skills.mdPrefix 仍硬编码中文 (i18n 键成死键); 副作用: en md 不可回导 (parseMarkdown 只认中文章节标题)
4. **normalizeSavedData 仍回填默认中文 title** (data.js:145, 与设计 §4.2 相反) — en 导出 JSON/MD 里 title 仍是中文「工作经历」, 编辑器模块标题框 placeholder 失效 → 删回填 + 加载时 strip 等于默认值的 title (幂等)

## Minor (摘要)

5. 翻译中开术语表竞态丢数据 (llm.js:545/570 vs 591) → 翻译中禁用术语表按钮或落盘前重读合并
6. confirmLlmPrivacy styleModal 点击监听累加泄漏 (llm.js:360) → settle 里 removeEventListener
7. ensureEnVariant 索引写库在 quota 保护外 (data.js:291) → 挪进 try, catch 清半成品键
8. 取消链路有基础设施无出口 (AbortController 不透传, 无取消按钮) → 进度 toast 加取消
9. 设计 §6 三件未实现: 测试连接/清除 Key/密码可见性 → 补或更新设计文档
10. consent 存独立键 cv_llm_consent 与设计写的 cv_prefs.llmConsent 不符 → 回改设计文档
11. maybeOfferEnProfileTrim 在 confirm 前落标记, 点取消永不再提示 (renderer.js:246)
12. data.js/app.js 新 UI 文案 (备份列表/版本操作) 仍硬编码中文 → 新代码文案入 i18n 包
13. 老用户无名头像槽 __cv_avatar_default 不迁移
14. 迁移态 (a) 孤儿老键 (索引在但 zh 槽缺失且 cv_data 在) 不处理

## Nit (摘要)

15. tIn 插值未防 $ 替换模式 (i18n.js:565) → 改函数式 replace
16. prefs.js:21 注释错位
17. editor.js:96 / index.html:85 「下一阶段接线」ponytail 已过期
18. versions-store.mjs:124 断言 &&/|| 优先级错误
19. contentLang/getActive 每次 JSON.parse, 渲染期可缓存

## 测试缺口 (优先级排序)

- 导出隔离 (exportJson 不含偏好/en_meta/其他版本) — 设计自称防回归但无测试
- createVersion quota 回滚 / deleteVersion 连带清理 — 无断言
- 翻译主流程 llmRunTranslation (批落盘/auth中止/孤儿GC/自动切en) — 只测了纯函数
- _fetchWithRetry 退避/超时/取消 — 基本无覆盖
- 界面 i18n 交叉回归: collapse 签名在 en 下的稳定性、buildEditorForm en 冒烟
- major#3 修后 buildMarkdown en 输出需新断言守

## 总体评价

存储层与 LLM 管线实现扎实、测试到位、XSS 面干净、BYOK 隔离正确、文档纪律好。四个 major 中 #2 是唯一真实数据丢失风险, #1 导致核心功能不可达, 必修。
