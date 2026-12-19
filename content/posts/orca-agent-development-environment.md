---
title: "从单 Agent 到多 Agent：Orca 如何重塑 AI 辅助开发"
date: 2026-12-15T00:50:00+08:00
url: /2026/12/orca-ai-orchestrator/
draft: false
tags: ["agent", "ai-coding", "multi-agent", "devops", "mcp"]
categories: ["ai"]
description: "当 coding agent 能自己读仓库、改代码、跑测试，瓶颈就从写代码转到任务拆解、隔离、状态追踪和验收。文中以 Orca 为案例，看它如何把 AI 辅助开发重排成多 Agent 编排：协调者、worker 与人的三层角色，Run / Task / Dispatch 的完成权威模型，git worktree 隔离与消息交接，权限、决策、验收三处人机边界，Bot 这一层如何把任务入口换成外部事件驱动，以及多 Agent 的 token 成本从哪来、什么任务不该用它。"
---

coding agent 已能独立读仓库、改代码、跑测试。任务一旦拆给多个 agent 并行，稀缺的不再是写代码，而是判断哪份结果算数：谁拆解、谁隔离、谁跟踪状态、谁决定合并。

Orca 是 Stably AI 开源的 AI 编排器（MIT 许可），不提供模型，跑的是订阅里已有的 Claude Code、Codex、Cursor CLI 等 CLI agent，把一个目标拆成任务、分给不同角色、在各自的 git worktree 里并行执行，最后汇成可审阅的 diff。

## 从 AI 辅助到 Agent 驱动开发

用 AI 写代码有两种用法，差别不在模型而在谁做决定：AI 辅助开发把助手塞进既有流程，人拆小任务、写代码、跑测试；Agent 驱动开发把完整目标交给 agent，由它自主分析仓库、实现、跑测试并修错误，人负责目标、架构、决策和验收。

| 维度 | AI 辅助开发 | Agent 驱动开发 |
|---|---|---|
| 任务粒度 | 开发者拆分小任务 | 开发者定义完整目标 |
| 代码分析 | 人主导，AI 辅助 | agent 自主分析 |
| 代码实现 | 人与 AI 交互完成 | agent 自主执行 |
| 测试修复 | 人主导 | agent 执行，人监督 |
| 人的职责 | 实现与决策 | 目标、架构、决策与验收 |

AI Native 开发是更宽的说法，指围绕模型重排开发生命周期。Agent 驱动开发只是其中一种组织方式，单个 agent 也能实现相当程度，多 Agent 编排是进一步拆开执行之后才出现的需求。它不等于 vibe coding——后者几乎不审阅就接受输出，前者要求能解释自己提交的改动。

现状有一组可核对的数字。Stack Overflow 2025 年调查（4.9 万名开发者、177 个国家）里，主动不信任输出准确性的比例（46%）已超过信任的（33%），最大挫败是「几乎对但不完全对」（66%）。METR 2025 年的随机对照试验（16 名资深开源开发者、246 个真实任务）发现，有 AI 可用时任务平均多花 19%，开发者自己却估计快了约 20%——这个结论限于该实验范围，不能推广成 AI 编程整体降低效率。

瓶颈从写代码转到验证代码，同时单个 agent 的执行能力已强到可以拆开用：复杂任务能否拆成相互独立、可并行、有明确交付标准的工作单元，不同 agent 能否承担不同职责，改动互不干扰之后又如何汇总成一次交付。这四项都不是模型能力问题，而是编排问题。

## 编排器解决什么问题

Orca 不增强 agent 的推理或编码能力，它提供的是承载协作的对象：目标落成 Run，拆成带依赖的 Task，每次派发是一次 Dispatch，agent 之间靠 Message 通信，需要人拍板时挂 Decision gate，改动落在各自的 worktree，结果回到 diff 视图由人验收。

```text
Objective → Run → Task（依赖图）→ Dispatch
         → worktree + CLI agent → worker_done → diff → PR
```

这套对象只解决「谁做什么、哪次结果算数」，跟用哪个模型、提示词怎么写无关。因此编排器的价值只在任务具备可拆分性和并行度时才出现，单个 agent 能完成的任务加上一层编排是额外开销。

## 三层角色分工

```mermaid
flowchart TD
  H["人<br/>目标定义 · 架构决策 · 权限批准 · 最终验收"]
  C["Coordinator<br/>任务拆解 · 依赖管理 · agent 调度 · 结果汇总"]
  WA["Worker A<br/>设计与分析"]
  WB["Worker B<br/>代码实现"]
  WC["Worker C<br/>测试与验证"]
  WD["Worker D<br/>独立审查"]
  H --> C
  C --> WA
  C --> WB
  C --> WC
  C --> WD
  WA -.-> C
  WB -.-> C
  WC -.-> C
  WD -.-> C
```

