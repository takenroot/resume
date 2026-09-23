# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- 折叠「个人信息」后模块无法展开: 根因是 buildProfileFields 的 editor-field-avatar 长期漏关 div (平衡靠外层拼接收尾碰巧吸收), 固定块折叠化后模块被吞进 profile 区块 — descendant 选择器与 visibility 继承殃及全部模块; 已补上关闭标签并清理 DOM 嵌套

### Added

- 编辑器固定块 (页面设置 / AI 翻译 / 个人信息) 支持折叠: 与模块同款的平滑收放动画 + 折叠记忆 (cv_prefs.collapsed.fixed), 长表单不再一屏装不下

### Changed

- **重排不再整面板重建**: 模块/条目移动 (↑↓按钮或拖拽) 从 buildEditorForm 全量 innerHTML 重建改为「物理挪节点 + 区间局部重渲染 + FLIP 位移动画」— 区间外 DOM 原样保留 (不闪不丢焦点), 受影响模块带 200ms 滑动手感 (DOM 瞬移 + transform 补偿, 与 Vue TransitionGroup/dnd-kit 同原理); 折叠态按签名回放且抑制补播动画
- 模块类型标签去按钮化: 无边框纯文本标识 (边框让不可点击元素形似按钮, 拖动时一排假按钮抢戏)


### Added

- **en 槽手改不再被翻译冲掉**: en 视图保存时自动 diff 出「用户改过的字段」存为 hash 级覆盖 (overrides, 与 translations 内容寻址同语义), 下次翻译覆盖优先; 术语表面板新增「已覆盖字段」只读列表可逐条移除; 编辑器常驻提示条文案同步更新
- AI 翻译 API Key 行: 👁 密码可见性切换 + 「清除」按钮
- 备份列表/恢复确认: 模块·条目规模摘要对比 (「当前: X 模块 Y 条目 → 备份: N 模块 M 条目」)
- Markdown 快捷插入工具条 (B 加粗 / • 列表 / 🔗 链接), 所有长文本 textarea 光标处插入, 复用 liveSync 链路
- 头像裁剪比例超限被丢弃时 toast 明示 (此前静默清零), 即落盘防重复提示

### Fixed

- review#14: 迁移半成品态 (索引在 zh 槽缺且老 cv_data 在) 自动补灌进槽位并删老键, 失败 logError 留痕
- nit#19: contentLang 渲染期每次 JSON.parse → 模块级缓存 + cv_active 全部写点失效钩子


### Fixed

- 拖拽排序指示线误导: 源卡自身与「原位落点」(拖回当前位置) 不再亮线也不允许 drop — 此前原位亮线但不生效, 感知像坏了; dragover/drop 落点换算收敛到单一函数 dndResolveTarget 防规则漂移; 原位 drop 短路不重建表单.
- 拖拽/↑↓ 移动后预览不实时刷新: 三处重排 (onDrop/moveSection/moveItem) 补 renderCv+syncResumeLayout (此前只存数据, 要等下一次输入事件才渲染).
- 编辑器表单重建丢滚动位置: buildEditorForm 重建前记 scrollTop 重建后恢复 (拖拽/移动/增删不再跳回顶部).

### Changed

