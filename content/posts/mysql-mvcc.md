---
title: "MySQL MVCC 原理剖析：Read View 与 undo log 版本链"
date: 2019-08-15T14:00:00+08:00
draft: false
url: /2019/08/mysql-mvcc/
tags: ['mysql', 'innodb', 'transaction', 'database']
categories: ['tech']
description: "从隐藏字段、undo log 版本链到 Read View 可见性判断，拆解 InnoDB MVCC 的运作机制，纠正 Read View 生成时机的常见误解，讲清快照读与当前读的能力边界。"
---

在 InnoDB 中，一个事务读取某行时，另一个事务可能正在修改这行。读不加锁却能读到"正确"的数据，靠的不是运气，而是 MVCC（Multi-Version Concurrency Control，多版本并发控制）。理解 MVCC 的难点从来不在"多个版本"这个概念本身，而在三个组件如何咬合：隐藏字段标记版本身份，undo log 串起历史版本，Read View 裁决哪个版本对当前事务可见。本文从"读为什么需要加锁"这个底座问题出发，把这套机制拆开。

<!--more-->

## 一、底座：读写并发为什么需要 MVCC

如果只有锁，读写并发只有两种选择：读加共享锁，或者读不加锁。

读加共享锁（S 锁）时，写事务必须等所有读锁释放才能修改。一个耗时较长的报表查询，会阻塞整批更新——这在 OLTP 系统里不可接受。**MVCC 要解决的，正是"读不阻塞写、写不阻塞读"，同时还要让每个事务看到符合隔离级别的数据视图。**

做法是把"看到哪个版本"变成一个可以计算的问题：

1. 每次修改都留下旧版本，形成一条按时间倒序的版本链
2. 每个事务在需要时生成一个"快照标准"（Read View），记录此刻哪些事务还在活跃
3. 读取时遍历版本链，用快照标准判断每个版本是否可见，取第一个可见的版本

这套思路的关键在于：**快照读完全不需要加锁**，因为它读的是历史版本，历史版本是只读的，不会被修改。锁只需要留给"改数据"的当前读。

## 二、三块基石：版本链得以成立的支撑

MVCC 不是凭空运作的，它依赖三个 InnoDB 层面的基础设施。

### 1. 隐藏字段：每行的"身份信息"

InnoDB 的聚簇索引记录里，除了业务列，还附带三个用户看不见的字段：

| 字段 | 长度 | 含义 |
|------|------|------|
| `DB_TRX_ID` | 6 字节 | 最后一次修改该行的事务 ID |
| `DB_ROLL_PTR` | 7 字节 | 回滚指针，指向 undo log 中该行的上一个版本 |
| `DB_ROW_ID` | 6 字节 | 隐藏主键，仅在表没有聚簇索引时生成 |

其中 `DB_TRX_ID` 和 `DB_ROLL_PTR` 是 MVCC 的核心：`DB_TRX_ID` 回答"这个版本是谁改的"，`DB_ROLL_PTR` 回答"上一个版本在哪"。

### 2. undo log：把旧版本存起来

每次对记录做修改，InnoDB 都会把修改前的值写进 undo log，并让新记录的 `DB_ROLL_PTR` 指向它。undo log 分两类：

- **insert undo log**：事务插入新记录时产生，事务提交后即可丢弃（插入前的版本本就不存在）
- **update undo log**：事务更新或删除时产生，不仅要用于回滚，还要留给 MVCC 读取历史版本，因此不能随提交立即删除

多次修改同一行，undo log 通过 `DB_ROLL_PTR` 串成一条链，链头是最新版本，链尾是最老版本：

```text
记录当前值 (trx_id=30)
    │ DB_ROLL_PTR
    ▼
undo: name='张三' (trx_id=20)
    │ DB_ROLL_PTR
    ▼
undo: name='李四' (trx_id=10)
```

一行数据在磁盘上只有一个"当前值"，历史版本都存在 undo log 里。所谓"快照读读到旧值"，本质是顺着这条链往下走，找到当时可见的那个节点。这也是为什么 MVCC 的读不需要复制数据——它只是多了一次指针遍历。

### 3. Read View：判断可见性的标尺

Read View（一致性视图）是事务做快照读时生成的一个数据结构，它记录了"生成这一刻，系统里哪些事务还活着"。核心字段有四个：

| 字段 | 含义 |
|------|------|
| `m_ids` | 生成 Read View 时，系统中活跃（未提交）的读写事务 ID 集合 |
| `min_trx_id` | `m_ids` 中的最小值 |
| `max_trx_id` | 生成 Read View 时，系统下一个将要分配的事务 ID（不是 `m_ids` 的最大值） |
| `creator_trx_id` | 生成该 Read View 的事务自身的 ID |

注意 `max_trx_id` 的取值：它是全局事务 ID 计数器的下一个值，而不是活跃事务里最大的那个。这个区别决定了版本"诞生于快照之后"的判定边界。

