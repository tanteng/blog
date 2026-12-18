---
title: "Orca 把 agent 编成一支团队"
date: 2026-12-19T00:50:00+08:00
url: /2026/12/orca-ai-orchestrator/
draft: false
tags: ["agent", "ai-coding", "multi-agent", "devops", "mcp"]
categories: ["ai"]
description: "Orca 是开源的 AI 编排器，它不提供模型，跑的是订阅里已有的 Claude Code、Codex 这类 CLI agent，做的是把一个目标拆成任务、分给不同角色、在各自的 git worktree 里并行执行、跟踪状态，最后汇成可审阅的 diff。这对应用 AI 写代码的第二种模式：把完整需求交给 agent，让多个 agent 分别负责设计开发和测试、自己跑测试修错，人只管需求定义、架构决策和最终验收。文中拆解它的三层角色分工、完成权威模型、隔离与交接机制，以及从加仓库到出 PR 的完整流程。"
---

Orca 是 Stably AI 开源的 AI 编排器，MIT 许可，macOS、Windows、Linux 三端都有，另有 iOS 和 Android 伴侣应用。它不提供模型，跑的是订阅里已有的 Claude Code、Codex、Cursor CLI 这类 CLI agent。

它做的事叫 agent 编排：把一个目标拆成任务，交给不同角色的 agent 在各自隔离的 git worktree 里并行执行，跟踪每份工作的状态，最后把结果汇成可审阅的 diff。

## 从 AI 辅助到 AI Native 开发

用 AI 写代码有两种用法，差别不在模型而在谁做决定。第一种把 AI 当助手：让它补全代码、分析代码、解释技术问题、排查 bug、生成单元测试，架构、实现方案和最终代码仍然自己定。第二种把一个完整需求交给 agent：让它自主分析代码仓库，让多个 agent 分别负责设计、开发和测试，让它自己跑测试、修错误，人只负责需求定义、架构决策和最终验收。

| 维度 | 模式一：AI 当助手 | 模式二：AI 当执行者 |
|---|---|---|
| 需求怎么进入 | 拆成小任务逐个提 | 完整需求一次交给 agent |
| 谁读代码仓库 | 人读，AI 回答提问 | agent 自主分析 |
| agent 如何分工 | 一个 AI，没有分工 | 多个 agent 分别负责设计、开发、测试 |
| 测试由谁跑 | 人跑测试，人改错 | agent 自主运行测试、修复错误 |
| 人负责什么 | 架构、实现方案和最终代码 | 需求定义、架构决策、最终验收 |

模式一里工具顺手就够了，因为决策链条短，一次只推进一小步。模式二里稀缺的资源变成判断力——哪个 agent 卡在权限确认、哪份结果值得合并、哪个任务该派给谁。这些判断没法自动化，只能靠结构化的对象把它们摆到明面上。Orca 属于模式二。

## 第二种模式叫 AI Native 开发

第二种模式有个通行的名字：AI Native 开发（AI-native development）。它说的不是用哪个工具，而是一种分工——AI 产出大部分代码、测试和文档，人的工作转移到写规格、定结构和做审阅。AI 辅助开发是把助手塞进既有流程，AI Native 开发是围绕 agent 把整个开发生命周期重排一遍：agent 出第一版，人指定方向并逐行检查。

判断标准只有一条：把 AI 抽掉，这套流程还成立吗？还成立就仍是 AI 辅助，不成立才算原生。

| 对比项 | AI 辅助开发 | AI Native 开发 |
|---|---|---|
| 流程怎么组织 | 原有流程里加助手 | 围绕 agent 重新设计 |
| 谁写第一版代码 | 人写，AI 给建议 | agent 写，人指方向 |
| 人的主要工作 | 写代码、挑建议 | 写规格、定结构、做审阅 |
| 最大瓶颈在哪 | 写代码 | 规格与审阅 |

AI Native 开发不等于 vibe coding——后者是描述需求后几乎不审阅就接受输出，前者要求能解释自己提交的每一处改动。它也跟「AI 原生应用」不是一回事：后者说的是产品本身围绕模型构建，剥掉模型就没有价值；前者说的是开发这件事怎么组织。

这个转变背后是一组可量化的现状。Stack Overflow 2025 年调查（4.9 万名开发者、177 个国家）显示 84% 的受访者已在用或计划用 AI 工具，51% 的专业开发者每天都在用，但主动不信任 AI 输出准确性的比例（46%）已经超过信任的比例（33%），最大的挫败是「几乎对但不完全对」（66%）。Sonar 2027 年 State of Code 调查（1,026 名开发者和工程经理，2026 年 9 月 fieldwork）给出更尖锐的数字：AI 生成或深度参与了 65% 的提交代码，比受访者一年前预测的时间表提前了整整一年。empirica 按开发阶段做的拆解里，变快的是实现、测试和文档，需求澄清和架构只略快，审阅不但没变快还可能变慢，验收和上线不变。METR 2025 年的随机对照试验（16 名资深开源开发者、246 个真实任务）印证了这一点：有 AI 可用时任务平均多花 19% 的时间，开发者自己却估计快了约 20%。

