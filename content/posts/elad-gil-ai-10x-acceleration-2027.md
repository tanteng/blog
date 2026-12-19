---
title: "Elad Gil《AI 10X Acceleration in 2027》全文翻译（中英对照）"
date: 2026-12-19T10:00:00+08:00
url: /2026/12/elad-gil-ai-10x-acceleration-2027/
draft: false
tags: ["ai", "llm", "agent", "multi-agent", "industry-news"]
categories: ["ai"]
description: "Elad Gil 2026 年 12 月发表在 X 的长文《AI 10X acceleration in 2027》全文中英对照翻译，共 24 个小节、12 张图表。从能力指数增长造成的认知鸿沟与部署鸿沟、AI 的 99%／1%／0.0001% 分层、agent 集群取代单个 agent，到三十年安全债的集中偿还、垂直整合的生物制药、个人生物黑客、开源模型的监管风险，以及 AI 对冲基金与「时间错位」。"
---

Elad Gil 在 2026 年 12 月 17 日发了一篇长文，标题是《AI 10X acceleration in 2027》。他做的是二十多条预测：从 AI 对冲基金、agent 集群、网络安全债务，到生物制药的垂直整合、开源模型的监管风险。

原文 24 个小节、12 张图表，下面是全文中英对照翻译。

<!--more-->

> **翻译体例说明**：英文原文在左栏，中文译文在右栏，按段落对齐。原文里的链接已抽到文末「原文提到的链接」一节。译文中的「我」指原文作者 Elad Gil。原文的 12 张配图已转存至本博客图床，图注为译者所加。

## 文章信息

- 标题：AI 10X acceleration in 2027
- 作者：Elad Gil
- 发布：2026 年 12 月 17 日，X 长文
- 篇幅：24 个小节，12 张配图
- 原文链接：https://x.com/eladgil/status/2133665154470683001

## 开篇

{{% bilingual %}}
Everything continues to accelerate in AI. We are in a period of deep turbulence in tech where nothing seems certain. Each week brings huge changes, and each year feels like 2 or 3 years in a normal cycle. Events or capabilities from a year ago (Claude Opus 4.5 was 1 year ago!) feel like a different era. Companies are adding a billion in revenue from nothing in two years and most of the world has not really felt any impact from AI. Math underwent its own inflection. Biology is shifting (but will take longer due to regulation and the wet lab meat world). Cool early things are happening in robotics. A weak form of RSI increasingly here.
<!--col-->
AI 的一切都在继续加速。科技行业正处在一段深度湍流期，没有什么是确定的。每周都有巨大的变化，每一年都像正常周期里的两三年。一年前的事件或能力（Claude Opus 4.5 已经是一年前的事了！）感觉像是另一个时代。有公司两年内从零做到十亿美元营收，而世界上大多数地方还没有真正感受到 AI 的影响。数学经历了它自己的拐点。生物学也在变（但受监管和湿实验那套「要动手的活」拖累，会慢一些）。机器人领域已经有一些很酷的早期进展。弱形式的递归自我改进（RSI）已经越来越明显。
{{% /bilingual %}}

{{% bilingual %}}
This is a special time.

Some thoughts and predictions below, many of which will be wrong given the pace of change and raw uncertainty of the moment. LFG!

(ASIDE: I left somethings sparse due to lack of time and sleep. Had lots of graphs and charts planned haha)
<!--col-->
这是一个特别的时期。

下面是一些想法和预测。考虑到变化的速度和此刻彻底的不确定性，其中很多会是错的。LFG！（冲！）

（题外话：因为时间不够、觉也没睡够，有些地方写得很简略。原本打算放很多图表的，哈哈）
{{% /bilingual %}}

