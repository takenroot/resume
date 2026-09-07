# i18n 全面盘点与语言包设计

> 范围: site/index.html, site/js/{config,utils,app,editor,renderer,markdown,data,prefs,pagination}.js
> 目标: ① 界面双语 (cv_prefs.uiLang) ② 英文版简历按内容语言渲染 (默认标题/枚举/日期)
> 约束: ES5 function 声明, 零依赖, 测试可 new Function 加载, 偏好不进导出

## 0. 统计

| 分类 | 文案实例数 |
|---|---|
| A. 界面 chrome (index.html 静态) | 35 |
| B. 编辑器表单 label / 控件 (editor.js + PROFILE_FIELDS + SECTION fields) | 116 |
| C. 模块默认标题 (SECTION_CONFIG.label) | 10 |
| D. 枚举 / 下拉选项 (CODE_LABELS + 语种/熟练度 + 主题字号字体名) | 30 |
| E. 日期格式相关 (至今/岁) | 2 |
| F. toast / confirm / 校验错误 | 41 |
| G. 渲染硬编码内容文案 (renderer/config/pagination) | 22 |
| H. Markdown 导出头部 (内容语言) | 9 |
| **合计** | **265** |

去重后（同名共享 key, 如「保存」「关闭」「期望职位」「工作业绩」）约 **250 个 i18n key**。

---

## 1. 中文文案清单

### A. 界面 chrome — site/index.html (静态, 35 条)

| 行 | 文案 | 建议 key |
|---|---|---|
| 6 | 简历 (title 占位, 渲染覆盖) | chrome.docTitle |
| 13 | 您的浏览器未启用 JavaScript，简历内容仍可正常阅读，但缩放和编辑功能不可用。 | chrome.noscript |
| 16 | 打开编辑菜单 (aria-label+title) | chrome.openMenu |
| 25, 38 | 关闭 (aria-label ×2) | chrome.close |
| 37 | 调整头像 | chrome.cropTitle |
| 43 | 形状 | chrome.cropShape |
| 44 | 圆角 | chrome.shapeRounded |
| 45 | 圆形 | chrome.shapeCircle |
| 46 | 直角 | chrome.shapeSquare |
| 49 | 缩放 | chrome.cropZoom |
| 51 | 选框高 | chrome.cropFrameH |
| 52 | 证件照 5:7 | chrome.cropRatio57 |
| 53 | 方形 1:1 | chrome.cropRatio11 |
| 57 | 清除裁剪 | chrome.cropReset |
| 58 | 保存 | chrome.save (与 L122 共享) |
| 69 | 姓名 (h1 占位, 渲染覆盖) | chrome.namePh |
| 84 | 简历缩放工具 (aria-label) | chrome.zoomToolbar |
| 85 | 放大简历 | chrome.zoomIn |
| 86 | 缩小简历 | chrome.zoomOut |
| 87 | 重置简历缩放 | chrome.zoomReset |
| 94 | 编辑简历 | chrome.editorTitle |
| 95 | 关闭编辑 | chrome.closeEditor |
| 101 | 导入 | chrome.import |
| 104 | 导入 JSON | chrome.importJson |
| 105 | 导入 Markdown | chrome.importMd |
| 110 | 导出 | chrome.export |
| 113 | 导出 JSON（数据） | chrome.exportJson |
| 114 | 导出 Markdown（数据） | chrome.exportMd |
| 115 | 导出 PNG（图片，文字不可搜索） | chrome.exportPng |
| 116 | 导出 PDF（浏览器打印，文字可搜索） | chrome.exportPdf |
| 119 | 恢复备份 | chrome.restoreBackup |
| 120 | 复制错误 | chrome.copyErrors |
| 121 | 重置默认 | chrome.resetData |
| 122 | 保存 | chrome.save (共享) |

### B. 编辑器表单 label / 控件 (116 条)

**editor.js 控件文案 (61)**:

| 行 | 文案 | key |
|---|---|---|
| 6, 360 | 个人信息 (h3; L360 是 scrollPreview 匹配字面量, 须改走 key) | editor.profile |
| 6, 44 | 样式配置 (title/aria) | editor.styleConfig |
| 8 | + 添加模块 | editor.addSection |
| 45, 86 | 拖拽排序 | editor.dragSort |
| 46, 87 | 折叠/展开 | editor.collapse |
| 47, 88 | 上移 | editor.moveUp |
| 48, 89 | 下移 | editor.moveDown |
| 49 | 删除模块 | editor.removeSection |
| 52 | 模块标题 | editor.sectionTitle |
| 54 | + 添加条目 | editor.addItem |
| 67 | 是 / 否 (select 显示; 存储值不变) | enum.yes / enum.no |
| 69, 255 | — (空占位 option, 符号不翻) | (共享符号, 不进包) |
| 90 | 复制 (⧉ title) | editor.copyItem |
| 91 | 移除 | editor.removeItem |
| 102 | 页面设置 | editor.pagePrefs |
| 102 | 主题配色 / 字号 / 字体 | editor.theme / editor.fontSize / editor.fontFamily |
| 102 | 打印页边距请在浏览器打印对话框里设置（…） | editor.printHint |
| 178 | 字段显示 | editor.eduVisTitle |
| 179 | 学制 (全日制等) | editor.eduVisDegree |
| 180 | 统招 | editor.eduVisUnified |
| 181 | 只控制预览显示, 数据与导出照常; 全日制 + 统招时合并显示为 (全日制统招) | editor.eduVisHint |
| 184 | 期望职位/薪资/城市 (HEADER_TOGGLES 复合项) | editor.tglExpectJobs |
| 184 | 岗位/工作经验/电话/邮箱/籍贯/求职状态/期望行业 (与 PROFILE_FIELDS 共享 key) | field.title 等 (见下) |
| 184 | 微信 (与 field.wechat「微信号」不同文案, 独立 key) | editor.tglWechat |
| 184 | GitHub | (不翻, 共享) |
| 189 | 分层胶囊 | editor.presetModern |
| 190 | 纯文本居中 | editor.presetPlain |
| 200 | 版式预设 | editor.presetTitle |
| 205 | 预设只是初始值, 下面的细节开关都可再调 | editor.presetHint |
| 206 | 头部显示 | editor.headerVis |
| 208 | 头像 (toggle) | editor.tglAvatar |
| 209 | 只控制预览显示, 不影响数据与导出; 空字段本来就不显示 | editor.headerVisHint |
| 210 | 细节样式 | editor.detailStyle |
| 211 | 必备行布局 | editor.essentialLayout |
| 212 | 自动换行 | editor.layoutFlow |
| 213 | 表格对齐 | editor.layoutGrid |
| 215 | 姓名对齐 / 左对齐 / 居中 | editor.nameAlign / editor.alignLeft / editor.alignCenter |
| 216 | 胶囊密度 / 紧凑 / 宽松 | editor.pillDensity / editor.densityCompact / editor.densityLoose |
| 217 | 其它 | editor.misc |
| 218 | 纯文本 (\| 分隔) | editor.plainText |
| 219 | 必备行图标 | editor.essentialIcons |
| 220 | 头部分隔线 | editor.headerRule |
| 232 | 头像 (label) | field.avatar |
| 232 | 点击调整裁剪 (title) | editor.avatarCropTip |
| 232 | 清除头像 | editor.clearAvatar |
| 232 | 留空则使用浏览器本地头像 (placeholder) | editor.avatarUrlPh |
| 232 | 选择图片后自动转为 base64 存入浏览器本地，导出 JSON/Markdown 时不含头像；点击左侧图片可拖拽调整裁剪 | editor.avatarHint |
| 238 | 期望职位 | editor.expectTitle |
| 239 | 职位名 (placeholder) | editor.expectTitlePh |
| 240 | 全职 / 兼职 / 实习 / 工作性质 | enum.fulltime / enum.parttime / enum.intern / editor.jobTypePh |
| 241 | 薪资下限 K | editor.salaryLowPh |
| 243 | 上限 K | editor.salaryHighPh |
| 245 | 期望城市 (每行一条) | editor.expectCities |
| 457 | 教育背景样式 / 个人信息样式 | editor.eduStyleTitle / editor.profileStyleTitle |

**PROFILE_FIELDS label (config.js L78-83, 12 翻译 + GitHub 不翻)**:

| 文案 | key |
|---|---|
| 姓名 / 岗位 / 工作经验 / 首次参加工作时间 / 求职状态 / 籍贯 / 性别 / 出生日期 / 电话 / 邮箱 / 微信号 / 期望行业 | field.name / field.title / field.workYears / field.firstWorkDate / field.jobStatus / field.nativePlace / field.gender / field.birthDate / field.phone / field.email / field.wechat / field.expectIndustry |

**SECTION_CONFIG fields label (43)**:

| 模块 | 文案 → key |
|---|---|
| experience (_EXP_SHARED L29-38) | 公司 field.company · 职位 field.position · 所属行业 field.industry · 部门 field.department · 开始时间 field.startDate · 结束时间 field.endDate (placeholder 留空=至今 → field.endDatePh) · 工作描述 field.summary · 工作业绩 (每行一条) field.highlights · 技能标签 (逗号分隔) field.tags · 是否实习 field.isIntern |
| education (L96) | 学校 field.school · 专业 field.major · 学历 field.degree · 学制 field.degreeType · 是否统招 field.isUnified · 海外留学经历 field.overseasEdu · 主修课程 (每行一条) field.courses · 校园经历 (每行一条) field.campus · 荣誉奖项 (每行一条) field.eduHighlights · 毕设/论文 field.thesis |
| projects (L123) | 项目名 field.projName · 担任角色 field.role · 项目链接 field.link · 技术栈 (逗号分隔) field.techStack · 项目描述 field.projSummary · 项目业绩 (每行一条) field.projHighlights |
| skills (L134) | 技能名 field.skillName · 详情 field.detail |
| language (L140) | 语种 field.langName · 熟练程度 field.proficiency · 等级 (如 CET-6) field.langLevel · 读写 (智联拆分) field.readingWriting |
| summary editorContent (L162) | 评价内容 (每行一条) field.summaryContent |
| timeline (L165) | 标题 field.heading · 标签 (工作/教育/军旅等) field.tag · 描述 field.desc · 亮点 (每行一条) field.tlHighlights |
| text editorContent (L174) | 内容 field.content |
| certificate (L177) | 证书名称 field.certName · 颁发机构 field.issuer · 获得时间 field.certDate · 证书编号 field.serial · 验证链接 field.certUrl |

### C. 模块默认标题 (SECTION_CONFIG.label, 10 条) — 内容语言

工作经历 module.experience · 其它经历 module.experience_other · 教育背景 module.education · 项目经验 module.projects · 专业技能 module.skills · 语言能力 module.language · 自我评价 module.summary · 时间轴 module.timeline · 自由文本 module.text · 证书 module.certificate

### D. 枚举 / 下拉选项 (30 条)

| 组 | 码 → 中文 | key 前缀 |
|---|---|---|
| degreeType (config.js L69) | fulltime 全日制 · parttime 非全日制 · selftaught 自考 | enum.degreeType.* |
| jobStatus (L70) | available 随时到岗 · open 在职-看机会 · passive 在职-暂不考虑 · unavailable 暂不找工作 | enum.jobStatus.* |
| 语种 options (L140) | 英语/汉语/日语/法语/德语/俄语/韩语/西班牙语/其他 | enum.lang.* (9) |
| 熟练程度/读写 options (L140) | 一般/良好/熟练/精通 | enum.prof.* (4) |
| THEMES (prefs.js L4) | 学术/现代/简约 | enum.theme.* |
| FONT_SIZES | 小/中/大 | enum.fontSize.* |
| FONT_FAMILIES | 默认/微软雅黑/衬线体 | enum.fontFamily.* |

> ponytail 决策建议: 语种/熟练度选项是「数据值本身」(存中文进数据), 英文简历里它们是内容 — 显示走内容语言 ct(), 值不变.

### E. 日期格式 (2 key + 格式规则)

- utils.js L22 至今 → date.present
- utils.js L50 岁 (computeAge 后缀) → date.ageSuffix (en 为空串)
- 规则: zh「2022.01 - 至今」/ en「Jan 2022 – Present」 (详见 §5)

### F. toast / confirm / 校验错误 (41 条)