图中的 Worker 是职责示例，Orca 并未固定预设四种。多 Agent 的价值不在数量而在职责分离和并行执行：启动四个 agent 做同一件事不一定比一个更有效，真正有价值的是把目标拆成相互独立、可并行、有明确交付标准的工作单元。

分工要成立有两条前提。一是审查必须独立：承担审查的 worker 应当直接读需求和最终 diff，而不是继承实现者的推理过程——只听实现者解释自己为什么这么写，偏差会原样传下去。二是共享接口多的大规模重构不能一开始就并行：先由人把架构和模块边界定下来，再分给多个 worker 同时动手，否则各自改同一批接口，合并时冲突远大于并行省下的时间。

- <strong>协调者（coordinator）</strong> 负责拆解和收口。拿到目标后拆成若干带依赖的任务，决定每个任务派给哪个 agent、跑在哪个 worktree，然后结束自己的回合——Orca 会在 worker 报告、提问或停止时把它唤醒。协调者不亲自改代码。
- <strong>worker</strong> 负责执行。派发时收到一段 preamble，告知如何与协调者通信。契约是硬的：`worker_done` 必须且只能发一次，失败也要发；正文写清做了什么、发现了什么、还剩什么；必须同时带 task ID 和 dispatch ID。遇到问题不在自己的 TUI 里弹窗，用 `orca orchestration ask` 交给协调者，然后结束回合等唤醒。
- <strong>人</strong> 只出现在需要判断的地方。权限提示只有人能批准；决策门由协调者持有，但阻塞任务直到有人给出结论；diff 由人审阅并写批注。默认设置下 worker 停在权限提示时，升级消息会指明是哪个提示，协调者只能先去干别的。

这套分工的价值在依赖图上最明显。任务有 `pending`、`ready`、`dispatched`、`completed`、`failed`、`blocked` 六种状态，迁移不靠约定而靠对象本身：worker 进程退出但没汇报，Orca 判定这次派发失败、把任务退回 `ready`（熔断触发则直接 `failed`）并邮件通知协调者。协调者不需要轮询，也不需要猜某个终端是不是还活着。

```bash
orca orchestration run-create \
  --objective "Split checkout QA and summarize blockers"
orca orchestration task-create \
  --spec "Audit billing settings" --task-title "Billing audit"
orca orchestration worker-start \
  --task <taskId> --worktree new-child --agent codex
```

## 完成权威与状态可靠性

一个 worker 接到任务后开始改代码，运行途中意外退出；协调者重新派发，另一个 worker 接手。如果第一个 worker 恢复运行并提交了迟到的完成消息，系统该认哪次执行结果？Orca 的答案是把完成权威挂在 Dispatch 上：同一 Task 可以有多次 Dispatch，只有当前有效的那次拥有完成该任务的权威，过期派发无法覆盖新结果。`worker_done` 必须同时带 task ID 和 dispatch ID，原因就在这里。

| 对象 | 职责 | 不做什么 |
|---|---|---|
| Run | 持久命名空间，协调者的主收件箱 | 不调度、不放置 worker |
| Task | 带 spec、依赖和状态的工作项 | 不记录某次具体执行 |
| Dispatch | 一个 task 在一个终端上的一次尝试 | 不改变 task 的定义 |
| Message | 收件箱邮件（status / dispatch / worker_done / escalation / question / heartbeat） | 不携带完成权威 |
| Decision gate | 协调者持有的问题，阻塞任务直到解决 | 不代替人做决定 |

结束状态还有一层细分。<strong>Settled</strong> 表示这次派发有结论；<strong>Ended</strong> 表示会话休眠但记录仍在，agent 休息时终端可以自动关闭而不改变任务结果；<strong>Destroyed</strong> 需要进程确实消失的证据。文档明确写了：静默、超时、存活性无法验证都不构成退出证明，一个已结算的任务背后仍可能有活着的资源。所以 `worker-stop` 只在确认停止或退出时才结算，否则以非零退出码报 `stop_unknown`，要求先 `worker-show` 再动手。派发出去的 worker 还能自己再起 helper，嵌套深度默认 4 层，停掉一个 worker 会连它的 helper 一起停；`@all`、`@idle`、`@claude`、`@codex`、`@worktree:<id>` 这些群组地址用于同一 Run 内广播，但绝不能用于 `worker_done`——完成汇报必须点对点。

## 隔离、交接与人的边界

多个 agent 不互相踩文件的前提是每个任务一个 git worktree：自己的分支、磁盘目录、终端和浏览器标签页，创建在后台跑，不阻塞当前操作。新检出是干净的，gitignore 的依赖和 `.env` 都缺，补法有三种：`Settings → Repository` 的 Worktree Shared Paths（个人设置，macOS 上优先 APFS clone-copy）、入库 `orca.yaml` 的 `worktree.sharedDirectories`（始终是链接，适合 `node_modules` 和 `.cache`）、主检出根目录的 `.worktreeinclude`（私有副本，适合 `.env`）。后两者只接受字面路径，glob 和 `!` 取反会被跳过并警告。