瓶颈已经从写代码转移到验证代码。Orca 提供的正是这一层的底座——让角色分工、完成权威和交接状态都落在明确的对象上，而不是靠人在脑子里记。

## 角色分工是三层而不是一层

模式二要求 agent 之间有角色，否则多个 agent 只是同一个角色的重复。Orca 的编排里有三种角色，边界很清楚。

**协调者（coordinator）** 负责拆解和收口。它拿到一个目标，拆成若干带依赖的任务，决定每个任务派给哪个 agent、跑在哪个 worktree，然后结束自己的回合——Orca 会在 worker 报告、提问或停止时把它唤醒。协调者不亲自改代码。

**worker** 负责执行。它在自己的 worktree 里干活，被派发时会收到一段 preamble，告知如何与协调者通信。worker 的契约是硬的：`worker_done` 必须且只能发一次，失败也要发；正文要写清做了什么、发现了什么、还剩什么；必须同时带上 task ID 和 dispatch ID，这样过期的重试不会错误地完成另一个派发。worker 遇到问题不能在自己的 TUI 里弹窗提问，要用 `orca orchestration ask` 把问题交给协调者，然后结束回合等唤醒。

**人** 只出现在需要判断的地方。权限提示只有人能批准；决策门（decision gate）由协调者持有，阻塞任务直到有人给出结论；diff 由人审阅并写批注。默认设置下 worker 停在权限提示时，升级消息会指明是哪个提示，协调者只能先去干别的，等人处理。

这套分工的价值在依赖图上最明显。任务有 `pending`、`ready`、`dispatched`、`completed`、`failed`、`blocked` 六种状态，状态迁移不靠约定而靠对象本身——worker 进程退出但没汇报，Orca 会判定这次派发失败、把任务退回 `ready`（熔断触发则直接 `failed`）并邮件通知协调者。协调者不需要轮询，也不需要猜某个终端是不是还活着。

```bash
orca orchestration run-create \
  --objective "Split checkout QA and summarize blockers"
orca orchestration task-create \
  --spec "Audit billing settings" --task-title "Billing audit"
orca orchestration worker-start \
  --task <taskId> --worktree new-child --agent codex
```

## 完成权威落在 Dispatch 上

模式二里 agent 要自己跑测试、修错误、重试，这意味着同一份工作会被执行多次，工具必须分得清哪一次的结果算数。编排模型里有五个对象，各自只管一件事。

| 对象 | 职责 | 不做什么 |
|---|---|---|
| Run | 持久命名空间，协调者的主收件箱 | 不调度、不放置 worker |
| Task | 带 spec、依赖和状态的工作项 | 不记录某次具体执行 |
| Dispatch | 一个 task 在一个终端上的一次尝试 | 不改变 task 的定义 |
| Message | 收件箱邮件（status / dispatch / worker_done / escalation / question / heartbeat） | 不携带完成权威 |
| Decision gate | 协调者持有的问题，阻塞任务直到解决 | 不代替人做决定 |

关键设计是**完成权威来自当前的 dispatch 上下文**，而不是 task 本身。同一任务可以重试多次，每次是一个新 Dispatch，旧的过期派发无法覆盖新结果——这就是为什么 worker 汇报时必须同时带上两个 ID。

worker 结束有三种状态，区分得很细。**Settled** 表示这次派发有结论；**Ended** 表示会话休眠但记录仍在，agent 休息时终端可以自动关闭而不改变任务结果；**Destroyed** 需要进程确实消失的证据。文档明确写了：静默、超时、存活性无法验证都不构成退出证明，一个已结算的任务背后仍可能有活着的资源。所以 `worker-stop` 只在确认停止或退出时才结算，否则以非零退出码报 `stop_unknown`，要求先 `worker-show` 再动手。

派发出去的 worker 还能自己再起 helper，嵌套深度默认 4 层，停掉一个 worker 会连它的 helper 一起停。群组地址（`@all`、`@idle`、`@claude`、`@codex`、`@worktree:<id>`）让同一 Run 内的 agent 互相广播，但绝不能用于 `worker_done`——完成汇报必须点对点。

## 隔离靠 worktree，交接靠 checkpoint

角色分工要成立，前提是多个 agent 不能互相踩文件。Orca 给每个任务一个 git worktree：自己的分支、自己的磁盘目录、自己的终端和浏览器标签页。创建在后台跑，不阻塞当前操作。

