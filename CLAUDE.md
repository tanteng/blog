# Claude Code 项目规范

## 项目概述

这是一个 Hugo 博客项目，使用 Hugo 静态站点生成器。

## 技术栈

- **框架**: Hugo 0.173.2（CI 与本机一致）
- **主题**: Ananke
- **部署**: GitHub Actions → 腾讯云 COS → 腾讯云 EdgeOne CDN
- **语言**: 中文为主
- **站内搜索**: Hugo 内置客户端搜索（v0.172.0 引入），索引与 JS 客户端都由 `hugo` 构建时生成到 `public/_search/`，无需 `npx pagefind` 后处理

## 站内搜索规范（内置客户端搜索）

配置在 `config.toml` 的 `[search]`：

```toml
[search]
  enable = true
  includes = [{ kind = 'page' }]      # 只索引普通页面
  excludes = [{ path = '/search' }]   # 搜索页自身不进索引
  fragments = true                    # 标题级结果，命中可跳到小节锚点
  facets = ['categories']             # 按分类筛选
```

**收录口径：`includes = [{ kind = 'page' }]` 已经排除了所有列表页**，不需要再手工排除什么。

| 页面 | 是否进索引 | 由什么控制 |
|------|-----------|-----------|
| 文章 `content/posts/*.md`、随笔 `content/notes/*.md` | ✅ | `kind = 'page'` |
| `/about/`、`/travel/` | ✅ | `kind = 'page'`（内容页，不是列表页） |
| 首页、`/posts/`、分页 `/page/N/` | ❌ | `kind` 不是 `page`，`includes` 直接过滤掉 |
| `/tags/*`、`/categories/*` | ❌ | 同上（`taxonomy` / `term`） |
| `/search/` | ❌ | `excludes` |
| `static/**`（`/profile.html`、`/interactive/*`） | ❌ | 静态文件不经过 Hugo 页面渲染，天然不进索引 |

> **不要再加 `data-pagefind-ignore`**：那是 Pagefind 的机制，本项目已移除。Pagefind 时代的手工排除清单已全部清掉（`layouts/baseof.html`、`layouts/_partials/related-posts.html`、`static/profile.html`、`static/interactive/*/index.html`）。

**搜索页实现：**

- 模板 `layouts/_default/search.html`：用 `site.SearchClient` 输出输入框（`data-search-client` 指向客户端模块地址，**懒加载**：用户输入时才 `import()`），用 `js.Build`（esbuild，esm 格式）打包 `assets/js/search.js`。
- 脚本 `assets/js/search.js`：`createSearch()` → `await client.init()` → `client.search(query, { limit, groupByPage: true, filters })`。
  - `groupByPage: true` **必须开**：不开的话同一篇文章的多个小节会平铺占满结果页（实测搜「快门」前 6 条全来自同一篇）。
  - 分类中文名由模板从 `site.Taxonomies.categories` 注入 `<script type="application/json" id="search-category-names">`，增删分类只改 `content/categories/<slug>/_index.md`，不用动 JS。**注意 `jsonify` 要配 `safeJS`**，否则 `--minify` 会把 JSON 里的引号转义成 `\"`，前端 `JSON.parse` 失败、分类退回显示 slug。
  - 结果里的 `hierarchy` 面包屑对所有文章都是「文章列表 › 标题」，无信息量，**改用 `facets.categories`**。
- 分类名是 frontmatter 的英文 slug，显示中文靠 `content/categories/<slug>/_index.md` 的 `title`；slug 缺 `_index.md` 时搜索页和分类页都会回落成 slug。

**缓存注意：** `public/_search/` 里 `c_*.json` / `r_*.json` / `client.min.<hash>.js` 都带内容哈希，只有 **`meta.json` 不带**——它记录当前所有 chunk 的文件名清单。所以 CI 的精准 purge 固定列表里必须带 `/_search/meta.json`，否则 COS `--delete` 删掉旧 chunk 后，CDN 仍发旧 `meta.json`，客户端请求已不存在的 chunk → 404 → 搜索整体失效。

## 工作流程

### 文件命名规范

1. **文件名不带日期**：文章文件名不包含日期，如 `ddd-layered-architecture-dependency.md`，而非 `2021-04-01-ddd-layered-architecture-dependency.md`
2. **front matter 的 `url` 字段**中包含日期路径，如 `url: /2021/04/ddd-layered-architecture-dependency/`

| 分类 slug | 说明 |
|------|------|
| `tech` | 技术文章（编程、架构等） |
| `reading-notes` | 读书笔记、心得感悟 |
| `ai` | AI/机器学习相关 |
| `life` | 生活随想 |
| `investment` | 投资理财 |
| `photo` | 摄影 |
| `science` | 科学 |
| `art` | 艺术 |
| `technews` | 科技新闻 |