| 文件:行 | 文案 | key |
|---|---|---|
| app.js L9 | 已复制 | toast.copied |
| app.js L24 | 截图库未加载，无法导出 | toast.pngNoLib |
| app.js L26 | 未检测到分页内容 | toast.pngNoPages |
| app.js L27 | 正在生成 PNG（{n} 页）… | toast.pngBusy (插值) |
| app.js L38 | PNG 导出成功（{n} 张） | toast.pngOk |
| app.js L39 | PNG 导出失败：{msg} | toast.pngFail |
| app.js L55 | (无记录) | toast.errEmpty |
| app.js L56 | 错误详情已复制 / 复制失败 | toast.errCopied / toast.copyFail |
| data.js L120 | 数据缺少 schemaVersion (当前 {v})… | toast.warnNoSchema |
| data.js L126 | {path}「{v}」建议用 YYYY-MM 格式 | toast.warnDate |
| data.js L132, L223 | （共 {n} 处） | toast.totalSuffix |
| data.js L153 | 头像保存失败，可能超出浏览器存储上限 | toast.avatarSaveFail |
| data.js L169 | 没有可用备份 | toast.noBackup |
| data.js L172 | 备份数据损坏：{msg} | toast.backupBad |
| data.js L173 | 恢复到 {ts} 的备份（{reason}）？当前数据会先备份。 | confirm.restoreBackup |
| data.js L176 | 已恢复备份 | toast.restored |
| data.js L181 | Markdown 已导出 | toast.mdExported |
| data.js L223 | 导入失败：{errs} | toast.importFail |
| data.js L224 | 导入将覆盖当前简历（当前数据会自动备份，可在编辑器底部「恢复备份」找回）。继续？ | confirm.importOverwrite |
| data.js L230 | 导入成功 | toast.importOk |
| data.js L233 | 导入失败：{msg} (异常分支) | toast.importErr |
| data.js L81-109 (validateSchema ×11) | 数据不是对象 / 缺少 profile 对象 / 应为数组 / 值 "{v}" 不在选项里 / 应为对象 / 缺少 sections 数组 / 不是对象 / 未知 type: {t} / 应为字符串 / 应为数组或字符串 / 应为标量 | err.notObject / err.noProfile / err.expectArray / err.badOption / err.expectObject / err.noSections / err.notObjItem / err.unknownType / err.expectString / err.expectArrOrStr / err.expectScalar |
| editor.js L155 | 头像图片加载失败，无法调整 | toast.avatarLoadFail |
| editor.js L158 | 头像图片尺寸异常，无法调整 | toast.avatarSizeBad |
| editor.js L368 | 确定要删除此模块吗？ | confirm.removeSection |
| editor.js L370 | 确定要移除该项吗？ | confirm.removeItem |
| editor.js L450 | 重置将清空当前简历并恢复初始数据（当前数据会自动备份）。继续？ | confirm.resetData |
| editor.js L462 | 先上传头像 | toast.noAvatar |
| renderer.js L47, L135 | 复制{v} (aria-label) | aria.copyValue |
| markdown.js L18 | 未命名 (导入兜底 profile.name, 数据层可保留中文或走内容语言) | content.unnamed |

### G. 渲染硬编码内容文案 (22 条) — 内容语言

| 文件:行 | 文案 | key |
|---|---|---|
| config.js L18, L21, L113 | 统招 | render.unified |
| config.js L21, L114 | 海外留学 | render.overseas |
| config.js L43, L55 | （实习） | render.internSuffix |
| config.js L49, L60 | 工作业绩 | render.achievements (与 field.highlights 可共享词根, 建议独立 key 保语义) |
| config.js L50, L61 | 技能标签 | render.skillTags |
| config.js L101, L115 | 主修课程 | render.courses |
| config.js L102, L116 | 校园经历 | render.campus |
| config.js L103, L117 | 荣誉奖项 | render.honors |
| config.js L104, L118 | 毕设/论文 | render.thesis |
| config.js L130, L131 | 项目业绩 | render.projAchievements |
| config.js L136 (mdPrefix) | 类别 / 详情 | render.mdCategory / render.mdDetail |
| config.js L143, L153-154 | 听/说: / 读/写: (渲染+md 两处格式略异, 统一为 render.listenSpeak / render.readWrite) | render.listenSpeak / render.readWrite |
| config.js L180, L185 | 编号： | render.certSerial |
| config.js L181 | 验证链接 ↗ | render.certVerify |
| renderer.js L128 | 籍贯 / 求职状态 / 微信 / 邮箱 (pill label, 与 field.* 共享 key) | field.nativePlace 等 |
| renderer.js L146 | 期望职位 | render.expectTitle |
| renderer.js L147 | 期望薪资 | render.expectSalary |
| renderer.js L149 | 期望行业 | field.expectIndustry (共享) |
| pagination.js L11 | 第 {x} 页 / 共 {y} 页 | render.pageBanner |
| pagination.js L44 | （续） | render.continued |