- **外壳 UI 精化 (Notion/Linear 风, 只动编辑器/工具栏/弹窗不动纸面)**: 新增外壳设计令牌 (hairline 边框/中性灰阶/阴影三级/统一 160ms ease-out/焦点环); 页面设置蓝块→中性灰块, 模块蓝条→hairline, 模块标签/条目头→中性灰; 按钮三态 (hover/active/focus-visible 键盘可达); primary hover 改 color-mix 调暗当前主题 accent (原硬编码 #1d4ed8 只适配蓝主题); toast 收敛为深灰底+3px 语义色条; 弹窗加 fade+scale 开合动画, 下拉菜单加滑入动画.
- **折叠动画**: 模块/条目折叠从 display:none 硬切改 grid-template-rows 平滑收放 (inner 包裹层), visibility 延迟切换防动画中可聚焦; 折叠记忆/回放逻辑不变.
- **动效护栏**: prefers-reduced-motion 全部动画归零; @media print 禁动画 (防动画中截帧撕裂分页).


### Added

- **多版本管理**: 按岗位各出一份简历, 版本间数据隔离; 版本栏切换器 (版本 select × 中/EN toggle) + ⚙ 管理面板 (新建/重命名/复制/删除); 老 cv_data 单槽首启无感迁移为「默认简历」(幂等三态+失败回退).
- **中英双语 (BYOK LLM 翻译)**: 版本级英文派生版 — OpenAI 兼容/Claude 双 adapter 浏览器直连 (key 只存本机, 配置在编辑器「页面设置 → AI 翻译」); 分块翻译 (2500字/20条双上限) + 术语表 (改动自动失效相关译文) + 源 hash 增量重译 + 隐私确认 + 断点续传 + 取消按钮 + 成本估算 + 测试连接; 英文版渲染自动适配 (Jan 2022 – Present 日期/枚举英译/模块默认英文标题, 自定义标题不翻); 首次切英文推荐一键隐藏照片/籍贯/出生日期.
- **界面双语**: 编辑器界面中/英切换 (默认中文), 语言包 307 键 zh/en 对称 (i18n.js, t=界面/ct=内容 双通道).
- 备份单槽→滚动 5 份 (恢复列表可选); SCHEMA_VERSION 启动时与 fields.json 自动对齐 (不一致响亮 toast); Markdown 模糊日期容错 (仅年份/中文年月/present 等) + 导入 warning 聚合; THEMES 默认键显式化 DEFAULT_THEME.
- 自检新增 7 套件: versions-store (68 断言) / backup-rolling / date-fuzzy / i18n-render / llm-chunk / llm-flow / markdown-en (en 导出+回导 round-trip), 总 18 套件.

### Fixed

- 审查 round1 (docs/review-bilingual-round1.md) 修复: 版本管理补 UI 入口; en 槽只读派生物契约 (常驻提示条+导入/恢复风险明示); 分页页眉/「(续)」/Markdown 导出英文漏接线 (en md 可回导); 删默认中文 title 回填 (幂等 strip); 术语表竞态/隐私弹窗监听器泄漏/ensureEnVariant quota 半状态/翻译取消链路/enTrim 标记时机/__cv_avatar_default 老槽迁移.
- 冒烟修复: styles.css 版本栏样式块级联顺序 (打印/移动端藏不住); 打印隐藏组补弹窗 (.style-modal/#avatarCropModal); 分页 banner aria-label 本地化.
- Playwright 冒烟 7 场景 59 断言全过 (迁移/版本管理/界面 i18n/mock 翻译全链路/拖拽折叠回归/打印 CSS).


### Added

- **拖拽排序**: 模块/条目头部加 ⠿ 拖拽手柄 (HTML5 DnD, 零依赖), 拖动时落点指示线 (上/下沿 accent 色), drop 走 `reorderArray` 移动语义 (`dndInsertIndex` 换算指示线位置→目标下标); 条目限同模块内拖; ↑↓ 按钮保留作触屏/键盘兜底; 事件 document 级委托, innerHTML 重建不掉绑定.
- **折叠状态记忆**: 编辑器模块/条目折叠状态以内容签名键 (`sec:type:title` / `it:模块签名:首字段值:同名序号`, utils.js `sectionSig`/`itemSigs`/`toggleSig`) 存 `cv_prefs.collapsed`, 表单重建/排序/刷新后 `restoreCollapseState` 回放; 改名/改首字段后签名失效自然展开, 不误折叠; 视图层偏好不进数据/导出.
- 自检新增 `test/reorder-array.mjs` (重排+落点边界) 与 `test/collapse-persist.mjs` (签名生成/消歧/开关往返).

### Changed

- **Schema v2** (契约 [docs/SCHEMA_V2.md](docs/SCHEMA_V2.md), schemaVersion `2026-08-19`): 简历数据结构全量重构 — `period` 文本拆 `startDate`/`endDate` (YYYY-MM 月精度, endDate 省略=至今; certificate 用单点 `date`); `achievements`/`honors`→`highlights`, `skillTags`→`tags`; `profile.experience`→`workYears` (消除与 section type 撞名), `profile.location`→`nativePlace` (名实合一, 标签本是籍贯); `degreeType`/`jobStatus` 存码 (fulltime/parttime/selftaught, available/open/passive/unavailable), 中文展示走单一映射表 `CODE_LABELS`; `expectJobs` 去掉 v1 的单元素数组包装 (wrap1) 变单对象; `courses` 字符串改数组; 删 `profile.timeline` 僵尸字段; **空值省略** — `""`/`[]` 一律不落数据 (渲染层本来就是真值判断). 词汇向 JSON Resume 对齐 (startDate/endDate/highlights/tags), 顶层保持 `profile + sections`.
- 老数据自动迁移: `migrateV1toV2` 在 load/import/恢复备份时内存升级 (下次保存落盘), period 解析失败 startDate 保原文 + toast warning, 不丢数据; `cv_prefs.profileHidden` 旧键 (experience/location) 同步改名.
- 数组字段拆法分家: 散文列表 (highlights/campus) 走 `arr()` 只按行拆; token 列表 (tags/courses/期望城市, 字段声明 `tok: true`) 走 `arrTok()` 逗号/顿号/换行通吃 — Markdown 导出的「、」join 往返可拆回.
- 自检更新: 8 套件全量过 v2 断言; 新增 `test/migrate-v2.mjs` (21 assertions, 迁移+空值省略+幂等).

### Fixed

- 修主题切换残留: `applyPrefs` 只设当前主题的变量从不清旧的, 学术设过的 `--paper-bg` 切回现代后残留在 `:root` 内联样式上 (纸一直黄) — 切主题前按钥匙串清掉所有主题管过的变量.
- 修业绩被顿号切碎: v2 初版 `arr()` 把顿号/逗号当分隔符套在所有数组字段上, 编辑器任何保存 (含移动条目/模块) 都把 highlights 散文按「、」拆成碎片 — 拆法按字段分家 (见上), 回归测试锁死.
- 修字符串空格污染: 收集/加载/导入收尾统一 trim, 纯空格串当空删 (防误触), false/0 仍保留.
- 修 select 未设置即污染: 是/否与枚举 select 在值缺失时浏览器默认显示第一项, 一次保存就把「是」/fulltime 写进数据 — 值未设置时补空占位 option (`—`), 未触碰不落数据 (空值省略的对称面).

### Added

- 个人信息 ⚙ 样式弹窗 (`openStyleModal` 通用弹窗, 各模块可复用): 头部字段显隐开关迁入弹窗 + 5 个样式开关 (姓名对齐 / 头像形状圆角-圆形-直角 / 胶囊密度 / 头部分隔线 / 必备行图标显隐) + 必备行布局开关, 全走 CSS 变量不重渲染, 状态存 `cv_prefs` (localStorage) 不进数据/导出.
- 头部版式预设: 分层胶囊 / 纯文本居中 (无头像, 字段 "|" 分隔, 期望类单独一行). 预设 = 开关组合一键套餐, 派生不存储 — 细节开关改任何一项即脱离预设 (自定义), 零状态同步.
- 胶囊层装箱排版 (`packPillRows` 纯函数 + `reflowPillRows` 两遍布局): ≥80% 必备行内容宽的长胶囊独占行, 其余长短双指针搭配凑行, 行按填充宽降序 (第一行铺满); W 测必备行内容宽 (maxRight−minLeft, 兼容居中), 缩放下 rect 坐标归一; 桌面端在分页克隆上重测 (source display:none 量不到), 幂等可重复装箱.
- 自检 `test/header-visibility.mjs` (33 assertions): 必备行/胶囊层渲染 + 显隐开关 + 装箱算法 + 纯文本模式.

### Changed

- 头部改为两层结构: 必备行 (icon+值, 职位/电话/意向城市/经验) + 胶囊层 (籍贯/求职状态/GitHub/微信/邮箱 + 期望职位/薪资/行业标签). 邮箱从必备行挪到胶囊层 (长值不再挤 icon 行), 意向城市从 expectJobs[0].cities 派生. `所在地` 更名 `籍贯`.
- 头像改一寸照比例 5:7 (25×35mm).
- 胶囊层内聚外松: 与必备行拉开 14px, 行距独立 `--pill-rgap` (紧凑 4px / 宽松 8px, 列距 `--pill-gap` 供装箱算法读取).

### Fixed

- 修复制委托断链: `.identity-action[data-copy]` 选择器在头部重构后从未匹配, 电话/邮箱复制点击无反应 — 复制节点补 `identity-action` 钩子类, 邮箱值包 `<span>` 供 `flashCopiedState` 闪现「已复制」.
- 修圆形头像变椭圆: 5:7 盒子上 `border-radius:50%` 是椭圆, 圆形时高度压成宽度 (`--avatar-height = --avatar-width`).
- 修样式弹窗布局: `.editor-field` 表单规则 (label block / input 100%) 权重压过 `.vis-toggle`, radio 被压成独占行、文字挤到下方 — 开关规则提权重 + 弹窗内容分三组 (版式预设/头部显示/细节样式).
- 修胶囊装箱两处: 桌面端装箱从没跑过 (renderIdentityLine 在 display:none source 上量不到宽, 挪到 paginateResume 末尾对可见克隆重测); 行序按填充宽降序 (塞不进搭档的长胶囊不抢第一行).
- 修装箱 W 居中虚宽: 原算法 = 最右 child.right − 容器左缘, nameAlign=center 时把左侧空白算进宽度 — 改测 maxRight − minLeft.
- 修续页测量容量虚大 ~18px: 续页 banner 文本由 `updatePageBanners` 在分页结束后才填, 测量期空 span 不产生行盒 → 分页按 1008px 容量排版, 文本填入后内容区缩到 990px, 内容溢出页脚 — `.resume-page-banner span:empty::before` 占位 nbsp, 空/填文本同高 (存量 bug, 条目级分页时代被条目粒度掩盖).
- 修经历条目标题裸「·」: 公司为空时 (其它经历常见) 仍拼 ` · ` 分隔 — 公司/职位改 filter 非空再 join, mdItem 同步 (不再出 `|  |` 空段).
- 修编辑器吸顶缝隙: 吸顶元素停在「编辑简历」标题栏下 24px (= `.editor-content` 上 padding, sticky top 参照内容盒), 缝隙透出滚动内容 — 滚动容器上 padding 改内容的 margin, 吸顶即贴面板头; 顺带「页面设置」区块不再吸顶.
- 修 1:1 形状下裁剪纵向偏移算错: 盒子被压方后 Y% 仍按裁剪框高换算 — `avatarCropVars(crop, squareBox)` 按方盒高重算, 弹窗内切形状不再跑位.
- 修 Esc 关裁剪弹窗连带收编辑器面板: 编辑器 Esc 监听先查弹窗开着则跳过 (两个 document 级 keydown 对同一次 Esc 都响应).
- 修打印头像顶部被裁一层: `--avatar-offset-top: -4px` 屏幕视觉对齐探出浏览器可打印区顶边 (default/最小边距档), 白底头像看不出来彩色明显 — print 归零 (同移动端处理).
- 修编辑器头像预览与简历不一致: 固定 80×112+6px 圆角, 不吃裁剪比例/形状 — 新增 `--avatar-ratio` 单源变量 (`--avatar-height` 引用它), 预览同步比例+圆角+阴影.
- 修裁剪弹窗静默失败: 头像图加载失败 (404/跨域) 或无固有尺寸的 SVG 时点预览无反应 — `probe.onerror` + `nat` NaN 守卫, toast 提示.
- 修默认裁剪「打开就保存会变脸」: 旧默认垂直居中替代了 cover center top — 默认 oy=0 顶对齐, 未动直接保存 = no-op.
- 头像裁剪比例上限 2:1: 更高比例移动端绝对定位头像溢出头部压正文; 输入 clamp + 旧脏数据 loadPrefs 直接丢弃.

### Added

- 编辑器条目级折叠: 条目卡片 header 加 ▸ 按钮 (抄模块折叠同模式, class toggle + CSS), header 常驻显示 `#N + 首字段值` (公司/项目名/学校), 折叠后认得出是哪条.
- 编辑器模块标题吸顶: 模块 header + 区块 h3 `position: sticky`, 滚动时当前模块名常驻面板顶部, 折叠/排序按钮随手可用.
- 头像裁剪弹窗: 编辑器点头像预览打开, 拖拽调位置 + 滑块缩放 + 选框高输入 (宽固定 260 — 渲染只吃比例, 宽是假自由度; 证件照 5:7 / 方形 1:1 快捷比例) — 状态存 `prefs.avatarCrop`, applyPrefs 换算成 `--avatar-pos/size` + `--avatar-ratio` 变量, 不进数据/导出; 换图 (上传/清除头像/手改 URL/改名换本地槽位/导入) 五路自动清裁剪 (`resetAvatarCrop` 单入口).
- 头像形状开关挪进裁剪弹窗 (圆角/圆形/直角), 切形状实时联动裁剪框 (1:1 形状锁方框 + 禁框高/比例按钮); ⚙ 样式弹窗不再管形状. 「正方形」不单列 — 等价于 直角+1:1 比例, 旧 `squareBox` prefs 值兼容 (`avatarShapeIsSquare`).
- 头像按形状分档阴影 (`--avatar-shadow`): 圆形软大 / 圆角居中 / 直角锐利; 打印与移动端关闭 (纸面发灰, 小图糊边).
- 教育模块 ⚙ 样式弹窗 (模块级头一个): 「学制 / 统招」字段显隐开关, 存 `prefs.eduHidden` (视图层), 数据与导出照常 — 「学信网可查但不想展示」场景的正式出口.
- M3 bullet 级分页: 条目塞不进当前页时在业绩列表 (`ul.item-section-list`) 边界剖开 — 条目头 + 放不下的前缀留本页, 剩余 bullet 带「(续)」标记续到下页 (标题/时间保留, 简介/标签云/链接剥掉不重复); 防孤行 (头 + 至少 1 条放不下则整件搬走), 单条超页硬放不死循环; 顺序语义不变, 大空白从页中消失集中到末页. 自检 `test/paginate-split.mjs` (6 场景, 分页首个测试).
- `start.sh` 静态响应带 `Cache-Control: no-store` (UI 迭代禁浏览器缓存, 全局规则 5 落地).

### Changed

- 「实习」标志从 item-meta 标签行挪到职位后: `公司 · 职位（实习）`, mdItem 同步拼在职位字段后 (不再 `| 实习`).
- 项目经验标题改 `项目名 · 担任角色` (跟工作经历的 `公司 · 职位` 一致), 角色不再套 item-meta-tag 胶囊.
- 工作描述/项目描述等 `.summary` 段落首行缩进 2em, 跟上方标题行拉出层次.
- 技能标签/技术栈编辑改单行逗号分隔 (原 textarea 换行是技术惯性, label 写「逗号分隔」实现却按换行 join — 不一致缺陷): `skillTags` / `projects.tags` 去掉 `t:'textarea'`, 存储格式 `string[]` 不变, `arr()` 逗号/换行通吃无迁移.
- 教育背景「全日制 + 统招」合并显示为 `本科 (全日制统招)`, 不再出独立「统招」标签; 非全日制/自考不合并 (必须显眼); 数据与 mdItem 导出不变.

### Added

- `experience[].isIntern` 字段: 是否实习 (select 是/否, 存 boolean), 渲染与 mdItem 见上方 Changed「实习标志」条目.
- `education[].overseasEdu` 新字段: select 是/否 (存 boolean), 渲染「海外留学」tag, mdItem 加 marker.
- `profile.firstWorkDate` 新字段: 编辑器 date input (首次参加工作时间, 招聘平台字段), 预览不渲染.
- `profile.expectJobs` 单条目新 schema: `[{title, jobType, salary:{low,high}, cities[]}]`, 编辑器拍平成一行复合表单 (职位名/工作性质/薪资下限-上限) + 城市 textarea, collectFormData 独立收集重组 (全空 delete).
- 数据 schema 运行时校验: 新增 `validateSchema(d)` 走 `SECTION_CONFIG` 反查字段类型 (未知 type / items 非数组 / `a:true` 字段类型错 / select 非法选项), 导入前拦截, 错误 toast 列出前 3 条. 自检脚本 `test/validate-schema.mjs` (13 assertions, node 直接跑).
- period 时间格式 warning 级校验: `collectWarnings()` 查 `period` 不符合 `YYYY.MM - YYYY.MM / 至今` 约定 (README 格式, 招聘平台智能解析依赖), 不拦截导入, 加载/导入后 toast 提示最多 3 条.
- 导入覆盖确认 + 自动备份: `importData` 导入前弹 confirm, 当前数据备份到 localStorage `cv_backup` 槽位 (`{ts, reason, data}`).
- 每 5 分钟自动快照到 `cv_backup` (数据没变跳过), 编辑器底部加「恢复备份」按钮 (恢复前当前数据会先备份为 `pre-restore`).
- 本地错误队列 (telemetry): `window.onerror` / `unhandledrejection` / 导入异常写 localStorage `cv_errors` (留最近 20 条, 不外发), 编辑器底部加「复制错误」按钮一键拷走 UA + URL + 错误栈.
- 「重置默认」按钮接上 handler (原来是死按钮, 无 JS 绑定): 点击 confirm 后备份当前数据再 `resetCvData()`.
- `docs/cv-schema.json`: cv-autofill `schema/cv-superset.schema.json` 的副本, README 所称 "CV 为 canonical 源" 现在有仓库内凭证.
- `template/` 简历版式研究: 5 种版式 (单栏/双栏侧栏/上下分栏/网格卡片/时间轴) + 4 种头部变体, 每份含结构图/字段容量/平台解析兼容性/代表模板/CV 适配要点, 选型表见 `template/README.md` (结论: 求稳走单栏+H2 无头像三层收束).
- 字段治理 (CROSS_REPO_PLAN 四步全落地): vendor `site/fields.json` (cv-autofill 生成的字段全集只读副本, 只能整体替换升级); 对账测试 `test/fields-sync.mjs` (config key ⊆ fields.json + `CV_OWN` 显式白名单 + camelCase 命名机检, 信息性输出上游有而 config 未用的字段清单); 仲裁规则写进 SCHEMA_NAMING/README (字段存不存在与英文 key → fields.json; 中文 label 与渲染 → CV 自己定); 数据版本戳 `schemaVersion` (saveCvData 落盘盖章, 导出/备份自带, 缺失时 warning 提示不拦截).

### Fixed

- 修 Markdown 个人信息导入不渲染: `FIELD_ALIAS` 定义了但 `parseMarkdown` 从没用过 (死代码), 中文 label (`姓名`/`所在地` 等) 直接存成 profile key → 渲染层按英文 key 读全 miss. parse 现在过 alias 映射. 回归自检 `test/markdown-profile.mjs` (5 assertions).
- 修 data.json 种子数据残留已删字段: experience item 还写着 `highlights` (schema 早已改名 `achievements`).
- 修 avatar 选同一文件不触发 change: 头像 input 选完即清 `value`, 换头像不用再切别的文件.
- 修 B 阶段 boolean 化引入的两处失配: `buildEduHead` / education `mdItem` 判 `isUnified === '是'` 但存储已是 boolean → 「统招」tag 永不渲染; 编辑器是/否 select 跟 boolean 值比较永不命中 → 「否」条目重建表单后视觉回退显示「是」. 新增 `isYes()` helper 统一渲染层判断, `renderItemFieldInput` select 比较前把 boolean 映射回 '是'/'否'. 回归自检 `test/render-tags.mjs` (6 assertions).

### Removed

- 删 `docs/CROSS_REPO_PLAN.md`: 四步全部落地, 内容已蒸馏进上方「字段治理」条目, 按"需求文档做完即删"规则移除.
- 删 `docs/cv-schema.json` (cv-autofill 超集 schema 副本): 被 `site/fields.json` 取代 (生成物, 带 version 戳, 有对账测试守着), schema 副本无测试无更新机制, 纯噪音源.
- 删 `docs/CV_SCHEMA_FEEDBACK.md` (cv-autofill 需求文档): 全部 P0/P1/P2 建议已落地 (achievements/isIntern/industry/department/skillTags/degreeType/isUnified/overseasEdu/thesis/role/link/expectJobs/firstWorkDate/wechat/expectIndustry + validateSchema 构建时校验), 需求状态由本文件记录, 原文档删除减少噪音源. 平台字段映射的活文档 = `docs/SCHEMA_NAMING.md` (已全表刷新).
- 删 `profile.expectSalary` / `profile.expectCities` 独立字段 (跟 `expectJobs[0].salary/cities` 重复, 编辑器要填两遍): 编辑器输入块删除, 头部标签行改从 `expectJobs[0]` 派生. cv-autofill superset schema 同步标 `x-status: merged`.
- 删顶部时间轴整条链 (`autoTimeline` / `extractStartDate` / `getTimelineLabel` / `timeline-strip` / `.tl-*` CSS / 3 个 timeline pref (`timelineEnabled` / `timelineEduField` / `timelineExpField`) / 编辑器预览块 / HTML `<div class="timeline-strip">` 节点). README 时间轴说明同步移除.
- 删 `DEFAULT_DATA` 兜底 (data.json 单源); fetch + normalize 失败时回落到空 schema `{ profile: {}, sections: [] }`.
- 删 `migrateToSections` 老 schema 迁移 (5 天前重构留下的 transform).
- 删 `normalizeSavedData` 里一次性 rename (`challenges` 字段 / `education.experience→honors` 改名) — 不再保留老数据兼容路径, 老字段直接 delete.
- 删 `language.listeningSpeaking` 字段 (schema 声明但 renderItem/mdItem 全不读).
- 删 `THEMES.default` 空 vars 死分支; 启动 fallback 到首个主题.
- 删 `MOBILE_BREAKPOINT` / `TABLET_BREAKPOINT` JS 常量 (双源); `getLayoutMode` 改用 `window.matchMedia` 复用 CSS 媒体查询.
- 删 `copyText` 的 `document.execCommand('copy')` textarea fallback (现代浏览器全支持 `navigator.clipboard.writeText`).
- 删 `docs/个人简历袁文娇(1).doc` + `docs/resume-data*.json` 个人数据文件挪出仓库.
- 删 `SECTION_TYPES` 死常量 + `prefs.js` 顶层 static-bind (DOM 未就绪就挂监听, 全 miss).
- 删 `.pdf-exporting` body class 切换 (CSS 里无定义, 纯死代码) 随截图 PDF 一起清掉.

### Changed

- **profile 中文字段全量英文化** (跟 cv-autofill 定规则: schema key 只用英文 camelCase, 中文留给 UI label): `所在地`→`location`, `求职状态`→`jobStatus`. README / SCHEMA_NAMING.md 对照表同步.
- **全面停止老数据迁移** (项目开发期无正式版本, 老 localStorage 一律「重置默认」重填): 删 所在地/求职状态 rename 块、expectSalary/expectCities→expectJobs 迁移、`delete challenges` 两处、education.experience→honors rename、expectJobs.cities string 拆行; `isYes()` 去掉 `'是'` 字符串分支只认 boolean; `yesNoToBool` 去掉 yes/true/no/false 英文分支 (保留 '是'/'否' — 那是表单 select 的当前提交格式, 不是兼容). cv-autofill adapter 双读逻辑也失去存在意义.
- **collectFormData 声明式白名单重构**: 新增 `PROFILE_FIELDS` / `PROFILE_COMPOSITES` 声明表 (config.js), profile 渲染 (`buildProfileFields`) / 收集 (`collectFormData`) / 校验 (`validateSchema`) 三处共用同一份声明 — 未声明的 `profile.*` input 物理上进不了数据; 复合字段 input 命名去掉 `profile.` 前缀 (`expectSalary.low` 等), 通用循环不再碰, 新增 `collectComposite()` 通用收集器 (空叶子跳过, 全空返回 undefined 删 key). 删老的路径游走 / expectCities 专查 / expectSalary delete / expectJobs 特判四段特设代码. 自检 `test/collect-form.mjs` (8 scenarios).
- 导出菜单重设计 (图片就是图片, PDF 就是 PDF): 砍「截图嵌 PDF」(`exportPdfImage` + `captureSequential` + jsPDF CDN, -1 依赖), 截图导出改 `exportPng()` 每页一张 PNG (多页 `_p1`/`_p2` 后缀, 不拼长图); PDF 只走浏览器打印. 导出 dropdown 收编全部 4 项 (JSON / Markdown / PNG / PDF 打印), 编辑器底部独立「导出 PDF」按钮撤掉.
- `education.isUnified` 默认从 `'否'` 改为 `'是'` (主流本科生是统招, 每次添加都改的体验问题).
- select 是/否字段统一在代码里存 boolean: 老 boolean→string `'是'/'否'` 反向成 string→boolean (`yesNoToBool`). `collectFormData` 末尾调 `normalizeYesNoFields(cvData)` 跟 `loadCvData` 走同一份归一化逻辑.
- `education.campus` / `education.honors` "每行一条"渲染/导出统一走 `lis()` / `mli()` helper (前者原 inline `.map('<li>')`, 后者 `mli(...)`).
- editor.js click handler 合并: `import-json` / `import-md` 重复分支合一 (`importData` 按文件扩展名分支解析); 重复 `closest('[data-action]')` 合并成单次 query.
- `importData` 末尾加 `window.scrollTo(0, 0)` (导入后滚动到顶, 之前停在原滚动位置看不到新内容). 导入/恢复共用 `applyImportedData()` 应用路径 (归一 → 清 DOM → 存 → 渲染 → 滚顶 → 重建编辑器).

## [1.2.0] - 2026-08-14

> 11 个 commit 自 1.1.0 累积。**核心**: 全字段 schema 升级 (P0/P1/P2 招聘平台字段) + 编辑器 bug 修复 + 文档化 + 时间轴默认关闭。

### Added

#### 编辑器增强

- 编辑器实时联动: 任意表单项改动触发 `input` 事件 → debounce 50ms → `collectFormData({ skipSave: true })` (内存更新, **不写 localStorage**) + `renderCv()` + `syncResumeLayout()`. 预览页跟随实时刷新, 不需要点保存.
- 编辑器聚焦联动定位 (按 item): 表单 input 获得焦点时, JS 找最近的 `.editor-section` 容器, 按 `input.name` 解析: `profile.*` → 跳 `.resume-header`; `sectionTitle.I` / `sectionSummary.I` / `sectionText.I` → 跳该 section 标题; **`item.S.I.F` → 跳到该 section 的第 I 个 item** (article/li/p, 通过 `querySelectorAll` 按 DOM 顺序取索引, 跨分页也成立). `scrollIntoView({ behavior: 'smooth', block: 'center' })` + 加 `.preview-highlight` 类触发 1.5s 蓝色淡出动画, 高亮落在具体 item 上. 实时同步重渲后重新定位并高亮当前聚焦字段所属 item.
- 编辑器模块加折叠按钮: 每个 section 头部多一个 ▾ 按钮 (在 ↑↓× 前面), 点击切换 `.is-collapsed` class. 折叠后 `.editor-module-body { display: none }`, 整个模块正文 (标题输入框 + 条目) 收起, 只剩模块名 + 折叠按钮 + 排序/删除按钮. chevron 旋转 -90° 视觉上从 ▾ 变 ▸. 不持久化.
- 编辑器新增 `select` / `checkbox` 字段类型支持: buildItemCard 原本只识别 textarea / 默认 input, 扩展后支持 `f.t === 'select'` (走 f.options) / `f.t === 'checkbox'` (走 el.checked 转 boolean). profile 级字段里 `求职状态` select 路径保留不动 (它已经走独立 buildProfileFields).
- Editor "个人信息" 模块: "年龄" 字段改用 "出生日期" (HTML5 原生日期选择器 `<input type="date">`, YYYY-MM-DD); 简历预览按今日日期自动算出年龄 ("X岁").
- normalizeSavedData 同步扩展: 老数据 string-shape achievements/skillTags/experience 字段加载时自动 arr() 拆, 老 expectCities string 同处理. 老数据 (achievements='业绩1\n业绩2') 渲染出 `<li>业绩1</li>` 通过.
- 修 XSS: `projects.link` 用 `new URL()` 验证协议是 http(s), 否则拒绝渲染 `<a>` 标签. 修前 `esc()` 不防 URL 协议层攻击, 用户输入 `javascript:alert(1)` / `data:text/html,...` 会被 click 触发.
- 修 type 契约: `profile.expectSalary.{low,high,months}` 从 string 改 number 存储 (符合文档定义 `{ low: 7, high: 10, months: 12 }`). collectFormData 给 number input 走 `Number()` 转换, 空字符串保留让 delete 逻辑判定.
- 修 number 0 误删: expectSalary 三个字段 delete 判断从 `!x` 改 `x === ''`, number 0 (合法薪资) 不会被误判空值删除.
- 抽 `renderItemFieldInput(f, v, name)` helper: buildItemCard 原本 4 个 if/else if 链 (select/checkbox/textarea/input) 抽到顶层, 加新类型只改一处. dispatch 风格而非 dispatcher map (YAGNI, 4 类型够直读).
- 抽 `arrFieldsOf(cfg)` helper: collectFormData 末尾的数组 normalize 列表和 normalizeSavedData 都从硬编码 `['highlights', 'achievements', 'tags', 'skillTags', 'experience']` 改成从 `cfg.fields.filter(f.a).map(f.n)` 动态读. 加新数组字段只需在 fields 加 `{ a: true }`, 不需要再维护两处 normalize 列表.
- 删 `projects.highlights` 字段: 用户确认跟项目业绩是同义重复, 编辑器不放, 渲染和 Markdown 导出也不生成对应 block. 老 data 没 highlights 直接跳过, 留 defaults 空数组兜底.
- 所有 checkbox 改 select 是/否: `education.isUnified` / `experience.isIntern` UI 布局在分屏编辑器里 checkbox 难看 (`.checkbox-label` 没生效, 复选框 + label 拼一起不规整). 改 `t: 'select', options: ['是', '否']`, defaultItem 是 `'否'`. 老数据 boolean (true/false) normalize 时自动转 '是'/'否'. collectFormData 移除 `isCheckbox ? !!el.checked : el.value` 分支, 统一走 `el.value` (select 值就是 string).
- 抽 `renderProfileFieldInput(f, profile)` helper: buildProfileFields 里 12 个 profile 字段的 input 拼接抽到顶层, 跟 renderItemFieldInput 对称. 支持 'select' / 'date' / 默认 text. 加新 profile 字段不需要再改 buildProfileFields 主体.
- expectSalary placeholder 提示单位: "下限 K" / "上限 K" / "月数" (单位 K/月在 label 里, placeholder 跟单位对齐).
- 抽 `buildEduHead(i)` helper: education item-head 原本 5 个 if 链展开 (school · major · degree · (degreeType) · 统招) 抽到顶层. isUnified 不再挤进 h3, 改走 .item-meta 旁挂 .item-meta-tag 视觉跟 experience.industry/department 对齐. mdItem 同步简化 (主字段走 `if (xxx) md += ' | xxx'`, 跟 if-chain 拆开).
- 抽 `clearImportDom()` helper: importData 里 15 行 DOM 清空逻辑抽到顶层, 跟 `importData` 主体分离, importData 缩到 24 行, 流水线感更强 (parse → validate → clear → save → render → rebuild).
- 重命名 `education.experience` (在校经历) → `education.honors` (荣誉奖项): 跟 superset 字段名对齐, 消除"工作经历 section type"和"教育 item 字段"都叫 experience 的歧义. normalizeSavedData + collectFormData 双重兜底 (rename + delete), 老数据下次打开编辑器就自动迁移. 渲染层 label 从 "在校经历" 改成 "荣誉奖项" (语义更准). 老字段 `campus` 保留不变 (校园经历含义已涵盖).
- 删 `experience.highlights` 字段: 跟 projects.highlights 一致处理 (commit 56be0c2). 用户明确"亮点改成工作业绩", 不留 `highlights` 字段兼容 (老数据由用户手动迁移到 achievements — 见 docs/resume-data.json 已合并 6 个 item, total 19 条 achievements). `_EXP_SHARED.fields / defaultItem / renderItem / mdItem` 全部移除 highlights 引用. normalizeSavedData / collectFormData 不再 rename 兜底 (避免技术债).
- 加 `language` section (语言能力): SECTION_CONFIG 新增完整实现 (fields + renderItem + mdItem + defaultItem). 5 字段: name (语种 select 9 选项) / proficiency (熟练程度) / level (等级如 CET-6) / listeningSpeaking (听说, 智联拆分) / readingWriting (读写, 智联拆分). 渲染时 level 跟 name 同行, proficiency/readingWriting 走 .item-meta-tag 旁挂. 命名分歧注释里说明 (猎聘=语言+熟练程度+等级, 智联=语种+听说+读写, 超集取并集). 跟 [cv-autofill schema](cv-autofill/schema/cv-superset.schema.json) languageItem 对齐.
- profile.currentSalary 加数据结构但隐藏字段: 用户要求存数据 (cv-autofill 引擎读得到) 但 UI 不显示 (薪资敏感). 实现: 不在 editor flds / renderer template / markdown 导出出现, 用户手写 JSON 才能填. 代码注释明确这是 "hidden field" 设计, 等需要时再加 input.
- 顶部时间轴默认关闭 + 配置开关: 当前市场不认可简历里带顶部时间轴 strip (这种设计在 LinkedIn / Boss 等平台上不常见). 默认 cvPrefs.timelineEnabled = false, 顶部时间轴 strip 自动隐藏. 编辑器 "顶部时间轴预览" 小窗同步受开关控制 (关掉时不显示). 用户主动勾选 "显示顶部时间轴" checkbox 还能开 — 计算逻辑 (autoTimeline / getTimelineLabel) 全部保留, pref 字段选择 (prefTlEdu / prefTlExp) 也保留. onPrefTimelineEnabled 在编辑器打开时同时调 buildEditorForm 让预览块立即出现/消失. 3 处一致 (renderer.js / editor.js / prefs.js).

#### 渲染层增强

- 项目经历渲染补上 period 显示: 之前 experience 和 education 都有 `<span class="item-time">` 显示日期, projects 漏了. 加 span 后项目日期也右对齐显示.
- `.item-time` 加 `white-space: nowrap` + `flex-shrink: 0`: 日期字符串 (含中文) 在窄容器里会从中间断开 (如 `2025年12月-2026年6\n月`), 因为没强制不换行. 加 nowrap 后日期完整在一行; flex-shrink:0 保证 flex 不压缩日期.
- 教育背景条目渲染重构: 主修课程 + 校园经历 都从 item-head 里移出, 各自一个 `.item-section` 容器, 上面有 `.item-section-label` 小标题 (`<h4>`, 灰小粗体), 校园经历按行 split 成 `<ul class="item-section-list">` (有项目符号, 与自我评价对齐), Markdown 导出用 `### 主修课程` / `### 校园经历` 三级标题 + `-` 列表项.
- 亮点 + 难点列表加 subheading: 跟教育背景的"主修课程/校园经历"对齐, 都用 `.item-section` 容器 + `<h4 class="item-section-label">` 小标题 (灰小粗体) + `<ul class="item-section-list">` 项目符号. Markdown 导出用 `### 亮点` / `### 难点` 三级标题.

#### 字段扩展 (招聘平台字段反馈 P0/P1/P2)

> 完整设计来自 [docs/CV_SCHEMA_FEEDBACK.md](docs/CV_SCHEMA_FEEDBACK.md) + [docs/SCHEMA_NAMING.md](docs/SCHEMA_NAMING.md). 跟 cv-autofill superset schema 对齐.

- **P0 experience.achievements** (string[]): 工作业绩独立于工作内容, 解决 Boss/猎聘双 textarea 硬结构.
- **P1 profile.expectSalary** ({low, high, months}): 三框联动数字输入 (K/月). number 类型存储.
- **P1 profile.expectCities** (string[]): 期望城市多选.
- **P1 profile.expectIndustry / wechat**: 期望行业 + 微信号.
- **P1 education.degreeType** (select 3 选项): 全日制 / 非全日制 / 自考. 渲染时跟 degree 拼成 `本科 (全日制)`.
- **P1 experience.isIntern** (select 是/否): 实习 checkbox UI 难看, 改 select options ['是','否'].
- **P2 education.experience** (string[]): 在校经历. **注意**: 同 session 后续 commit 重命名为 `honors` (语义更准, 消歧义).
- **P2 education.thesis** (textarea): 毕设/论文描述.
- **P2 education.campus** (textarea 多行): 校园经历 (职务/活动).
- **P2 experience.industry / department / skillTags** (string / string / string[]): 行业 / 部门 / 每段经历技能标签.
- **P2 projects.role / link / achievements**: 担任角色 (meta-tag badge) / 项目链接 (`.project-link` 区块带 target=_blank, 走 new URL() XSS 防护) / 项目业绩.

#### 新模块类型

- 新增模块类型 `其它经历` (SECTION_CONFIG.experience_other): 与 `工作经历` (experience) 共享同一份 fields / renderItem / mdItem / defaultItem, 只换 label. 把经验模块的共享配置抽到顶层 const `_EXP_SHARED`, 两个 SECTION_CONFIG 条目用 `..._EXP_SHARED` 展开, 单一数据源.
- 加 `language` section (语言能力): 5 字段 (name 语种 / proficiency 熟练程度 / level 等级 / listeningSpeaking 听说 / readingWriting 读写). 跟 cv-superset.languageItem 对齐.

#### 隐藏字段 (UI 不渲染, 数据存)

- `profile.expectSalary` / `expectCities` / `currentSalary` 加数据结构但默认隐藏 UI (薪资敏感). 用户主动在编辑器填或手写 JSON 才有. 代码注释明确这是 "hidden field" 设计.

#### 文档

- 复制 [cv-autofill/docs/CV_SCHEMA_FEEDBACK.md](docs/CV_SCHEMA_FEEDBACK.md) 到本项目 docs, 配套新增 [docs/SCHEMA_NAMING.md](docs/SCHEMA_NAMING.md) 字段命名对照表.
- README 大幅更新: 模块清单补到 11 个 / 字段详细说明 / 隐藏字段机制 / start.sh 端口探测说明.

### Changed

- 个人信息加 `求职状态` 字段 (select, 选项: 随时到岗 / 在职-看机会 / 在职-暂不考虑 / 暂不找工作): 编辑器字段加在 经验 和 所在地 之间.
- `求职状态` 重排到 identity-meta (替换原来的性别显示位): 用公文包 SVG icon + 纯文字, 无 badge 样式. 头部姓名下方一横条 title/experience/所在地 之间用 ` | ` 字面分隔. 删了 .profile-status / .profile-status:empty CSS 规则. 性别 (profile.gender) 不再渲染 (data 字段保留在 form, 不强制删).
- 头部姓名下方"如果不填就不显示 |" 的规则: renderer.js 里 `renderHeaderRow()` 动态构建这条横条: 遍历 `[title, experience, 所在地]` 三个字段, 过滤出非空项, 只在非空项之间插 " | " (最后一个非空项后面不插). 旧 CSS ::before + :has() 方案已撤掉, 逻辑收敛在一处更直观.
- 顶部时间轴显式开关: 编辑器"页面设置"区加 checkbox "显示顶部时间轴", 状态存到 `cvPrefs.timelineEnabled` (localStorage). 默认 false (市场不认可,主流招聘平台都没这设计). 计算逻辑 (autoTimeline / getTimelineLabel) 全部保留. 3 处一致 (renderer.js / editor.js / prefs.js).

### Deprecated

- `projects.highlights` 字段已删除,统一由 `achievements` 承担.
- `experience.highlights` 字段已删除,统一由 `achievements` 承担.
- `education.experience` 字段已重命名为 `education.honors`. 老数据下次打开编辑器自动迁移.

### Removed

- `projects.highlights` 字段: 用户确认跟项目业绩是同义重复.
- `experience.highlights` 字段: 同上.
- `profile.age` 字段: 被 `birthDate` 替代 (HTML5 原生日期选择器).
- `docs/spec-ocr-friendly-resume.md` 已完成, 全文删除. Spec 内 "实施历史与关键教训" 已通过 commit 历史 + CHANGELOG 体现.

### Fixed

- 修复导入 JSON 后姓名/个人信息不更新: renderCv 的 data-render 分支在 `v` 为空且元素已有 children 时只 add `is-empty` 类不清 textContent. 改为导入前显式清空所有 data-render 元素的 textContent + 整块 replaceChildren resumeSource + 清空 headerRow.
- 修复编辑器模块标签 (module-type-label) 跟用户改的标题 (sectionTitle 输入框) 视觉错位: buildEditorSectionForm 里 `module-type-label` 改用 `(sec.title || cfg.label)`. liveSyncPreview 跑 collectFormData 后再同步刷一遍 label 文字.
- 修复 editorPanel hidden 状态错位: index.html 初始 `hidden` 属性覆盖 CSS `display: flex`. 去掉初始 hidden, openEditor / closeEditor 显式设 `ep.hidden = false / true`.
- 修复 collectFormData 浅拷贝引发的跨模块越界: `cvData.sections.map(s => Object.assign({}, s))` 浅拷只复制外层, `s.items` 沿用同一引用. push 会越界. 改为对 `s.items` 显式 `slice()`.
- 修复 summary 模块占位项首次 collectFormData 后被清空: 默认占位 `[""]` 被 `filter(Boolean)` 变成 `[]`. 改为占位且未输入时保留 `[""]`.
- 修复图片 PDF 导出 (多页简历): 旧 `captureSequential` 递归每层重新声明 `pdf = null`, 多页简历直接报错 `addPage()` on null. 改为 async/await 顺序执行.
- 修复跨项目 JSON 导入崩溃: `normalizeSavedData` 只对 projects.tags 做数组化, 其他字段 (highlights / challenges) 字符串/object 传到 `lis()` 报 `map is not a function`. 改为统一走 `arr()` helper.
- 修复 live sync 后渲染崩溃 (同上根因): collectFormData 把表单 textarea 字符串值写回 cvData.items, 没 normalize challenges. 改为统一对三个数组字段走 `arr()` helper.
- 修 XSS: `projects.link` 用 `new URL()` 验证协议是 http(s), 否则拒绝渲染 `<a>`. 修前 `esc()` 不防 URL 协议层攻击 (用户输入 `javascript:alert(1)` / `data:text/html,...` 会被 click 触发).
- 修 type 契约: `profile.expectSalary.{low,high,months}` 从 string 改 number 存储. collectFormData 给 number input 走 `Number()` 转换.
- 修 number 0 误删: expectSalary delete 判断从 `!x` 改 `x === ''`, number 0 (合法薪资) 不会被误删.
- 所有 checkbox 改 select 是/否: `education.isUnified` / `experience.isIntern` UI 布局在分屏编辑器里 checkbox 难看. 老数据 boolean normalize 时自动转 '是'/'否'.
- 重命名 `education.experience` → `education.honors` (荣誉奖项): 跟 superset 字段名对齐, 消除跟"工作经历 section type"同名歧义.

### Refactored

- 抽 `moduleLabel(sec)` helper: buildEditorSectionForm 跟 liveSyncPreview 各写一遍 `sec.title || ...label...` 表达式, 抽到顶层单一函数.
- 抽 `renderItemFieldInput(f, v, name)` helper: buildItemCard 原本 4 个 if/else if 链 (select/checkbox/textarea/input) 抽到顶层, 加新类型只改一处.
- 抽 `renderProfileFieldInput(f, profile)` helper: buildProfileFields 里 12 个 profile 字段的 input 拼接抽到顶层, 跟 renderItemFieldInput 对称.
- 抽 `buildEduHead(i)` helper: education item-head 原本 5 个 if 链展开 (school · major · degree · (degreeType) · 统招) 抽到顶层. mdItem 同步简化.
- 抽 `clearImportDom()` helper: importData 里 15 行 DOM 清空逻辑抽到顶层, importData 缩到 24 行.
- 抽 `arrFieldsOf(cfg)` helper: collectFormData 末尾的数组 normalize 列表和 normalizeSavedData 都从硬编码改成从 `cfg.fields.filter(f.a)` 动态读.
- expectSalary placeholder 提示单位: "下限 K" / "上限 K" / "月数" (跟 label 里 "K/月" 单位对齐).
- 删 normalizeSavedData / collectFormData 里的 highlights rename 兜底 (用户明确"不留技术债"), 老数据由用户手动迁移.

### Verification

- Playwright 黑盒测试 30+ 场景全过: 导入 / 导出 / 编辑器 / 字段渲染 / 老数据兼容 / 排序 / 折叠 / 实时联动 / 字段显隐。

## [1.1.0] - 2026-07-05

### Added

- OCR-friendly resume PDF export: system fonts + print font-size lock, verified compatible with Boss 直聘 and 智联招聘 smart parsing.
- Editor support for reordering sections and items, copying items, and removing modules.
- New section types: timeline, certificate, and free text.

### Changed

- Skills layout changed from two-column grid to single column for better OCR/parser readability.
- Date format standardized to `YYYY.MM - YYYY.MM` or `YYYY.MM - 至今`.
- README updated to reflect current project structure, font policy, and editor capabilities.

### Removed

- Removed NotoSansSC `@font-face` custom fonts and `subset_font.py` script (Chrome printed them as paths, breaking PDF text layer).
- Removed unused `site/assets/icons/` dead code.
- Abandoned JS-controlled print margin dropdown (browser print dialog cannot be controlled programmatically).

### Fixed

- Print right-shift issue caused by responsive padding cascade.
- GitHub SVG `viewBox` mismatch (1024 → 24).
- Top timeline not refreshing after importing JSON.

### Technical Details

- Key insight: 智联招聘 requires the personal information in the PDF (name, phone, email) to match the real person before its smart parser will recognize the resume.

## [1.0.0] - 2026-06-30

### Added

- Initial release: static resume website with data-driven rendering, inline editor, JSON/Markdown import & export, auto pagination, and PDF export via `window.print()` and html2canvas + jsPDF.