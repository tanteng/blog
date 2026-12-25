---
title: "从单 Agent 到多 Agent：Orca 如何重塑 AI 辅助开发"
date: 2026-12-15T00:50:00+08:00
url: /2026/12/orca-ai-orchestrator/
draft: false
tags: ["agent", "ai-coding", "multi-agent", "devops", "mcp"]
categories: ["ai"]
description: "当 coding agent 能自己读仓库、改代码、跑测试，瓶颈就从写代码转到任务拆解、隔离、状态追踪和验收。文中以 Orca 为案例，看它如何把 AI 辅助开发重排成多 Agent 编排：协调者、worker 与人的三层角色，Run / Task / Dispatch 的完成权威模型，git worktree 隔离与消息交接，权限、决策、验收三处人机边界，它与 Claude Code 原生多 agent 能力各自覆盖哪一层，以及多 Agent 的 token 成本从哪来、什么任务不该用它。"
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

AI Native 开发是更宽的说法，指围绕模型重排开发生命周期；Agent 驱动开发是其中一种组织方式，单个 agent 也能实现相当程度，多 Agent 编排是进一步拆开执行之后才出现的需求。它不等于 vibe coding——后者几乎不审阅就接受输出，前者要求能解释自己提交的改动。

现状有一组可核对的数字。Stack Overflow 2025 年调查（4.9 万名开发者、177 个国家）里，主动不信任输出准确性的比例（46%）已超过信任的（33%），最大挫败是「几乎对但不完全对」（66%）。METR 2025 年的随机对照试验（16 名资深开源开发者、246 个真实任务）发现，有 AI 可用时任务平均多花 19%，开发者自己却估计快了约 20%——这个结论限于该实验范围，不能推广成 AI 编程整体降低效率。

瓶颈从写代码转到验证代码，同时单个 agent 的执行能力已强到可以拆开用：复杂任务能否拆成相互独立、可并行、有明确交付标准的工作单元，不同 agent 能否承担不同职责，改动互不干扰之后又如何汇总成一次交付。这四项都不是模型能力问题，而是编排问题。

## 编排器解决什么问题

Orca 不增强 agent 的推理或编码能力，它提供的是承载协作的对象：目标落成 Run，拆成带依赖的 Task，每次派发是一次 Dispatch，agent 之间靠 Message 通信，需要人拍板时挂 Decision gate，改动落在各自的 worktree，worker 汇报完成后回到 diff 视图由人验收。这套对象只解决「谁做什么、哪次结果算数」，跟用哪个模型、提示词怎么写无关；因此编排器的价值只在任务具备可拆分性和并行度时才出现，单个 agent 能完成的任务加上一层编排是额外开销。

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

图中的 Worker 是职责示例，Orca 并未固定预设四种。多 Agent 的价值不在数量而在职责分离和并行执行：启动四个 agent 做同一件事不一定比一个更有效。

- <strong>协调者（coordinator）</strong> 负责拆解和收口。拿到目标后拆成若干带依赖的任务，决定每个任务派给哪个 agent、跑在哪个 worktree，然后结束自己的回合——Orca 会在 worker 报告、提问或停止时把它唤醒。协调者不亲自改代码。
- <strong>worker</strong> 负责执行。派发时收到一段 preamble，告知如何与协调者通信。契约是硬的：完成汇报必须且只能发一次，失败也要发；正文写清做了什么、发现了什么、还剩什么；必须同时带 task ID 和 dispatch ID。遇到问题不在自己的 TUI 里弹窗，把问题连同选项交给协调者，然后结束回合等唤醒。
- <strong>人</strong> 只出现在需要判断的地方。权限提示只有人能批准；决策门由协调者持有，但阻塞任务直到有人给出结论；diff 由人审阅并写批注。

这套分工的价值在依赖图上最明显。任务有 `pending`、`ready`、`dispatched`、`completed`、`failed`、`blocked` 六种状态，迁移不靠约定而靠对象本身：worker 进程退出但没汇报，Orca 判定这次派发失败、把任务退回 `ready`（熔断触发则直接 `failed`）并邮件通知协调者，协调者不需要轮询，也不需要猜某个终端是不是还活着。分工要成立还有两条前提：承担审查的 worker 应当直接读需求和最终 diff，而不是继承实现者的推理过程；共享接口多的大规模重构要先由人把架构和模块边界定下来再并行，否则各自改同一批接口，合并冲突远大于并行省下的时间。