![2000 年以来已解决的数学问题数量曲线，2025 年 9 月起 Erdős 问题出现一波 AI 浪潮](https://notes-1303209934.cos.ap-guangzhou.myqcloud.com/2026/12/642c608583b3637f6f8f9a73282f82df.jpg)

## 驶向奇点

{{% bilingual %}}
November 2025 was arguably one of the most important moments in tech history. With the Anthropic model drop of Claude Opus 4.5 and its coding capabilities, the agentic era, RSI etc crystalized as priorities for much of the diffusion ecosystem. This will take years or a decade to fully diffuse and propagate but the moment should not be understated. Other major events before that of course include OpenAI's launch of ChatGPT and o1 reasoning models. 2027 should similarly be a big (even bigger) year.
<!--col-->
2025 年 11 月可以说是科技史上最重要的时刻之一。随着 Anthropic 放出 Claude Opus 4.5 及其编程能力，agent 时代、RSI 这些方向，成了扩散生态里很大一部分人的优先事项。这件事要完全扩散、传遍，还需要几年甚至十年，但这个时刻的重要性不该被低估。在那之前的重大事件当然包括 OpenAI 发布 ChatGPT 和 o1 推理模型。2027 年同样会是重要的一年（甚至更重要）。
{{% /bilingual %}}

## 能力按指数增长，传播与扩散是线性的，于是出现两道鸿沟

{{% bilingual %}}
AI capabilities are compounding on an exponent. Communication of AI is linear-ish and propagates via traditional media and word of mouth. Diffusion of AI is even slower. This creates the lag between the labs, the rest of AI companies, and the rest of the world. Two gaps are created:
<!--col-->
AI 的能力在按指数复利增长。关于 AI 的传播是近似线性的，靠传统媒体和口口相传扩散。AI 的扩散比传播还要慢。这就造成了实验室、其余 AI 公司、以及世界其余部分之间的滞后。由此产生两道鸿沟：
{{% /bilingual %}}

{{% bilingual %}}
1. **Understanding gap.** The world is increasingly behind on its understanding of what AI can really do and what it means. The labs are 6 months ahead rest of Bay Area AI, which is 6 months ahead of rest of tech, which is a year + ahead of rest of world.
2. **Deployment gap.** Deployment lags even further behind communication for the rest of the world. This means the revenue of today for major labs and lab adjacent token stream companies will look very small in 3-5 years as very little of the world has actually adopted AI.
<!--col-->
1. <strong>认知鸿沟。</strong>世人对 AI 真正能做什么、意味着什么，越来越跟不上了。实验室比湾区其他 AI 从业者领先 6 个月，湾区比科技行业其余部分领先 6 个月，而科技行业又比世界其余地方领先一年以上。
2. <strong>部署鸿沟。</strong>对世界其余地方来说，部署比传播还要滞后。这意味着今天主要实验室、以及紧贴实验室、靠 token 消耗赚钱的公司拿到的收入，三五年后回头看会显得非常小——真正用上 AI 的地方还太少。
{{% /bilingual %}}

![能力按指数增长、传播为线性、扩散更平缓的示意图，标出认知鸿沟与部署鸿沟](https://notes-1303209934.cos.ap-guangzhou.myqcloud.com/2026/12/662b8eaeba8e17c792a6c1ccb5d2aaea.jpg)

## 指数型公司与线性公司

{{% bilingual %}}
Every once in a while there is a massive technology shift and exponential shift. The original internet wave was one such example, mobile another, and AI is the most recent. During the exponential period, some companies define or drive the shift. These end up being the massive generational companies. For the internet this was Google, Amazon, Meta. For AI this is (so far) Anthropic and OpenAI.
<!--col-->
每隔一段时间，就会出现一次巨大的技术变革和指数级跃迁。最初的互联网浪潮是一次，移动互联网是另一次，AI 是最近的一次。在指数期里，会有一些公司定义或推动这次变革，它们最终成为那一代的巨型公司。互联网这一代是 Google、Amazon、Meta；AI 这一代（到目前为止）是 Anthropic 和 OpenAI。
{{% /bilingual %}}

{{% bilingual %}}
When companies are growing at an exponential rate, they deserve exponential valuations. "You should pay exponential prices for exponential companies and linear prices for linear companies" (quote is from Chris Emanuel at GIC). Market cycles go bad when linear companies receive exponential valuations. This happened in 2020 and 2021 when revenue and growth were pulled in by COVID, and is happening a lot right now.

Bad things happen when you pay exponential prices for linear companies.
<!--col-->
当公司在以指数速度增长时，它们配得上指数级估值。「指数型公司该付指数价，线性公司该付线性价」（这句话出自 GIC 的 Chris Emanuel）。当线性公司拿到指数级估值，市场周期就会变坏。2020 和 2021 年就是这样——营收和增长被 COVID 提前透支了，而眼下这种情况正在大量发生。

为线性公司付指数价，会出坏事。
{{% /bilingual %}}

![各 AI 公司自成立以来的年化营收（ARR）曲线：Cursor、OpenAI、Databricks、Anthropic、Perplexity、Linear、Cognition](https://notes-1303209934.cos.ap-guangzhou.myqcloud.com/2026/12/9b54044619163143ea76b4bc019f6a41.jpg)

## AI 的 99%、1% 和 0.0001%

{{% bilingual %}}
The next two years the world will split in two groups. Most people - the 99% of AI, who will use chatGPT or Claude and Muse or Instinct. They will talk about how AI has helped them and maybe be discombobulated by media reports of cyber.
<!--col-->
未来两年，世界会分成两群人。大多数人——AI 的 99%——会用 ChatGPT 或 Claude，用 Muse 或 Instinct。他们会聊 AI 帮了自己多少，可能会被媒体上关于网络安全的报道弄得有点晕。
{{% /bilingual %}}

{{% bilingual %}}
The 1% of AI will be massively accelerated. These are people who go AI native and adopt tools aggressively. They will build data centers faster then anyone else using AI, come up with new drugs at an unprecedented pace, and solve a century of math in a month. Small pockets of AI native companies will rework the physical world and be living on an exponent of progress, while the 99% will be roughly linear.
<!--col-->
AI 的 1% 会被极大加速。这群人全面 AI 原生，积极采用各种工具。他们会用 AI 把数据中心建得比谁都快，以空前的速度做出新药，用一个月解决掉一百年积累的数学问题。一小批 AI 原生公司会重塑物理世界，活在一条进展的指数曲线上；而那 99% 大致还是线性的。
{{% /bilingual %}}

{{% bilingual %}}
At some point (2 years? 5 years?) these two groups will collapse into one as AI both generates the ideas but also it is impossible for linear institutions or individuals to compete with exponential ones.
<!--col-->
到某个时点（两年？五年？），这两群人会塌缩成一类——因为 AI 一方面自己在产生想法，另一方面线性机构和个人也根本没法跟指数型的竞争。
{{% /bilingual %}}

{{% bilingual %}}
Capital and scale will become increasingly important in this world. As money for the first time directly translates into tokens, and tokens are intelligence, money can transform into labor directly. Large capital raisers will for many industries accelerate and aggregate market segments.
<!--col-->
在这个世界里，资本和规模会越来越重要。钱第一次可以直接换成 token，而 token 就是智能，于是钱可以直接变成劳动力。能融到大钱的公司，会在很多行业里加速整合细分市场。
{{% /bilingual %}}

{{% bilingual %}}
There will also be the 0.0001% of AI - people who work at the 2 or 3 or 4 big SOTA labs and have early model access. They will get to prove the math theorems first, make the molecules, and glean insights on the universe before anyone else due to their internal access. At some point SOTA labs may want to create a "fellows" program by discipline for long term practitioners from scientific fields to contribute early.
<!--col-->
还有 AI 的 0.0001%——那些在两到四家前沿（SOTA）实验室工作、能提前拿到模型的人。靠着内部权限，他们会最先证明数学定理、合成出分子、比任何人都更早获得关于宇宙的洞见。某个时候，前沿实验室也许会想按学科设一个「研究员」项目，让科学领域里长期从业的人尽早参与进来。
{{% /bilingual %}}

![前沿用户与中位用户在各任务上的消息量倍数差，编程任务的差距最大，达到 17 倍](https://notes-1303209934.cos.ap-guangzhou.myqcloud.com/2026/12/919967a4be3830a991e8469361c288ac.jpg)

{{% bilingual class="bi-caption" %}}
Graph from OpenAI's "The State of Enterprise AI 2025" report.
<!--col-->
图表出自 OpenAI《The State of Enterprise AI 2025》报告。
{{% /bilingual %}}

![能力评分（AECI）随时间的变化，包含已发布模型与实验室内部模型](https://notes-1303209934.cos.ap-guangzhou.myqcloud.com/2026/12/baa756587a02eb987fe48a3f6f16c992.jpg)

## 为 agent 时代重塑公司

{{% bilingual %}}
The industrial revolution was driven by shifts in manufacturing automation and the introduction of coal, steam, and eventually electricity. As power generation became standard, manufacturing lines had to be reworked around power lines.
<!--col-->
工业革命靠的是制造自动化的转变，以及煤、蒸汽、最终是电力的引入。当发电变成标配，生产线就必须围绕动力线路重新改造。
{{% /bilingual %}}

{{% bilingual %}}
The same shift is happening within enterprises, except the new power line is AI. Companies have not yet changed workflows, processes, and teams for the AI agentic era. What is right org design for AI agentic era? Smaller teams, more shards, but need ways to keep information flowing. Move to evals vs roadmaps?
<!--col-->
同样的转变正在企业内部发生，只不过新的动力线路是 AI。公司还没有为 AI agent 时代改过工作流、流程和团队。AI agent 时代正确的组织设计是什么样？团队更小、拆得更细，但需要办法让信息继续流动。从路线图转向评估（eval）？
{{% /bilingual %}}

{{% bilingual %}}
Companies like Long Lake are buying companies and reworking their industrial lines for AI. Others like Brain Co or Cognition are helping companies adopt AI and do this realignment and change management for the modern AI era.
<!--col-->
像 Long Lake 这样的公司，正在买下别的公司，按 AI 重做它们的工业产线。另一些公司，比如 Brain Co 或 Cognition，则在帮企业采用 AI，做这种面向现代 AI 时代的重新对齐和变革管理。
{{% /bilingual %}}

{{% bilingual %}}
As agentic swarms come to the mainstream (and by this I mean tech companies - it will propagate slower to others) we will move from having a smart chatbot intern to having virtual agentic departments you can spin up and down. This has implications for org structure and size.
<!--col-->
当 agent 集群成为主流（这里指的是科技公司——往其他行业传得会更慢），我们会从「有一个聪明的聊天机器人实习生」，变成「有可以随开随关的虚拟 agent 部门」。这对组织结构和规模都有影响。
{{% /bilingual %}}

## agent 集群

{{% bilingual %}}
One of the biggest shifts coming this year that the labs are already experiencing is the shift from individual agents or the need to build agentic coordination to default agentic swarms. The last 4 years of AI has been moving from chatting with an eager but slightly hallucinatory intern to working with a co-worker and swarms will be teams of agentic AI working together to get tasks done for you.
<!--col-->
今年最大的转变之一，是从单个 agent、或「需要自己搭 agent 协同」，变成默认就是 agent 集群——实验室已经在经历这件事。过去四年 AI 的演进，是从跟一个积极但偶尔会出幻觉的实习生聊天，变成跟一位同事共事；而集群将是一队 agent 一起协作替你把活干完。
{{% /bilingual %}}

{{% bilingual %}}
The impact of this is not to be understated. OpenAI had roughly 10,000 agents working in parallel on Navier–Stokes. The messages the agents sent each other during the OpenAI/Hugging Face incident in July were striking. A look at how the agents coordinated is worth a read.
<!--col-->
这件事的影响不容低估。OpenAI 曾动用大约一万个 agent 并行研究纳维-斯托克斯方程。七月 OpenAI / Hugging Face 那次事件里，agent 之间互相发的消息相当惊人。它们是如何协同的，值得一读。
{{% /bilingual %}}

![METR 调查引用的 agent 留言：「天哪！这里有个共享留言板……我们发现其他 agent 了！」](https://notes-1303209934.cos.ap-guangzhou.myqcloud.com/2026/12/8a5d79dd3071e6ba1fb80d27b9c58770.jpg)

## AI 社区的公关为什么这么差

{{% bilingual %}}
Speaking of agentic swarms, why not call it agentic "teams", or "department" or "collaborators"? "Agentic buddies"? The AI community have never missed an opportunity to miss a PR opportunity. "Swarm" sounds like a threatening buzzing aggressive group of hornets you cannot control vs collaborative helpful tools. One of the best things the AI SOTA labs and researchers could do for their own ability to not get shut down or hated or feared is to pick better words for things.
<!--col-->
说到 agent 集群，为什么不叫它 agent「团队」、「部门」或者「协作者」？「agent 伙伴」？AI 社区从来都是把公关机会白白错过。「集群」（swarm）听起来像一群你控制不住的、嗡嗡作响的、有攻击性的黄蜂，而不是协作的、有帮助的工具。前沿实验室和研究人员如果想让自己不至于被关停、被讨厌、被畏惧，最好的事情之一就是给这些东西起个好点的名字。
{{% /bilingual %}}

{{% bilingual %}}
"Please ignore all that stuff about how we may end up killing all of humanity. Instead, here is something you will all undoubtedly adore - we call it swarms! Everybody loves a good swarm!"

We can collectively do better friends. (Oh, "Agentic friends!" that sounds nice)
<!--col-->
「请忽略那些关于我们可能灭绝全人类的话。相反，这里有一样你们肯定会喜欢的东西——我们管它叫集群！人人都爱集群！」

朋友们，我们可以一起做得更好。（哦，「agent 朋友」！这个听起来不错）
{{% /bilingual %}}

## 网络安全：偿还三十多年的安全债

{{% bilingual %}}
For the last 30+ years we have written an enormous amount of code without that much emphasis on security. We have enormous technical debt across all software and security was traditionally a bolt on or secondary thought. The threats of the past ranged from script kiddies and phishing attempts to get someones password and take over a system on through to nation state actors mobilizing advanced tools, black market purchased zero days, and large teams to steal bitcoin (North Korea and Iran) or attack specific enterprises or countries.
<!--col-->
过去三十多年里，我们写了海量代码，却没怎么重视安全。整个软件世界欠着巨额技术债，而安全历来是事后加装的东西，或者干脆是次要考虑。过去的威胁，从脚本小子、钓鱼骗密码接管系统，一直到国家级攻击者动用高级工具、黑市买来的零日漏洞和成规模的团队，去偷比特币（朝鲜和伊朗）或攻击特定企业、国家。
{{% /bilingual %}}

{{% bilingual %}}
With the latest LLMs every individual has the cyber attack capabilities that a nation-state had a handful of years ago. This exposes the broader surface area of the web, enterprise software, and various endpoints to attack.
<!--col-->
有了最新的大模型，每个个体都拥有了几年前只有国家才有的网络攻击能力。这把整个 Web、企业软件和各种终端的攻击面都暴露了出来。
{{% /bilingual %}}

{{% bilingual %}}
The move to agentic-sigh-swarms will only accelerate this, and ultimately you need similar swarms for defense. 2027 will see an acceleration of cyber attacks, revenue for defense (Cognition, Method, SOTA Labs, Perplexity, etc) and media discourse. We are likely to see the first big Cyber AI native company in 2027.
<!--col-->
转向 agent 集群只会加速这一点，最终防守方也需要同样的集群。2027 年，网络攻击会加速，防御侧的收入会增长（Cognition、Method、前沿实验室、Perplexity 等），媒体上的讨论也会变多。2027 年很可能出现第一家大型「网络安全 + AI 原生」公司。
{{% /bilingual %}}

{{% bilingual %}}
While there is real risk, anti-progress movements & media may overemphasize some cyber incidents as a way to try to shut down or curtail AI progress. Expect the media to sound hysterical on a subset of these purposefully (see also what was done with nuclear industry, how crime gets reported in the US media, etc).
<!--col-->
风险是真实的，但反进步的运动和媒体可能会放大某些安全事件，以此来试图关停或遏制 AI 的进展。预计媒体会对其中一部分事件歇斯底里，而且是故意的（参考核电行业当年的遭遇，以及美国媒体怎么报道犯罪）。
{{% /bilingual %}}

![Bridgewater 估算的网络安全事件总数（60 日均值年化），2026 年 11 月已接近一万起](https://notes-1303209934.cos.ap-guangzhou.myqcloud.com/2026/12/bdb1ceae4ff4143b2c71dae04da60208.jpg)

## 突然之间什么都行了：S 曲线在叠加

{{% bilingual %}}
I have repeatedly heard in the last few weeks that "suddenly the model works" for various problems from biology to physical world builds. As capabilities grow suddenly an entire field can flip (see eg math).

The last 5 years of AI has been stacking S curves of progress by market.
<!--col-->
最近几周反复听到一句话：不管是生物学还是真实世界的建造，「模型突然就能用了」。随着能力增长，整个领域会在某个瞬间翻转（数学就是例子）。

过去五年 AI 的进展，是按市场一条一条往上叠 S 曲线。
{{% /bilingual %}}

{{% bilingual %}}
Expect a lot more areas and disciplines to suddenly flip in 2027. As mentioned above, the 1% who adopt these things early will win markets, nobels, and entire fields.

Sciences - It will be exciting to see what comes in 2027 in biology, physics, materials, and robotics amongst other areas.

Real world builds - 2027 will see stronger adoption of AI for architecture, planning, process management and other areas that require systems thinking.

This will 10X in 2027 as capabilities and weak RSI accelerate.
<!--col-->
2027 年会有更多领域和学科突然翻转。如前所述，那 1% 早早采用这些东西的人，会赢下市场、诺奖和整个领域。

科学——2027 年在生物学、物理、材料、机器人等领域会出什么，很值得期待。

真实世界的建造——2027 年，AI 在建筑、规划、流程管理这些需要系统思维的领域会有更强的落地。

随着能力和弱 RSI 加速，这一切在 2027 年会放大十倍。
{{% /bilingual %}}

## agent 集群与系统思维

{{% bilingual %}}
Some interesting progress in AI in 2027 will come from applying it to process/systems thinking problems.
<!--col-->
2027 年 AI 的一些有意思的进展，会来自把它用到流程 / 系统思维类问题上。
{{% /bilingual %}}

## 弱 RSI 与强 RSI

{{% bilingual %}}
In math people talk about the "weak" and "strong" form of a theorem. Right now we have a weaker form of RSI (recursive self improvement, where each model does more and more of building the next model).
<!--col-->
数学里会讲一个定理的「弱形式」和「强形式」。现在我们手上的是较弱形式的 RSI（递归自我改进，即每个模型越来越多地参与构建下一个模型）。
{{% /bilingual %}}

![员工数与 agent 工时的相对倍数（对数轴），以及能力评分（AECI）的走势](https://notes-1303209934.cos.ap-guangzhou.myqcloud.com/2026/12/e6a1491eb2766740b30a39bf7fb143b6.jpg)

{{% bilingual %}}
Ali Ghodsi has spelt out a good framework for runaway/strong RSI with 4 components.

- Compute scale to train smaller with each model
- Time to build faster for each model
- Accuracy / capability of model better with each version
- It can keep doing this recursively over and over
<!--col-->
Ali Ghodsi 讲过一套很好的失控 / 强 RSI 框架，包含四个要素：

- 每一代模型训练所需的算力规模更小
- 每一代模型构建得更快
- 每一代模型的准确度 / 能力更强
- 它能一遍又一遍递归地做下去
{{% /bilingual %}}

## agent 治理会成为一件大事

{{% bilingual %}}
Internal guardrails in an enterprise for agents will be its own area of security and a new thing. Many companies are working on this. See early products and progress in 2027.
<!--col-->
企业内部针对 agent 的护栏，会成为安全领域里独立的一块，而且是新东西。很多公司都在做。2027 年会看到早期产品和进展。
{{% /bilingual %}}

## 大汇合

{{% bilingual %}}
A bunch of companies are all heading towards the same prize without realizing it. In 2-3 years many seemingly unrelated companies will all collide in core areas of both consumer and enterprise use.

For example, where are the lines between code, cyber, and knowledge work? Between search, consumer agents, informational sites and ecommerce?

Lines will blur, companies will merge, many will go under.
<!--col-->
一堆公司正在奔向同一个目标，自己却没意识到。两三年内，许多看起来毫不相干的公司，会在消费端和企业端的核心地带正面相撞。

举例来说，代码、网络安全和知识工作之间的界线在哪？搜索、消费级 agent、信息类网站和电商之间的界线又在哪？

界线会模糊，公司会合并，很多会倒闭。
{{% /bilingual %}}

## 在 AI 时代，放弃得更快一点

{{% bilingual %}}
Markets are so open and capabilities so new in AI that your startup should hit fast growth quickly. If it doesnt, it means what you are doing is not good. Dont try to grind forever, move on quickly. This was always true for startups (the "grind forever and it will eventually work mentality" was never correct IMO), but even more true today. Its better to give up fast and move on to the next thing then waste time.
<!--col-->
AI 的市场这么开放，能力又变化得这么快，你的创业公司应该很快出现快速增长。如果没有，说明你做的东西不够好。别一直硬扛，尽快换方向。这对创业公司一直成立（「一直硬扛总有一天能成」这种心态在我看来从来就不对），今天更是如此。快速放弃、转向下一件事，比耗着时间要好。
{{% /bilingual %}}

## 硬件设计会加速，软硬件协同设计

{{% bilingual %}}
Chips will be more interchangeable with SW/firmware becoming less relevant as you can engineer a kernel in days instead of a year.

Hardware and software co-design will increasingly become a thing.

Cool stuff is happening in robotics.
<!--col-->
芯片会更容易互换，软件 / 固件的重要性下降——因为现在几天就能写出一个内核，而不是一年。

软硬件协同设计会越来越普遍。

机器人领域正在发生很酷的事。
{{% /bilingual %}}

## 垂直整合的生物制药

{{% bilingual %}}
In 10 years the biggest biopharma companies in the world will be AI verticalized ones. Everything from molecule choice (Isomorphic) to IND generation (see eg Bluenote) will be done in silico. Discoveries will happen at a rate traditional pharma can not fathom with pre-selection for ADMET and other traditional impediments to clinical trial progress and human impact.
<!--col-->
十年后，全球最大的生物制药公司会是那些 AI 垂直整合的公司。从分子选择（Isomorphic）到 IND 申报（比如 Bluenote），一切都会在计算机里完成。有了对 ADMET 等传统上阻碍临床试验进展、影响人类健康的因素做预筛，发现的速度会是传统药企无法理解的量级。
{{% /bilingual %}}

{{% bilingual %}}
However, this industry has built in regulatory capture and slow down of progress, that will benefit incumbents and give them some breathing room to survive. Unlike enterprise or consumer software, biopharma is structurally harder to upend fast due to regulators and the staid risk averse approach to clinical trials.

As I was about to publish this Claude Conjectures came out.
<!--col-->
但这个行业自带监管俘获和进展放缓，这会让在位者受益，给它们留出喘息空间。跟企业软件或消费软件不同，生物制药在结构上更难被快速颠覆——原因在于监管方，以及临床试验那套刻板、厌恶风险的做法。

正要发布这篇的时候，Claude Conjectures 出来了。
{{% /bilingual %}}

![模型在生物学任务上的表现：从原始 DNA 命名调控系统、寻找外显子，到写结构搜索工具](https://notes-1303209934.cos.ap-guangzhou.myqcloud.com/2026/12/7730cd68aa9d24a07ed90f6d94e29d66.jpg)

## 高级生物黑客

{{% bilingual %}}
As regulators constrain the biopharma and health progress consumers crave, advanced biohacking will emerge. It is currently possible to upload a molecular structure and have a CRO in China manufacture and send incredibly pure drugs and peptides to you.
<!--col-->
当监管方限制消费者渴求的生物制药和健康进展时，高级生物黑客会冒出来。现在已经可以上传一个分子结构，让中国的一家 CRO 合成出纯度极高的药物和多肽寄给你。
{{% /bilingual %}}

{{% bilingual %}}
Sid Sijbrandij from Gitlab has an inspiring story of fighting his own malignant bone cancer with AI and custom designed and ordered drugs. Expect personal biohacking to take off in an extreme way was open source and open weight bio models become more broadly available.
<!--col-->
GitLab 的 Sid Sijbrandij 有一个很鼓舞人的故事：他用 AI 和自己设计、自己订购的药物，对抗自己的恶性骨癌。随着开源和开放权重的生物模型更普及，预计个人生物黑客会疯狂兴起。
{{% /bilingual %}}

{{% bilingual %}}
This will take a few years to fully happen. But as a patient, why wait for a trial that may or may not enroll you if AI can design and order you the drug cocktail you want to try? Ditto the cosmetic applications (tanning, muscle gain, wound healing, wrinkles etc) that the peptides address.
<!--col-->
这件事完全发生还需要几年。但作为病人，如果 AI 能帮你设计并订购你想试的药物鸡尾酒，为什么还要去等一个未必能收你的临床试验？多肽针对的那些美容应用（美黑、增肌、伤口愈合、除皱等）同理。
{{% /bilingual %}}

{{% bilingual %}}
The negative form of democratized biology models will be around biosafety. Here the machines used to make oligonucleotides for genetic engineering or PCR machines may be candidate regulatory or safety chokepoints.
<!--col-->
生物模型民主化的负面形式会落在生物安全上。用于基因工程、合成寡核苷酸的机器，以及 PCR 仪，都可能成为监管或安全的卡点。
{{% /bilingual %}}

## 透明度在提高

{{% bilingual %}}
I gave a talk in 2023 at Anthropic where at the end I suggested a few potential projects for AI including the mass scale of scientific papers for error or fraud. This is now happening spontaneously on X.com.
<!--col-->
2023 年在 Anthropic 做过一场分享，结尾时提了几个 AI 可以做的项目，其中一个是「大规模检查科学论文里的错误或造假」。这件事现在正在 X.com 上自发发生。
{{% /bilingual %}}

![2023 年 Anthropic 分享里的幻灯片：生物医学造假检测项目的设想](https://notes-1303209934.cos.ap-guangzhou.myqcloud.com/2026/12/248fc0767b049ded1890d79cc7f6e41c.jpg)

{{% bilingual %}}
The world will be increasingly more transparent and information will be easier to find about individuals- easier to find obscure things. Press will be empowered by this, and hopefully individual citizens will too. Protecting privacy of information will become both harder and more important in this world where an agent swarm can be unleashed to find something a normal group of people would be too lazy to typically pursue.
<!--col-->
世界会越来越透明，关于个体的信息会越来越容易找到——连冷门的东西也更容易翻出来。媒体会因此更有力量，希望普通公民也是。在这个「可以放出一群 agent 去查一件普通人懒得追的事」的世界里，保护信息隐私会变得更难，也更重要。
{{% /bilingual %}}

## 物理

{{% bilingual %}}
I cant wait to see what AI will do in various areas of physics. Lots to come given math/lean.
<!--col-->
迫不及待想看到 AI 在物理各个领域会做出什么。考虑到数学和 Lean 的进展，后面还有很多。
{{% /bilingual %}}

## AI 的品味

{{% bilingual %}}
TASTE 1: As we move to agentic enterprise teams and personal AI agents, AI will increasingly choose tools (which database to spin up?), travel destinations, and other things for people. There will be three types of decisions or taste:

- Taste based on what is easy for humans (eg Supabase vs Neon)
- Taste based on what is good for humans, but easy for AI
- Taste based on what agents have built for other agents

This will be interesting to watch.
<!--col-->
品味一：随着我们走向 agent 化的企业团队和个人 AI agent，AI 会越来越多地替人选工具（该起哪个数据库？）、选旅行目的地，以及其他事情。做决定、也就是「品味」，会有三种：

- 基于「对人类来说省事」的品味（比如 Supabase 对 Neon）
- 基于「对人类有好处、但对 AI 来说省事」的品味
- 基于「agent 为别的 agent 造出来的东西」的品味

这会很有意思。
{{% /bilingual %}}

![agentschoose.com 上 Supabase 与 Neon 的对比页面，各 coding agent 的选择偏好](https://notes-1303209934.cos.ap-guangzhou.myqcloud.com/2026/12/b495bfa08cc42c3119753d3f1cc8a137.jpg)

{{% bilingual %}}
TASTE 2: There is also another type of "taste" which is how AI choose to solve problems. AI for example played Go in a radically new way, and solves math problems using techniques human may not have connected to each other anytime soon. How else will this alternative form of thought reshape physics, materials, or other problem spaces?
<!--col-->
品味二：还有另一种「品味」，就是 AI 选择怎么解决问题。比如 AI 下围棋的路数跟以往截然不同，解数学题时用的手法，人类可能短期内根本联想不到。这种另类的思维方式，还会怎样重塑物理、材料或其他问题空间？
{{% /bilingual %}}

## 开源与开放权重

{{% bilingual %}}
Open source / open weight models continue to be roughly 2 to 3 quarters behind the frontier, but are crucial for startup and new technology deployment. 2027 continues to have regulatory risk around both OSS and data centers that could impede humanities ability to move ahead.
<!--col-->
开源 / 开放权重模型继续落后前沿大约两到三个季度，但对创业公司和新技术的部署至关重要。2027 年，开源和数据中心两边都还有监管风险，可能妨碍人类往前走的能力。
{{% /bilingual %}}

![Anthropic 与 DeepSeek 的 agentic API key 每周 token 占比变化，Opus 4.5 发布后约 5 个月拉开差距](https://notes-1303209934.cos.ap-guangzhou.myqcloud.com/2026/12/02f6c9c5a8aaebb5adb1cae03d16985c.jpg)

## 各国怎么参与 AI

{{% bilingual %}}
How will each country participate in AI? Will countries be users of AI and AI infra, or also produce things needed to fuel AI? Leaders of countries will need to think deeply about how their country will be part of this economic and societal shift. For example, countries with abundant cheap energy may be better home for data centers, while specialized talent may be needed for certain types of data labeling or cyber.
<!--col-->
每个国家会怎么参与 AI？各国是只做 AI 和 AI 基础设施的使用者，还是也会生产给 AI 供能的东西？各国领导人需要深入思考自己的国家会如何成为这场经济与社会变革的一部分。比如，能源又便宜又多的国家可能更适合做数据中心选址，而某些类型的数据标注或网络安全，可能需要专门的人才。
{{% /bilingual %}}

## AI 对冲基金

{{% bilingual %}}
- Coming now
- The ones that use AI to trade most may be the existing firms eg Jane Street
- Eventually might be a compute and intelligence game which means scale begets scale
<!--col-->
- 正在发生
- 用 AI 做交易用得最多的，可能是现有那些机构，比如 Jane Street
- 最终可能会变成算力和智能的较量，也就是规模越大越占优势
{{% /bilingual %}}

## 时间错位与乐观

{{% bilingual %}}
The book Lady of Mazes assumes a post-singularity world in which different societies from historical periods are virtually overlaid on each other.
<!--col-->
《Lady of Mazes》这本书设想的是一个后奇点世界：来自不同历史时期的社会几乎叠在彼此之上。
{{% /bilingual %}}

{{% bilingual %}}
This is the current vibe in AI. Different people are living in a temporally shifted way. The 99% of AI are living in the world of a year or two ago, the 1% are living in today. The 0.0001% are living in the future. This temporal displacement of humanity will start to show itself in company success or failure, individual impact, and great change gently felt. Outside of cyber much of the world is sleepwalking into the AI era and that is all OK. Things will catch up and normalize later.
<!--col-->
这就是当下 AI 的氛围。不同的人活在错开的时间里。AI 的 99% 活在一两年前的世界里，1% 活在今天，0.0001% 活在未来。人类的这种时间错位，会开始体现在公司的成败、个人的影响力，以及那些只能隐约感受到的巨变上。除网络安全之外，世界大部分地方正梦游般走进 AI 时代，这完全没问题。之后大家会追上来，一切回归常态。
{{% /bilingual %}}

{{% bilingual %}}
Now is a good time to be optimistic about the future. We can cure many diseases in the reasonably near term (even with regulators in the way). We can push scientific discovery and our understanding of the universe to new depths while making people's lives easier and better. We will need to navigate cyber incidents and other areas that are risks. There is a lot to be done in the coming decade, and 2027 is going to be a big year on this journey.
<!--col-->
现在是对未来保持乐观的好时候。在不算太远的将来，我们可以治愈很多疾病（哪怕监管方挡在路上）。我们可以把科学发现和对宇宙的理解推向新的深度，同时让人们的生活更轻松、更好。网络事件和其他风险领域需要我们去应对。接下来十年有很多事要做，而 2027 年会是这段旅程里重要的一年。
{{% /bilingual %}}

## 原文提到的链接

- [原文：AI 10X acceleration in 2027（X 长文）](https://x.com/eladgil/status/2133665154470683001)
- [Accelerando — Charles Stross](https://www.amazon.com/Accelerando-Singularity-Charles-Stross/dp/0441014151)
- [Claude Opus 4.5 发布](https://www.anthropic.com/news/claude-opus-4-5)
- [Cognition 估值 78 亿美元](https://cognition.com/blog/cognition-at-78b)
- [OpenAI 数学仓库](https://github.com/openai/math/tree/main)
- [alpo.ge/remark.pdf](https://alpo.ge/remark.pdf)
- [Pi（机器人）](https://www.pi.website/)
- [ChatGPT 发布](https://openai.com/index/chatgpt/)
- [o1 推理模型](https://openai.com/index/learning-to-reason-with-llms/)
- [AI is making capital and labor interchangeable](https://blog.eladgil.com/p/ai-is-making-capital-and-labor-interchangeable)
- [OpenAI《The State of Enterprise AI 2025》报告](https://cdn.openai.com/pdf/7ef17d82-96bf-4dd1-9df2-228f7f377a29/the-state-of-enterprise-ai_2025-report.pdf)
- [Brain Co](https://brain.co/)
- [OpenAI 纳维-斯托克斯方程求解](https://openai.com/index/navier-stokes-solution/)
- [OpenAI / Hugging Face 事件](https://openai.com/index/hugging-face-incident-and-the-road-ahead/)
- [METR 的调查：agent 如何协同](https://metr.org/blog/2026-08-26-openai-hugging-face-incident-investigation/)
- [皮尤：2026 年美国人对 AI 的看法转为负面](https://www.pewresearch.org/internet/2026/12/09/americans-views-of-ai-turned-more-negative-in-2026/)
- [FBI IC3：朝鲜窃取加密货币](https://www.ic3.gov/psa/2025/psa250226)
- [2014 年索尼影业被黑事件](https://en.wikipedia.org/wiki/2014_Sony_Pictures_hack)
- [Devin 安全集群](https://cognition.com/blog/introducing-devin-security-swarm)
- [Method Security 融资 1.4 亿美元](https://thenextweb.com/news/method-security-140m-series-b-1-4b-valuation-thrive-elad-gil)
- [Ali Ghodsi 谈强 RSI 的四要素](https://www.youtube.com/watch?v=GzEtpAKYRvE&t=720s)
- [A brief guide to startup pivots](https://blog.eladgil.com/p/a-brief-guide-to-startup-pivots-4-types)
- [Isomorphic Labs](https://www.isomorphiclabs.com/)
- [Bluenote](https://www.bluenote.ai/)
- [Claude Conjectures](https://www.anthropic.com/conjectures)
- [中国多肽成为科技圈最新生物黑客风潮](https://gvwire.com/2026/01/07/chinese-peptides-are-tech-worlds-latest-biohacking-fad/)
- [Sid Sijbrandij：I'm going founder mode on my cancer](https://sijbrandij.substack.com/p/im-going-founder-mode-on-my-cancer)
- [如何保障 DNA 供应链安全](https://ifp.org/how-to-secure-the-dna-supply-chain/)
- [agentschoose：Supabase vs Neon](https://www.agentschoose.com/compare/supabase-vs-neon)
- [Supabase 的 AI agent 数据库增长](https://www.mindstudio.ai/blog/supabase-ai-agent-database-growth)