## 三、可见性判断：Read View 如何裁决版本

有了版本链和 Read View，剩下的就是一道判断算法。对版本链上某个节点，取其 `DB_TRX_ID`（记作 `trx_id`），与 Read View 的四个字段比较：

```mermaid
flowchart TD
    A[取版本节点 trx_id] --> B{trx_id == creator_trx_id?}
    B -->|是| V[可见: 本事务自己修改]
    B -->|否| C{trx_id < min_trx_id?}
    C -->|是| V2[可见: 快照前已提交]
    C -->|否| D{trx_id >= max_trx_id?}
    D -->|是| N[不可见: 快照后才开启]
    D -->|否| E{trx_id 在 m_ids 中?}
    E -->|是| N2[不可见: 快照时仍活跃]
    E -->|否| V3[可见: 快照时已提交]
    N --> P[沿 DB_ROLL_PTR 找上一个版本]
    N2 --> P
    P --> A
    V --> R[返回该版本]
    V2 --> R
    V3 --> R

    style V fill:#c6f6d5,stroke:#2f855a
    style V2 fill:#c6f6d5,stroke:#2f855a
    style V3 fill:#c6f6d5,stroke:#2f855a
    style N fill:#fed7d7,stroke:#c53030
    style N2 fill:#fed7d7,stroke:#c53030
```

四种情况可以浓缩成一张表：

| 条件 | 版本状态 | 是否可见 |
|------|----------|----------|
| `trx_id == creator_trx_id` | 本事务自己修改的 | 可见 |
| `trx_id < min_trx_id` | 生成快照前已提交 | 可见 |
| `trx_id >= max_trx_id` | 生成快照后才开启 | 不可见 |
| `min_trx_id <= trx_id < max_trx_id` 且在 `m_ids` 中 | 生成快照时仍活跃 | 不可见 |
| `min_trx_id <= trx_id < max_trx_id` 且不在 `m_ids` 中 | 生成快照时已提交 | 可见 |

如果某个版本判定为不可见，就顺着 `DB_ROLL_PTR` 跳到上一个版本继续判断，直到找到可见版本。一个事务能看到的世界，就是由这套算法在版本链上"筛"出来的。

## 四、RC 与 RR 的分水岭：Read View 何时生成

同样一套可见性算法，在 READ COMMITTED（读已提交）和 REPEATABLE READ（可重复读）下表现完全不同。差别只有一点：**Read View 的生成时机**。

- **读已提交**：每条 SELECT 语句执行前都生成一个新的 Read View
- **可重复读**：同一事务中第一次快照读时生成一个 Read View，后续所有读取复用它

```mermaid
sequenceDiagram
    participant T1 as 事务 A
    participant T2 as 事务 B
    participant DB as 数据库

    Note over T1,DB: READ COMMITTED —— 每条语句生成新视图
    T1->>DB: SELECT (生成 Read View R1)
    DB-->>T1: 余额 1000
    T2->>DB: UPDATE 余额=900, COMMIT
    T1->>DB: SELECT (生成 Read View R2)
    DB-->>T1: 余额 900

    Note over T1,DB: REPEATABLE READ —— 复用首次视图
    T1->>DB: SELECT (生成 Read View R3)
    DB-->>T1: 余额 1000
    T2->>DB: UPDATE 余额=900, COMMIT
    T1->>DB: SELECT (仍用 Read View R3)
    DB-->>T1: 余额 1000
```

于是两种隔离级别的语义自然浮现：

| 维度 | 读已提交 RC | 可重复读 RR |
|------|-------------|-------------|
| Read View 生成时机 | 每条快照读语句 | 事务首次快照读 |
| 同一事务多次读取 | 可能不同（不可重复读） | 一致（可重复读） |
| 是否解决脏读 | 是 | 是 |
| 是否解决不可重复读 | 否 | 是 |
| 幻读的处理 | MVCC 不解决 | 快照读靠 MVCC，当前读靠 next-key lock |

这里有一个流传很广的错误说法必须纠正：**"RR 事务在 `START TRANSACTION` 时就创建了 Read View"**。

事实是，普通的 `START TRANSACTION` 或 `BEGIN` 并不会创建 Read View，它只是开启了事务。Read View 是在事务中**第一次执行快照读**（普通 SELECT）时才生成的。验证方式很简单：

```sql
-- T1
START TRANSACTION;              -- 此时还没有 Read View
-- T2 修改并提交一行
-- T1 此时执行第一次 SELECT，才生成 Read View，能看到 T2 的提交
```

如果需要事务一开启就固定视图，必须使用下面这个语句，它会在事务开始时立即创建 Read View：

```sql
START TRANSACTION WITH CONSISTENT SNAPSHOT;
```

把这两个语句混为一谈，是很多"MVCC 行为诡异"问题的根源。

## 五、能力边界：MVCC 只管快照读