## 完成权威与状态可靠性

一个 worker 接到任务后开始改代码，运行途中意外退出；协调者重新派发，另一个 worker 接手。如果第一个 worker 恢复运行并提交了迟到的完成消息，系统该认哪次执行结果？Orca 的答案是把完成权威挂在 Dispatch 上：同一 Task 可以有多次 Dispatch，只有当前有效的那次拥有完成该任务的权威，过期派发无法覆盖新结果。完成汇报必须同时带 task ID 和 dispatch ID，原因就在这里。

| 对象 | 职责 | 不做什么 |
|---|---|---|
| Run | 持久命名空间，协调者的主收件箱 | 不调度、不放置 worker |
| Task | 带 spec、依赖和状态的工作项 | 不记录某次具体执行 |
| Dispatch | 一个 task 在一个终端上的一次尝试 | 不改变 task 的定义 |
| Message | 收件箱邮件（status / dispatch / worker_done / escalation / question / heartbeat） | 不携带完成权威 |
| Decision gate | 协调者持有的问题，阻塞任务直到解决 | 不代替人做决定 |

结束状态还有一层细分。<strong>Settled</strong> 表示这次派发有结论；<strong>Ended</strong> 表示会话休眠但记录仍在，agent 休息时终端可以自动关闭而不改变任务结果；<strong>Destroyed</strong> 需要进程确实消失的证据。文档明确写了：静默、超时、存活性无法验证都不构成退出证明，一个已结算的任务背后仍可能有活着的资源。派发出去的 worker 还能自己再起 helper，嵌套深度默认 4 层，停掉一个 worker 会连它的 helper 一起停；`@all`、`@idle`、`@claude`、`@codex`、`@worktree:<id>` 这些群组地址用于同一 Run 内广播，但绝不能用于完成汇报——那必须点对点。

## 隔离、交接与人的边界

多个 agent 不互相踩文件的前提是每个任务一个 git worktree：自己的分支、磁盘目录、终端和浏览器标签页，创建在后台跑，不阻塞当前操作。新检出是干净的，gitignore 的依赖和 `.env` 都缺，Orca 用三种机制补：个人设置里的共享路径、入库 `orca.yaml` 的共享目录（始终是链接，适合 `node_modules` 这类可重建的大目录）、主检出根目录的 `.worktreeinclude`（私有副本，适合 `.env`）。worktree 隔离的是代码工作区，不是运行环境——进程权限、数据库、外部服务的副作用都不在隔离范围内。

worker 之间、以及 worker 与协调者之间的交接不靠共享上下文，靠把状态写进 Orca：汇报完成、读邮件、提问都是编排层的一等操作，协调者据此判断任务状态。完成汇报里的 failed 只表示 worker 没法完成（比如没有仓库权限）；工作做完了但结果不好——测试发现了 bug——仍然是 succeeded，问题写在正文里。这条区分让「任务没做完」和「做完了但结论是坏的」在状态上分开，协调者才能决定是重派还是转人工。

人机协作的边界落在三处。<strong>权限边界：</strong>新启动时 Orca 会预填各 agent 的「跳过权限确认」参数，官方理由是 worktree 可以丢弃；工作目录里有生产凭据、真实用户数据，或 agent 能执行不可回滚的部署命令时，这个前提就不成立。<strong>决策边界：</strong>worker 拿不准时把问题连同选项交给协调者，答不了就升级给人；决策门阻塞任务直到结论落定，首次结论生效，改答案会报冲突。<strong>质量边界：</strong>diff 视图支持在单行或多行 hunk 上写批注，Annotate AI Diff 把它们作为一批带行锚点的修改发回 agent，Attribution 按行区分 AI 和人类代码来源，commit、push、开 PR 都在同一面板完成。验收这一环的重量在变：Sonar 的调查里 53% 的人审阅代码的时间已超过写代码，76% 觉得验证跟不上生成速度，而「总是会在提交前检查 AI 代码」的比例从 48% 掉到 39%，94% 的人并不完全相信 AI 生成的代码功能正确——Attribution 针对的就是这个缺口。

## 三层能力里 Orca 只占第三层