**规范：**
1. **slug 尽量用已有英文 slug**，不要新建中文或自造英文
2. **分类目录**：`content/categories/<slug>/_index.md`，front matter 的 `title` 字段设中文展示名

### 文章标签规范

1. **tag 使用已有英文 slug**，不要新建中文或自造英文 slug（如腾讯云用 `tencent-cloud`，不是 `tengxunyun`）
2. **标签数量控制在 4-5 个**
3. **标签目录**：`content/tags/<slug>/_index.md`，front matter 的 `title` 字段设中文展示名
4. **常用标签参考**：`ai`, `rag`, `openviking`, `agent`, `tencent-cloud`, `openclaw`, `hugo`, `life`, `reading`, `photography`, `investment` 等

### Mermaid 图表

使用 ```mermaid ``` 代码块渲染图表（与现有文章一致，如 `vibe-coding-to-sdd.md`、`mcp-complete-guide.md`、`pulsar-vs-kafka-core-differences.md`）。mermaid JS 通过 `layouts/partials/head-additions.html` 全局加载，脚本会扫描页面所有 `.mermaid` div（包括 markdown 渲染后的代码块）并自动调用 `mermaid.render()` 输出 SVG。**不要使用** `{{< mermaid >}}...{{< /mermaid >}}` shortcode —— 项目未定义该 shortcode，Hugo 构建会报 `template for shortcode "mermaid" not found`。

### 交互网页（static/interactive）

独立演示页放 `static/interactive/`，不经过 Hugo 模板；线上路径是 `/interactive/<slug>/`。`static/` 有变动会触发 CI 的全站缓存清理（`purge_prefix`），无需额外配置。

**目录约定：**

```
static/interactive/
├── index.html            # 演示索引页
├── lib/                  # 共享基础，所有演示共用，不要复制到各演示目录
│   ├── three/            # vendor：three.module.min.js（r170）、OrbitControls.js、LICENSE
│   └── core/             # interactive.css（设计 token + 通用控件）、stage.js（WebGL 舞台封装）
└── <slug>/index.html     # 每个演示一个目录，自带 main.js / model.js 等
```

**硬性约定：**

1. **依赖走本地 vendor，不走 CDN**：页面用 importmap 把 `three` 指向 `../lib/three/three.module.min.js`、`three/addons/` 指向 `../lib/three/`。新增库放进 `lib/` 并保留 LICENSE（国内访问 CDN 不稳，且演示页要能离线自测）。
2. **ES module 必须走 http**：`file://` 打不开，本地预览用 `hugo server`，不要直接双击 HTML。
3. **演示页天然不进搜索索引**：`static/` 下的文件不经过 Hugo 页面渲染，内置搜索只索引 `kind = 'page'` 的页面，不需要也不能靠 `data-pagefind-ignore`（那是 Pagefind 的机制，已移除）。索引页 `interactive/index.html` 同样在 `static/` 下，也搜不到——要让它可搜就得改成 `content/` 下的真实页面。
4. **复用 `lib/core`**：页面用 `body.ix-body` + `.ix-layout` / `.ix-stage` / `.ix-canvas` / `.ix-overlay` / `.ix-panel` 骨架与 `.ix-btn` / `.ix-step` / `.ix-stat` / `.ix-range` 等控件；演示专有样式写在自己页面的 `<style>` 里，不要复制一份通用样式。`stage.js` 负责 renderer、DPR 上限、resize、不可见时停帧、3D 标签投影、拾取。
5. **自动化校验**：headless 下 `--dump-dom` + `--virtual-time-budget` **不会**推进 `requestAnimationFrame` 循环（表现为训练步数为 0、看起来像没跑）。必须用 CDP 脚本按真实时间等待后读运行时状态并截图（参考 `~/.workbuddy/skills/hugo-post-preflight/scripts/cdp-shot.mjs`）；WebGL 需要 `--enable-unsafe-swiftshader --use-angle=swiftshader`。演示页可暴露只读调试句柄（如 `window.__llmDemo`）供校验读取内部状态。校验嵌入场景时要先 `scrollTo` 到 iframe 位置再等（`loading="lazy"` + 舞台 IntersectionObserver 停帧），用 `iframe.contentWindow` 读内部状态（同源可读）。

**嵌进文章正文：**

用项目级 shortcode `layouts/shortcodes/interactive.html`（ananke 无，属新增），不要手写 `<iframe>`：