新检出是干净的，gitignore 的依赖和 `.env` 都缺。三种机制补这块：`Settings → Repository` 的 Worktree Shared Paths（个人设置，macOS 上优先 APFS clone-copy）、入库 `orca.yaml` 的 `worktree.sharedDirectories`（始终是链接，适合 `node_modules` 和 `.cache`）、主检出根目录的 `.worktreeinclude`（私有副本，适合 `.env`）。后两者只接受字面路径，glob 和 `!` 取反会被跳过并警告。

worker 之间、以及 worker 与协调者之间的交接不靠口头约定，靠 CLI 写进 Orca 的状态里：

```bash
# worker 汇报完成，注入的 ID 必须带上
orca orchestration send \
  --type worker_done --subject "Completed mobile audit" \
  --body "Fixed footer overlap; no follow-ups." \
  --task-id <taskId> --dispatch-id <dispatchId> \
  --outcome succeeded --files-modified "src/app/settings/Billing.tsx"

# 协调者读取邮件
orca orchestration check --run <runId>
```

`--outcome failed` 只表示 worker 没法完成（比如没有仓库权限）。工作做完了但结果不好——测试发现了 bug——仍然是 `succeeded`，问题写在正文里。这条区分很重要：它让「任务没做完」和「做完了但结论是坏的」在状态上分开，协调者才能决定是重派还是转人工。

## 人退到判断的位置上

模式二里人交出去的是实现，留在手里的是需求定义、架构决策和最终验收。Orca 把这三件事固定在三个位置上。

**权限。** 新启动时 Orca 预填各 agent 的权限跳过参数：Claude 是 `--dangerously-skip-permissions`，Codex 是 `--dangerously-bypass-approvals-and-sandbox`，Gemini、Cursor、Kimi、Copilot 等是 `--yolo`。官方理由是 worktree 可以丢弃，agent 在自己的检出里试验不必反复确认每条命令。这个理由成立的前提是「可以丢弃」——工作目录里有生产凭据、真实用户数据，或 agent 能执行不可回滚的部署命令时就不成立。worktree 只隔离文件，不隔离进程权限。`Settings → Agents → Agent Permissions` 可以切回 Manual；开了「让协调者批准 worker 权限提示」后协调者也能代批，但人仍会看到 Allow 和 Deny，先答者胜。

**决策。** worker 拿不准时用 `ask` 把问题连同选项交给协调者，协调者答不了就升级给人。显式的 decision gate 可以阻塞一个任务直到结论落定，首次结论生效，重复同样的值成功、给不同的值报 `answer_conflict`。

**验收。** diff 视图支持在单行或多行 hunk 上写批注，Annotate AI Diff 把它们作为一批带行锚点的修改发回 agent。Attribution 按行区分 AI 和人类代码来源，让 review 聚焦 AI 生成的部分。commit、push、开 PR 都在同一个面板里完成。

验收这一环的重量在变。Sonar 的调查里 53% 的人审阅代码的时间已经超过写代码的时间，76% 觉得验证跟不上生成速度，而「总是会在提交前检查 AI 代码」的比例从 48% 掉到了 39%——代码量在涨，检查的一致性在降。同一份调查显示 94% 的人并不完全相信 AI 生成的代码功能正确。Orca 的 Attribution 和行内批注针对的就是这个缺口：既然不可能每行都人工核对，就先按来源把 AI 写的部分标出来。

所以真正的分工是：协调者管流程，worker 管执行，人管判断。Orca 提供的不是更强的 agent，而是让这三层之间的交接都有明确对象和明确状态。

## 编排之外的配套能力

编排解决的是「谁做什么、结果算不算数」，但一个人同时盯十几个 agent，光有编排不够。README 里列了一批配套能力，作用是让并行的工作流在长时间运行中不失控。

**终端。** Ghostty 级别的终端，WebGL 渲染，无限分屏，滚动历史在重启后依然保留。首次启动可以导入 Ghostty 的主题、字体和光标设置。长时间运行的 agent 任务最怕终端卡顿或重启丢历史，这两点是硬需求。

**通知与未读状态。** agent 完成或需要关注时第一时间提醒，会话可以标记为未读稍后再处理。这是并行度的必要代价——同时跑五个 agent，不可能盯着五个窗口。

**账号切换与用量追踪。** 状态栏显示 Claude 和 Codex 的用量、限额和重置倒计时，账号可以热切换而不必重新登录。跑满限额的 agent 会直接停住，能提前看到剩余额度才不会打断整条流水线。

**拖文件给智能体。** 把文件或图片直接拖进 agent 的提示词，省掉先存桌面再写路径的步骤。

**Computer Use。** 通过 `orca computer` 命令让 agent 操作原生桌面应用——列出运行中的应用、读无障碍树、点击控件、设置值、输入文本、滚动、截图。任务需要操作操作系统或第三方应用时用它，而不是终端或内置浏览器。这个功能是 beta，各平台需要单独的辅助功能权限。