worktree 隔离的是代码工作区，不是运行环境，进程权限、数据库、外部服务的副作用都不在隔离范围内。worker 之间、以及 worker 与协调者之间的交接也不靠共享上下文，靠 CLI 把状态写进 Orca：

```bash
orca orchestration send --type worker_done \
  --subject "Completed mobile audit" \
  --body "Fixed footer overlap; no follow-ups." \
  --task-id <taskId> --dispatch-id <dispatchId> \
  --outcome succeeded \
  --files-modified "src/app/settings/Billing.tsx"
orca orchestration check --run <runId>
```

`--outcome failed` 只表示 worker 没法完成（比如没有仓库权限）。工作做完了但结果不好——测试发现了 bug——仍然是 `succeeded`，问题写在正文里。这条区分让「任务没做完」和「做完了但结论是坏的」在状态上分开，协调者才能决定是重派还是转人工。

人机协作的边界落在三处。<strong>权限边界：</strong>新启动时 Orca 预填各 agent 的跳过参数，Claude 是 `--dangerously-skip-permissions`，Codex 是 `--dangerously-bypass-approvals-and-sandbox`，Gemini、Cursor、Kimi、Copilot 等是 `--yolo`；官方理由是 worktree 可以丢弃。`Settings → Agents → Agent Permissions` 可切回 Manual，开了「让协调者批准 worker 权限提示」后协调者也能代批，但人仍会看到 Allow 和 Deny，先答者胜。工作目录里有生产凭据、真实用户数据，或 agent 能执行不可回滚的部署命令时，「可以丢弃」这个前提就不成立。<strong>决策边界：</strong>worker 拿不准时用 `ask` 把问题连同选项交给协调者，答不了就升级给人；显式 decision gate 阻塞任务直到结论落定，首次结论生效，重复同值成功、给不同的值报 `answer_conflict`。<strong>质量边界：</strong>diff 视图支持在单行或多行 hunk 上写批注，Annotate AI Diff 把它们作为一批带行锚点的修改发回 agent，Attribution 按行区分 AI 和人类代码来源，commit、push、开 PR 都在同一面板完成。

验收这一环的重量在变。Sonar 的调查里 53% 的人审阅代码的时间已超过写代码，76% 觉得验证跟不上生成速度，而「总是会在提交前检查 AI 代码」的比例从 48% 掉到 39%，94% 的人并不完全相信 AI 生成的代码功能正确。Attribution 和行内批注针对的就是这个缺口：既然不可能每行都人工核对，就先按来源把 AI 写的部分标出来。

## 从需求到 PR

用一个订单管理模块的任务串起来：协调者把需求拆成接口设计、后端实现、测试三个带依赖的 Task，分别派给 Worker A、B、C，各自在独立 worktree 里执行并用 `worker_done` 汇报；协调者收口、处理依赖和冲突，人在 diff 视图写完批注后提交 PR。这只是解释工作方式的示例，不代表 Orca 自动保证三个任务能无冲突并行完成。

实际流程是六步：加仓库（侧边栏 **Add Repo** 指向本地 checkout，Orca 读 git 状态并把默认分支当作 base ref）、建 worktree（点仓库名旁的 `+`，输入任务名、选 start-from ref，可挂 GitHub PR、GitLab MR、Linear 或 Jira issue）、选 agent 并派活（workspace launcher 或终端 combobox，重复两次就是三个 worktree 跑同一个 prompt，扇出就是这么来的）、审阅（diff + Annotate AI Diff 行内批注）、交付（同一面板里 stage、commit、push、开 PR，其余 worktree 一键删除，分支跟着走）。GitHub 和 Linear 是原生集成，PR、issue 和看板都在应用内浏览。

要让 agent 自己能操作 Orca，得先在 `Settings → General → Orca CLI` 注册 `orca` 命令，否则 agent 和脚本都调不到；再装 skill。装了之后 agent 拿到一个短 `SKILL.md`，告诉它何时该用 Orca、怎么从运行中的 CLI 加载完整指南；命令 flag 都在二进制里，不会和 app 版本漂移。仓库级默认值放根目录 `orca.yaml` 并入库共用，`scripts.setup` 在新 worktree 创建后自动跑，`defaultTabs` 预设标签页，`worktree.sharedDirectories` 链接 gitignore 的大目录。注意 `defaultTabs` 第一个条目是给 agent 让位的，agent 启动优先，那个标签的模板命令不会执行。