多 agent 干活可以拆成三层：执行环境管理（每个会话一份隔离检出）、agent 管理（启动、停止、监控、查看状态）、任务编排（拆分任务、分配角色、管理依赖、汇总结果、处理冲突）。前两层不是 Orca 独有的。Claude Code 官方文档里，`claude --worktree` 就能建一份隔离检出并起一个会话；自定义子代理可以在 frontmatter 里写 `isolation: worktree`，各自拿到自己的 worktree；`/batch` 把它打包成「把一个大改动拆成 5 到 30 个 worktree 隔离子代理」；代理视图用来分派和监控后台会话。同一份文档也写明：代理团队是实验性功能、默认禁用，而且不在 worktree 里隔离队友，所以要把工作划分成互不重叠的文件集。

| 能力 | Claude Code | Orca |
|---|---|---|
| 独立 worktree | `--worktree`、子代理 `isolation: worktree` | 每个任务一个 worktree |
| 多会话并行 | 子代理、代理视图、代理团队 | 多个 worker |
| 任务依赖图 | 自行组织，或交给代理团队 | Run / Task / Dispatch + 决策门 |
| 跨模型混编 | 主要是 Claude 生态 | Claude、Codex、OpenCode 同处一个 Run |
| 完成权威 | 会话级 | Dispatch 级 |

Orca 的差异落在第三层和跨模型：同一个 Run 里可以让 Codex 写实现、Claude 做审查，状态和完成权威由 Dispatch 持有而不是靠会话记忆。已经在用 Claude Code 原生能力、任务又不复杂时，再套一层编排是重复封装。

## 什么时候值得用

| 任务 | 用哪一层 |
|---|---|
| 改一个函数、查一个明确的 bug、读一段代码 | 单个 agent |
| 日常补全、问答 | 不需要 Orca |
| 跨模块功能开发、大规模重构 | Orchestration |
| 独立代码审查、复杂故障的多角度排查 | 多个 worker 并行 |
| 定时扫描技术债、盯 CI、响应 issue | Bot |

判断标准是可拆分性和并行度。Orca 最强的流程是扇出：同一个 prompt 发给多个 agent，比较改动，合并最好的一份。前提是手上真有多个 agent 订阅、经常同时开几个任务；只跑一个 agent、主要靠补全和问答时，传统 IDE 更贴合节奏。需要离开桌面时，SSH worktree 让 agent 跑在高性能远程机器上，iOS 和 Android 伴侣应用负责在通勤路上看 diff、发后续指令。再往上一层是 Bot，把任务入口从手动启动改成外部事件驱动：它常驻在一台电脑上，用的仍是你已登录的 Claude Code 或 Codex，消耗算在同一个订阅额度上。

代价也很明确。Electron 架构内存和体积偏大，有用户报告远程服务器上多个 Electron 进程空闲时持续占 CPU；每个 worktree 一份完整检出，磁盘随并行度增长，自动清理规则默认关闭。手机端定位是遥控器而非移动 IDE，依赖桌面端在线。跨仓库任务靠 Multi-Repo Project：为每个选中的仓库生成同分支的 worktree，agent 在共享根目录里跨仓库读写，代价是共享文件走链接，写穿链接会改到原目录。编排功能本身仍是实验性的。

token 消耗是多 Agent 的另一项硬成本，官方状态栏把用量、限额和重置倒计时摆在眼前，但没解释花在哪。四处开销可以拆开看：每个 worker 各自读一遍代码的上下文，worker 与协调者之间传消息，多轮审查和修正，以及并行时几个 agent 重复调查同一件事。Orca 仓库的 issue #36221 补了两条一手观察：派发 preamble 里塞着一整段编排协议（协调者句柄、ID、汇报与提问的命令清单、心跳与生命周期说明），真正的工程任务排在最后，每次派发都重复消耗输入 token；协调者派发完之后仍在推理而不是挂起，issue 建议由 runtime 监听 worker 事件再唤醒模型，作者自己也注明「看起来在思考」不必然等于计费 token 在消耗。

所以该不该上编排，判据不是任务多复杂，而是它能否降低管理成本：多 Agent 的收益等于节省下来的时间价值，减去额外的 token 成本，再减去协调与审查成本；后两项超过前一项时，单个 agent 就是更好的选择。值得保留的不是功能清单，而是几个设计选择：Coordinator / Worker / Human 的职责分离，Run / Task / Dispatch 的任务模型，git worktree 的执行隔离，Message 和 Decision gate 的协作机制，以及 diff 审阅这最后一道人工验收。Orca 文档里写明，它假定使用者会读 diff、在意 commit、愿意把 worktree 收拾干净。