```
{{< interactive src="/interactive/llm-training/" title="大模型训练过程交互演示" caption="图注文字" height="760" >}}
```

- `src` 与 `title` 必填（缺任一 `errorf` 中断构建）；`title` 是 iframe 的无障碍标题，同时用作新窗口链接文字。`caption`、`height`（默认 760）可选。
- shortcode 自动给 `src` 补 `?embed=1`，输出 `.pi-frame`（圆角描边 + 深色底，防加载闪白）+ `.pi-cap`（图注 + `target="_blank" rel="noopener"` 链接）。样式在 `assets/css/custom.css`「正文里的交互演示」节，高度走 `--pi-height` 变量，H5（≤768px）覆盖成 620px。
- 演示页必须认 `?embed=1`：给 `<html>` 加 `ix-embed` 类，然后关掉 `controls.enableZoom`（滚轮缩放会抢走文章页滚动）、把画布 `touch-action` 放行纵向（`pan-y`）、隐藏 `.ix-head` 大标题（文章里已有标题说明，且窄屏下两行步骤条会压住三层标题）。
- 这是「正文不放任何链接」约定的**唯一例外**，仅在用户明确要求时使用。

### 文章修改规范

1. **阅读清单系列**使用数字列表 + 文字链接格式
3. **翻译文章**保留英文原文，中文翻译紧随其后
4. **删除多余署名**，保持简洁
5. **控制 `<hr>` 换行线和段落内空行**，避免滥用，保持内容紧凑
6. **featured_image 非必填**，无需设置时不写该字段，使用主题默认封面

### Git 提交规范

```bash
# 提交格式
git add <files>
git commit -m "描述"

# 示例
git commit -m "fix: 修正文章分类标签"
```

### 部署流程

Push 到 GitHub → 触发 GitHub Actions → 同步到腾讯云 COS → 清除腾讯云 EdgeOne 缓存

### 本地预览

```bash
hugo server
# 访问 http://localhost:1313（或实际占用的端口）
# 启动后给出完整的预览 URL（包含文章路径）
```

**每次新增或修改文章后，默认启动本地 hugo 预览并给出完整 URL。**

## Superpowers 使用

本项目已安装 Superpowers 插件，开始任何任务前会先进行 brainstorming。

## 注意事项

- `.claude/` 和 `.workbuddy/` 目录不提交到 git
- 修改前先确认文章当前内容
- 引用书籍内容时使用原文，不要杜撰

### Hugo Partial 路径规范

**Hugo partials 必须放在 `layouts/_partials/` 目录**，不是 `layouts/partials/`。

- `layouts/_partials/` = Hugo 识别的正确路径
- `layouts/partials/` = 会被忽略（除非主题特殊处理）

**调试时必须同时测试生产构建：**

```bash
npm run build              # = hugo --minify --cleanDestinationDir，构建到 public/，必须检查实际输出
hugo --minify -d /tmp/xxx  # 想验证但不碰 public/（有常驻 server 在写）时用这个
hugo server -D             # 开发模式可能有容错机制
```

本地开发时 `hugo server` 能"容错"跳过错误路径，但生产构建 `hugo --minify` 会严格遵循路径规范，导致修改不生效。

> `npm run build` 现在是纯 Hugo 命令（`package.json` 已无 `pagefind` 依赖），搜索索引由 `hugo` 一并生成。

### Hugo Render Hook 规范

**Markdown render hook 放 `layouts/_markup/`**（Hugo v0.134+ 规范路径）：

- `layouts/_markup/render-<element>.html` = 规范路径，如 `render-table.html`、`render-image.html`
- `layouts/_default/_markup/` = 旧路径，仍兼容但已非推荐，不要新增
- 文件名可带 kind / layout / 输出格式 / 语言限定，如 `render-table.rss.xml`

模板写法对齐官方示例：单元格文本用 `.Text`（已渲染的 `template.HTML`，直接输出），对齐用
`{{ printf " style=%q" (printf "text-align: %s" .Alignment) | safeHTMLAttr }}`，并保留
`{{ range $k, $v := .Attributes }}` 输出 Markdown attributes。上下文与示例见
<https://gohugo.io/render-hooks/tables/>。

**本项目已有的项目级 hook：**

- `layouts/_markup/render-table.html` —— 把表格包进 `<div class="table-wrap">`，横向滚动交给外层
  容器。移动端表格「窄表撑满、宽表滚动」必须这样做：不能用 `table { display: block }`，
  display:block 会让内部行组被包成按内容收缩的匿名表格，窄表右侧留白。样式在
  `assets/css/custom.css`「表格外层滚动容器」节。