```bash
npx skills add https://github.com/stablyai/orca \
  --skill orca-cli --global
npx skills add https://github.com/stablyai/orca \
  --skill orchestration --global
```

编排之外还有几项支撑长时间并行的能力：终端走 WebGL 渲染、无限分屏、滚动历史在重启后保留，首次启动可导入 Ghostty 设置；agent 完成或需要关注时会通知，会话可标记未读；状态栏显示 Claude 和 Codex 的用量、限额和重置倒计时，账号可热切换；`orca computer` 让 agent 操作原生桌面应用，列出应用、读无障碍树、点击控件、输入文本、截图，仍是 beta，各平台要单独的辅助功能权限。

再往上一层是 Bot，把任务入口从手动启动改成外部事件驱动。bot 有名字、职责、记忆和 automations，常驻在一台电脑上，用的仍是你已登录的 Claude Code 或 Codex，因此消耗算在同一个订阅额度上。它可以从 Telegram、Feishu/Lark、iMessage、Slack、Discord、GitHub、Linear 接收请求，也能由 webhook 或定时触发（CLI 支持 cron 和 RRULE）。代码改动会派给独立 git worktree 里的 worker，PR 回到 bot；需要人拍板时挂在 **Needs you** 下等你，官方给了 24 个模板，覆盖盯 CI 判 flaky 还是真失败、Linear issue 分诊、工作日站会、审 PR、文档与代码同步这类例行活。这一层解决的是「任务从哪来、谁在无人值守时接手」，编排解决的是「一个任务内部怎么分工」，两者不互相替代。

## 什么时候值得用

| 任务 | 用哪一层 |
|---|---|
| 改一个函数、查一个明确的 bug、读一段代码 | 单个 agent |
| 日常补全、问答 | 不需要 Orca |
| 跨模块功能开发、大规模重构 | Orchestration |
| 独立代码审查、复杂故障的多角度排查 | 多个 worker 并行 |
| 定时扫描技术债、盯 CI、响应 issue | Bot |

判断标准是可拆分性和并行度。Orca 最强的流程是扇出：同一个 prompt 发给多个 agent，比较改动，合并最好的一份。前提是手上真有多个 agent 订阅、经常同时开几个任务；只跑一个 agent、主要靠补全和问答时，传统 IDE 更贴合节奏。iOS 和 Android 伴侣应用让 agent 完成时手机收到通知，可以在通勤路上看 diff、发后续指令。需要离开桌面时，SSH worktree 让 agent 跑在高性能远程机器上，文件编辑、git 和终端都完整可用；Remote Orca Server 让长任务在笔记本合盖后继续跑。

代价也很明确。Electron 架构内存和体积偏大，有用户报告远程服务器上多个 Electron 进程空闲时持续占 CPU；每个 worktree 一份完整检出，磁盘随并行度增长，自动清理规则默认关闭。手机端定位是遥控器而非移动 IDE，不能创建 worktree 或执行 agent，且依赖桌面端在线。跨仓库任务有 Multi-Repo Project 和 Task Folder：一个非 git 父目录下的多个仓库被组织成一个项目，新建工作区时为每个选中的仓库生成同分支的 worktree，agent 在共享根目录里跨仓库读写，统一 Source Control 面板汇总所有 diff 和 PR 状态；代价是共享文件走链接，写穿链接会改到原目录。编排功能本身仍是实验性的，需要在 `Settings → Experimental` 开启。

token 消耗是多 Agent 的另一项硬成本，官方状态栏把用量、限额和重置倒计时摆在眼前，但没解释花在哪。四处开销可以拆开看：每个 worker 各自读一遍代码的上下文，worker 与协调者之间传消息，多轮审查和修正，以及并行时几个 agent 重复调查同一件事。前两项随 worker 数量线性增长，后两项随审查轮次和任务重叠度增长——扇出三份同样的 prompt 排查同一个 bug，省的是时间，花的是三份上下文。

所以该不该上编排，判据不是任务多复杂，而是它能否降低管理成本：如果协调多个 agent 的开销和 token 消耗超过了并行带来的收益，单个 agent 就是更好的选择。

值得保留的不是功能清单，而是几个设计选择：Coordinator / Worker / Human 的职责分离，Run / Task / Dispatch 的任务模型，git worktree 的执行隔离，Message 和 Decision gate 的协作机制，以及 diff 审阅这最后一道人工验收。对应到工程上，变化有三处：从单体执行到任务分解，从共享对话上下文到显式状态管理，从人驱动每一步实现到人机分工。编排器提供的不是更强的 agent，而是让复杂任务可以被组织和管理：目标拆成带依赖的 Task，每次执行归属一个 Dispatch，协作靠 Message 而不是共享上下文，人的判断固定在权限、决策和验收三个位置。Orca 文档里写明，它假定使用者会读 diff、在意 commit、愿意把 worktree 收拾干净。