**快速打开与仓库预览。** 在 worktree、文件、agent、命令和仓库上下文之间搜索，不打断心流。工作区里可以直接预览 Markdown、图片、PDF 和仓库文档。

## 从加仓库到出 PR

Orca 的整个流程是六步：加仓库、建 worktree、选 agent、派活、审阅、交付。

**加仓库。** 侧边栏 **Add Repo** 指向一个本地 checkout，Orca 读 git 状态并把默认分支当作 base ref——之后每个新 worktree 都从这个 ref 分出去。仓库多了可以在 `Settings → General → Default host for new worktrees` 里固定默认运行位置。

**建 worktree。** 点仓库名旁边的 `+`，输入任务名（留空会用海洋生物命名），选 start-from ref。默认是 base ref，也可以是任意分支、某个 commit 或远程分支。这一步可以顺手挂上 GitHub PR、GitLab MR、Linear 或 Jira issue，链接会显示在 worktree 卡片上。创建在后台跑，可以切去做别的事。

**选 agent 并派活。** 在 workspace launcher 里选 agent，或者开终端用 agent combobox 选。重复两次就是三个 worktree 跑同一个 prompt——扇出就是这么来的，README 的说法是把一个提示同时分发给五个 agent，比较结果，合并最佳方案。

**审阅与交付。** agent 跑完在 diff 视图里看改动，用 Annotate AI Diff 写行内批注发回去。满意后直接在同一个面板里 stage、commit、push、开 PR。另外两个 worktree 一键删除，分支跟着走。GitHub 和 Linear 是原生集成的，PR、issue 和项目看板都在应用内浏览，可以从任意任务直接开 worktree，评审全程不切上下文。

有三处配置值得在第一个 worktree 之前就设好：

| 配置项 | 位置 | 建议 |
|---|---|---|
| Agent Permissions | Settings → Agents | 默认是 Yolo，仓库里有生产凭据或真实数据时改成 Manual |
| Workspace Cleanup | Settings → Workspace Cleanup | 三条清理规则默认全关，并行多了磁盘会涨 |
| Orca CLI | Settings → General → Orca CLI | 注册 `orca` 命令，否则 agent 和脚本都调不到 |

要让 agent 自己能操作 Orca，还得装 skill。装了之后 agent 拿到的是一个短 `SKILL.md`，告诉它何时该用 Orca、怎么从运行中的 CLI 加载完整指南；命令 flag 都在二进制里，不会和 app 版本漂移：

```bash
npx skills add https://github.com/stablyai/orca --skill orca-cli --global
npx skills add https://github.com/stablyai/orca --skill orchestration --global
```

仓库级的默认值放在根目录的 `orca.yaml`，提交进版本库让协作者共用。`scripts.setup` 在新 worktree 创建后自动跑（`pnpm install` 之类），`defaultTabs` 预设标签页，`worktree.sharedDirectories` 把 `node_modules` 这类 gitignore 的大目录链接进来。`.env` 这类必须各持一份的则写进 `.worktreeinclude`。注意 `defaultTabs` 的第一个条目是给 agent 让位的，agent 启动优先，那个标签的模板命令不会执行。

## 什么时候值得用它

模式二的前提是手上真的有多个 agent 订阅、经常同时开几个任务。按第三方评测和用户反馈，Orca 最强的流程是扇出——同一个 prompt 发给多个 agent，比较改动，合并最好的一份。只跑一个 agent、主要靠 AI 补全和问答时，模式一就够用，传统 IDE 更贴合节奏。它的三端覆盖在同类里最全，加上 iOS 和 Android 伴侣应用——agent 完成时手机收到通知，可以在通勤路上看 diff、发后续指令。需要离开桌面时，SSH worktree 让 agent 跑在高性能远程机器上，文件编辑、git 和终端都完整可用，自动重连和端口转发一并提供；Remote Orca Server 让长任务在笔记本合盖后继续跑。

代价也很明确。Electron 架构内存和体积偏大，有用户报告远程服务器上多个 Electron 进程空闲时持续占 CPU；每个 worktree 一份完整检出，磁盘随并行度增长，自动清理规则默认关闭。手机端定位是遥控器而非移动 IDE，不能创建 worktree 或执行 agent，且依赖桌面端在线。跨仓库任务目前没有好解法——一个任务要同时改前后端两个仓库时，agent 得自己去另一个项目切 worktree，而 diff 视图看不到另一个仓库的改动。编排功能本身仍是实验性的，需要在 `Settings → Experimental` 开启。

Orca 文档里写明，它假定使用者会读 diff、在意 commit、愿意把 worktree 收拾干净。