### H. Markdown 导出头部 (markdown.js buildMarkdown L25, 9 条) — 内容语言

个人信息 md.profile · 姓名 md.name · 岗位 md.title · 工作经验 md.workYears · 籍贯 md.nativePlace · 求职状态 md.jobStatus · 基本信息 md.basicInfo · 电话 md.phone · 邮箱 md.email (GitHub 不翻)

> markdown.js FIELD_ALIAS / 章节表是**导入侧**别名表: 中文别名为历史路径维持不变; 英文别名 round1 已从 I18N.en 落地 (mdSectionMap/mdFieldAlias, en md 导出可回导).

---

## 2. site/js/i18n.js 语言包结构设计

### 2.1 结构

\`\`\`js
// ES5, 零依赖, 加载顺序: config.js → i18n.js → utils.js → … (插在 utils 前, fmtDateRange 要用 ct)
const I18N = {
  zh: { chrome: {...}, editor: {...}, field: {...}, module: {...},
        enum: {...}, date: {...}, toast: {...}, confirm: {...},
        err: {...}, render: {...}, md: {...}, aria: {...} },
  en: { /* 同构, 键全集一致 */ }
};
\`\`\`

- **点路径扁平存储**: \`I18N[lang]['chrome.save']\` 一层平铺 (不嵌套), 键名自带命名空间前缀. 平铺理由: 查找 O(1)、漏键 diff 一行 grep、与测试 new Function 加载模式兼容.
- **zh 是全量基准**, en 缺键回落 zh 再回落 key 本身 (开发期肉眼可见).

### 2.2 三个函数

\`\`\`js
function tIn(lang, key, vars) {       // 底层: 查表 + 回落 + {name} 插值
  let s = (I18N[lang] && I18N[lang][key]) || I18N.zh[key] || key;
  if (vars) Object.keys(vars).forEach(function (k) {
    s = s.replace(new RegExp('\\\\{' + k + '\\\\}', 'g'), vars[k]); });
  return s;
}
function uiLang() { return (cvPrefs && cvPrefs.uiLang) || 'zh'; }
function t(key, vars)  { return tIn(uiLang(), key, vars); }       // 界面语言: chrome/editor/toast
function contentLang() { /* ponytail: 多版本落地前恒 'zh'; 落地后读 cv_active 版本语言 */ return 'zh'; }
function ct(key, vars) { return tIn(contentLang(), key, vars); }  // 内容语言: module/render/enum/日期
\`\`\`

- **t() vs ct() 双入口是核心设计**: 界面 (chrome/editor/toast/confirm) 走 uiLang, 简历内容渲染 (module/render/enum/日期/md) 走 contentLang. 同一 key 集, 两个语言槽.
- codeLabel(field, code) 改为 \`ct('enum.' + field + '.' + code)\`, 数据存码不动.
- fmtDate/fmtDateRange/fmtAge 内部走 contentLang() (见 §5).

### 2.3 静态文案: data-i18n 属性 (推荐), 不 JS 注入

\`\`\`html
<button data-i18n="chrome.import">导入</button>
<button data-i18n-attr="aria-label:chrome.close" data-modal-close>×</button>
\`\`\`

\`\`\`js
function applyUiI18n() {  // 启动 + uiLang 切换时跑一遍
  document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-attr]').forEach(function (el) {
    el.dataset.i18nAttr.split(';').forEach(function (p) {
      const kv = p.split(':'); el.setAttribute(kv[0], t(kv[1])); }); });
  document.documentElement.lang = uiLang() === 'en' ? 'en' : 'zh-CN';
}
\`\`\`

**理由** (ponytail 决策): index.html 35 条静态文案若走 JS 注入, HTML 里只剩空壳, 静态可读性/无 JS 兜底 (noscript 场景) 全丢; data-i18n 保持 HTML 单一来源、中文原文即默认渲染 (JS 挂掉页面仍可读), 且属性声明即文档. **动态构建的部分** (editor.js innerHTML 模板/toast/renderer) 一律直接调 t()/ct(), 不走属性.

### 2.4 测试兼容

测试加载模式 \`new Function(src + ';return {...}')()\`: i18n.js 只声明 \`const I18N\` + function, 无 DOM 访问 (applyUiI18n 只在浏览器调用). utils.js 测试需拼 \`i18n.js + utils.js\` 两文件源 (contentLang 兜底 'zh' 保证无 cvPrefs 也过). 新增自检建议: \`test/i18n-keys.mjs\` — 断言 I18N.en 键集 === I18N.zh 键集.

---

## 3. 界面语言配置项

- 存 **cv_prefs.uiLang**, 默认 \`'zh'\` (loadPrefs 归一: 非 'zh'/'en' 回落 'zh'). 纯视图偏好, 永不进 cvData/导出 — 与既有偏好纪律一致.
- 切换入口: 编辑器「页面设置」区 (buildEditorPrefs, editor.js L102) 加第四个 select \`#prefUiLang\` (界面语言: 中文 / English), 与主题/字号/字体同行. **首页工具栏不出现** (与 BYOK 配置同纪律).
- 切换动作: \`savePrefs(); applyUiI18n(); buildEditorForm();\` — chrome 走 applyUiI18n 重扫, 编辑器动态内容必须重建表单才换 label. renderCv **不需要**重跑 (内容语言没变).
- LLM/多版本配置将来也进这个设置区, 「页面设置」可改名「设置」(editor.pagePrefs → editor.settings).

---

## 4. 简历内容语言 vs 界面语言

| 维度 | 界面语言 (uiLang) | 内容语言 (contentLang) |
|---|---|---|
| 来源 | cv_prefs.uiLang (全局偏好) | cv_active 版本的语言槽 (cv_data_<id>_zh / _en) |
| 控制范围 | chrome / editor label / toast / confirm / 校验 err | 模块默认标题 / CODE_LABELS / 渲染硬编码 / 日期格式 / md 导出头部 |
| 函数 | t() | ct() |
| 切换时机 | 用户手切设置 | 用户切换版本/语言变体 |

**规则**:
1. **用户自定义 sec.title 永不翻** — title 是数据, 数据就是用户写的字. 只有 title 缺省时渲染回落 \`ct('module.' + type)\`.
2. 配套改造 (ponytail 决策): normalizeSavedData 现在把 \`s.title = cfg.label\` 回填默认中文 (data.js L138), 这会把「没自定义」固化成「自定义了中文标题」, 英文版无法换标题. 改为 **title 空即缺省, 不回填**; 迁移时若 \`s.title === SECTION_CONFIG[type].label\` (恰等于默认中文) 则删 title 视为缺省 (用户手打同名的边缘情况接受误判, 效果等价).
3. 编辑器里 moduleLabel / sectionTitle placeholder 同步走 ct() (用户编辑英文版时看到的默认提示是英文).
4. 数据值本身是中文词汇表的 (语种选项、姓名、公司名、自由文本) 不翻 — 那是 BYOK 翻译的活, 不是 i18n 的活. i18n 只管**框架文案**, BYOK 管**数据内容**.
5. 英文版导出 (JSON/Markdown/PNG/PDF) 时渲染管线全程 ct(), 无需任何模式开关 — contentLang 由当前激活语言槽决定.

---

## 5. fmtDateRange 英文格式实现

\`\`\`js
// utils.js
const MONTHS_EN = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function fmtDate(d, lang) {
  lang = lang || contentLang();
  if (typeof d !== 'string' || !DATE_ISO_RE.test(d)) return d || '';  // ponytail: 非 ISO 原文透出不变
  if (lang === 'en') { const p = d.split('-'); return MONTHS_EN[+p[1] - 1] + ' ' + p[0]; }
  return d.replace('-', '.');
}
function fmtDateRange(start, end, lang) {
  lang = lang || contentLang();
  if (!start && !end) return '';
  const sep = lang === 'en' ? ' \\u2013 ' : ' - ';                    // en 用 en dash
  return fmtDate(start, lang) + sep + (end ? fmtDate(end, lang) : ct('date.present'));
}
// date.present: zh 至今 / en Present
// computeAge: zh '28岁' / en '28' (date.ageSuffix en = '')
\`\`\`

- **签名加可选 lang 第三参, 默认 contentLang()** — 现有 20+ 调用点零改动; 测试可显式传 'en' 断言.
- ponytail 落地状态 (round1 major#3 修复): en md 导出已全程 ct(), parseDateRange/parseDateSingle 已加英文月格式容错 (`Jan 2022 – Jun 2024` / `Present` / `May 2023`, utils.js DATERANGE_EN_RE), parseMarkdown 章节表/字段别名双语化 (markdown.js mdSectionMap/mdFieldAlias 从 I18N.en 现取) — en md 可回导, 回归守 test/markdown-en.mjs.
- 既有测试 (validate-schema / markdown-profile 等) 断言的是 zh 输出, contentLang 兜底 'zh' 保证全绿.

---

## 6. 英文翻译对照表 (完整)

### 6.1 CODE_LABELS (内容语言)

| 组 | 码 | zh | en |
|---|---|---|---|
| degreeType | fulltime | 全日制 | Full-time |
| degreeType | parttime | 非全日制 | Part-time |
| degreeType | selftaught | 自考 | Self-taught |
| jobStatus | available | 随时到岗 | Available immediately |
| jobStatus | open | 在职-看机会 | Employed, open to opportunities |
| jobStatus | passive | 在职-暂不考虑 | Employed, not actively looking |
| jobStatus | unavailable | 暂不找工作 | Not looking |

### 6.2 模块默认标题 (SECTION_CONFIG.label → module.*)

| type | zh | en |
|---|---|---|
| experience | 工作经历 | Work Experience |
| experience_other | 其它经历 | Other Experience |
| education | 教育背景 | Education |
| projects | 项目经验 | Projects |
| skills | 专业技能 | Skills |
| language | 语言能力 | Languages |
| summary | 自我评价 | Professional Summary |
| timeline | 时间轴 | Timeline |
| text | 自由文本 | Additional Information |
| certificate | 证书 | Certifications |

### 6.3 渲染硬编码 (render.*, 内容语言)

| key | zh | en |
|---|---|---|
| unified | 统招 | Unified National Admission |
| overseas | 海外留学 | Overseas Study |
| internSuffix | （实习） | (Intern) |
| achievements | 工作业绩 | Key Achievements |
| skillTags | 技能标签 | Skill Tags |
| courses | 主修课程 | Coursework |
| campus | 校园经历 | Campus Activities |
| honors | 荣誉奖项 | Honors & Awards |
| thesis | 毕设/论文 | Thesis |
| projAchievements | 项目业绩 | Key Achievements |
| mdCategory / mdDetail | 类别 / 详情 | Category / Details |
| listenSpeak | 听/说: | Listening/Speaking: |
| readWrite | 读/写: | Reading/Writing: |
| certSerial | 编号： | No. |
| certVerify | 验证链接 ↗ | Verify ↗ |
| expectTitle | 期望职位 | Target Role |
| expectSalary | 期望薪资 | Expected Salary |
| pageBanner | 第 {x} 页 / 共 {y} 页 | Page {x} of {y} |
| continued | （续） | (cont.) |
| date.present | 至今 | Present |

### 6.4 编辑器字段 label (field.*, 界面语言)

| key | zh | en |
|---|---|---|
| name | 姓名 | Name |
| title | 岗位 | Job Title |
| workYears | 工作经验 | Experience |
| firstWorkDate | 首次参加工作时间 | First Work Date |
| jobStatus | 求职状态 | Job Status |
| nativePlace | 籍贯 | Native Place |
| gender | 性别 | Gender |
| birthDate | 出生日期 | Date of Birth |
| phone | 电话 | Phone |
| email | 邮箱 | Email |
| wechat | 微信号 | WeChat |
| expectIndustry | 期望行业 | Target Industry |
| avatar | 头像 | Avatar |
| company | 公司 | Company |
| position | 职位 | Position |
| industry | 所属行业 | Industry |
| department | 部门 | Department |
| startDate | 开始时间 | Start |
| endDate | 结束时间 | End |
| endDatePh | 留空=至今 | Blank = Present |
| summary | 工作描述 | Description |
| highlights | 工作业绩 (每行一条) | Achievements (one per line) |
| tags | 技能标签 (逗号分隔) | Skill tags (comma separated) |
| isIntern | 是否实习 | Internship |
| school | 学校 | School |
| major | 专业 | Major |
| degree | 学历 | Degree |
| degreeType | 学制 | Enrollment Type |
| isUnified | 是否统招 | Unified Admission |
| overseasEdu | 海外留学经历 | Overseas Study |
| courses | 主修课程 (每行一条) | Coursework (one per line) |
| campus | 校园经历 (每行一条) | Campus activities (one per line) |
| eduHighlights | 荣誉奖项 (每行一条) | Honors & awards (one per line) |
| thesis | 毕设/论文 | Thesis |
| projName | 项目名 | Project |
| role | 担任角色 | Role |
| link | 项目链接 | Link |
| techStack | 技术栈 (逗号分隔) | Tech stack (comma separated) |
| projSummary | 项目描述 | Description |
| projHighlights | 项目业绩 (每行一条) | Achievements (one per line) |
| skillName | 技能名 | Skill |
| detail | 详情 | Details |
| langName | 语种 | Language |
| proficiency | 熟练程度 | Proficiency |
| langLevel | 等级 (如 CET-6) | Level (e.g. IELTS 7.0) |
| readingWriting | 读写 (智联拆分) | Reading/Writing |
| summaryContent | 评价内容 (每行一条) | Summary (one per line) |
| heading | 标题 | Heading |
| tag | 标签 (工作/教育/军旅等) | Tag |
| desc | 描述 | Description |
| tlHighlights | 亮点 (每行一条) | Highlights (one per line) |
| content | 内容 | Content |
| certName | 证书名称 | Certificate |
| issuer | 颁发机构 | Issuer |
| certDate | 获得时间 | Date |
| serial | 证书编号 | Serial No. |
| certUrl | 验证链接 | Verification URL |

### 6.5 枚举/选项 (enum.*, 语种/熟练度按内容语言 ct(), 其余界面语言)

| key | zh | en |
|---|---|---|
| yes / no | 是 / 否 | Yes / No |
| degreeType.* / jobStatus.* | 见 §6.1 | 见 §6.1 |
| lang.英语… | 英语/汉语/日语/法语/德语/俄语/韩语/西班牙语/其他 | English/Mandarin/Japanese/French/German/Russian/Korean/Spanish/Other |
| prof.一般… | 一般/良好/熟练/精通 | Fair/Good/Proficient/Fluent |
| fulltime / parttime / intern (jobType) | 全职/兼职/实习 | Full-time/Part-time/Internship |
| theme.academic / modern / simple | 学术/现代/简约 | Academic/Modern/Minimal |
| fontSize.small / medium / large | 小/中/大 | Small/Medium/Large |
| fontFamily.default / yahei / serif | 默认/微软雅黑/衬线体 | Default/YaHei/Serif |

### 6.6 Markdown 导出头部 (md.*, 内容语言)

| key | zh | en |
|---|---|---|
| profile | 个人信息 | Profile |
| name | 姓名 | Name |
| title | 岗位 | Title |
| workYears | 工作经验 | Experience |
| nativePlace | 籍贯 | Native Place |
| jobStatus | 求职状态 | Job Status |
| basicInfo | 基本信息 | Basic Info |
| phone | 电话 | Phone |
| email | 邮箱 | Email |

> md.* 与 field.* 部分同词不同 key — 导出是内容语言, 编辑器是界面语言, 两个语言槽可能不同 (中文界面编辑英文简历), 不共享.

---

## 7. 实施注意事项

1. **script 加载顺序**: i18n.js 插在 config.js 后、utils.js 前 (index.html L127-128 之间).
2. **editor.js L360** '个人信息' 字面量用于 scrollPreview 匹配 — 改走 \`t('editor.profile')\` 比较, 否则英文界面下失效.
3. **normalizeSavedData 回填 title** (data.js L138) 必须随本期改掉 (见 §4.2), 否则英文版默认标题出不来.
4. **moduleLabel / getDefaultSection / placeholder** 三处 SECTION_CONFIG.label 消费点全改 ct().
5. **新增自检** test/i18n-keys.mjs: zh/en 键集相等 + t/ct 回落行为 + fmtDateRange en 断言. 既有 11 套件在 contentLang 兜底 'zh' 下应全绿.
6. **BYOK 隐私明示**文案将来进 toast/confirm 命名空间, 本期预留.
7. fields.json / docs/resume-data.json 不碰; i18n 纯视图层, data.json seed 不动.