MVCC 解决的是"一致性非锁定读"，也就是不加锁的普通 SELECT。一旦涉及修改数据，InnoDB 走的是另一条路——当前读。

| 读取类型 | 典型语句 | 读的版本 | 是否加锁 |
|----------|----------|----------|----------|
| 快照读 | `SELECT ... FROM t` | Read View 判定的可见版本 | 不加锁 |
| 当前读 | `SELECT ... FOR UPDATE` | 最新版本 | 加 next-key lock |
| 当前读 | `SELECT ... LOCK IN SHARE MODE` | 最新版本 | 加 next-key lock |
| 当前读 | `UPDATE` / `DELETE` / `INSERT` | 最新版本 | 加 next-key lock |

**MVCC 不解决当前读的并发问题**，那是锁的职责。理解这条边界，才能解释 RR 下一个反直觉的现象：快照读和当前读混用时，数据会"看起来自相矛盾"。

看一个经典场景，账户初始余额 1000：

```text
时刻  事务 A                                    事务 B
T1    START TRANSACTION;
T2    SELECT balance;  -> 1000  (快照读)
T3                                             UPDATE balance = 900; COMMIT;
T4    UPDATE balance = balance - 100;          (当前读，基于最新的 900 更新为 800)
T5    SELECT balance;  -> 1000  (仍是旧 Read View)
```

事务 A 第二步的 `UPDATE` 读到了 900——一个它的快照读"看不到"的值，并在此基础上更新成 800。而它自己随后的快照读，依然返回 1000。同一次事务里，当前读和快照读看到的是两个不同的世界。

这不是 MVCC 的 bug，而是它和锁的分工决定的：**读旧版本走 MVCC，改数据必须基于最新版本并加锁**。要避免这种混用带来的困惑，业务上要么统一用当前读（`SELECT ... FOR UPDATE`）保证读到最新值，要么避免在事务里交叉使用两种读取方式。

顺带澄清另一个误解：**MVCC 不等于"完全不加锁"**。快照读不加锁，但当前读、唯一性检查、外键检查等场景依然需要锁。MVCC 只是把"读-读"和"读-写"的冲突大幅消解了，并没有消灭锁。

## 六、长事务的代价：undo log 为何清不掉

MVCC 让读变得廉价，但它的历史版本不是免费的。工程上最容易被忽视的问题是 **undo log 堆积**。

update undo log 不能随事务提交立即删除，因为它可能被某个更早的 Read View 需要。InnoDB 的 purge 线程只有在确认"没有任何活跃 Read View 需要这个版本"时，才会真正清理。于是形成一条依赖关系：

```mermaid
graph LR
    L[活跃的长事务] -->|持有最老的 Read View| O[老版本必须保留]
    O -->|阻止 purge| U[undo log 持续堆积]
    U -->|空间无法复用| S[undo 表空间膨胀]

    style L fill:#fed7d7,stroke:#c53030
    style S fill:#fed7d7,stroke:#c53030
```

一个运行数小时不提交的事务，会持有它首次快照读那一刻的 Read View。从这个视图生成之后产生的所有历史版本，都必须为它保留——哪怕这个事务什么都没改。

**反直觉的地方在于：一个纯只读的长事务，同样能撑爆 undo 表空间。** 它不产生任何 undo log，却因为占着一个老 Read View，阻止了 purge 线程回收别人产生的 undo log。很多"undo 表空间莫名其妙涨到几十 GB"的事故，源头是一个忘记提交的只读查询或长报表。

由此可以推出几条工程上的硬约束：

- 事务要"快进快出"，尤其禁止把远程调用、文件 IO 包在事务内部
- 监控 `information_schema.innodb_trx`，对运行时长超过阈值的事务告警
- 大批量数据归档、统计类查询单独隔离，避免与在线交易共用长事务
- 关注 undo 表空间使用率，涨势异常时优先排查是否存在长事务

## 七、写在最后

MVCC 的本质，是把"隔离性"从"靠锁把并发串行化"改造成"靠版本和快照规则给每个事务定制一个数据视图"。三块基石各司其职：隐藏字段标记版本身份，undo log 保存历史版本，Read View 提供判断标尺；可见性算法在版本链上逐节点裁决，筛出事务应该看到的世界。

真正决定 MVCC 行为的，是两个容易被忽略的细节：**Read View 的生成时机**（区分 RC 与 RR，也区分了 `BEGIN` 与 `WITH CONSISTENT SNAPSHOT`）和**它的能力边界**（只作用于快照读，当前读仍依赖锁）。把这两点想清楚，脏读、不可重复读、幻读、长事务撑爆 undo 等一系列现象，就不再是彼此孤立的知识点，而是同一套机制在不同场景下的必然结果。

理解机制的价值正在于此：遇到"读到旧值"的诡异现象时，第一反应不再是怀疑数据库，而是去检查快照读的 Read View 是在哪一刻生成的。
