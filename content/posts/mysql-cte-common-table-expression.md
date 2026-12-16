---
title: "MySQL 公用表表达式：用途、性能边界与权限查询实践"
date: 2026-11-20T10:00:00+08:00
draft: false
url: /2026/12/mysql-cte-common-table-expression/
tags: ['mysql', 'database', 'backend', 'security']
categories: ['tech']
description: 'CTE（Common Table Expression，公用表表达式）即 SQL 中用 WITH ... AS (...) 定义的临时结果集，MySQL 8 起还支持 WITH RECURSIVE 递归 CTE。本文拆解它的四个主要用途、合并与物化的执行差异、递归 CTE 的硬性限制，并给出 CTE 与 Permify 在权限服务里的分工方式。'
---

CTE（Common Table Expression，公用表表达式）是 SQL 里用 `WITH ... AS (...)` 定义的具名临时结果集，作用域只在单条语句内，可以被同一语句多次引用，MySQL 8 起还支持 `WITH RECURSIVE` 递归 CTE。它主要解决四类问题：把层层嵌套的子查询拆成线性叙述、让同一份中间结果被多次复用、用一条 SQL 遍历树形与图状层级数据、以及为窗口函数和分步计算提供中间层。本文按概念、两类 CTE、选型边界、权限服务实践的顺序展开。

<!--more-->

## 一、CTE 是什么：一条语句内的具名结果集

先看最基础的形态：

```sql
WITH paid AS (
    SELECT user_id, SUM(amount) AS total
    FROM orders
    WHERE status = 'paid'
    GROUP BY user_id
)
SELECT u.name, p.total
FROM users u
JOIN paid p ON p.user_id = u.id
WHERE p.total > 1000;
```

`paid` 就是一个 CTE。它在语义上等价于把子查询塞进 `FROM` 里的派生表，但比派生表多了三件事：可以多次引用、可以引用自己（递归）、可以被同一条 `WITH` 里前面定义的其它 CTE 引用。

理解 CTE 要先钉死几个边界：

- **作用域是单条语句**。语句执行完，CTE 就不存在了，不占会话状态，也不需要显式创建和销毁。
- **不落盘成表**。需要物化时用的是内部临时表，语句结束即释放，不等于临时表（`CREATE TEMPORARY TABLE`）那种跨语句可复用的对象。
- **同一层只能有一个 `WITH`**。`WITH a AS (...) WITH b AS (...)` 是语法错误，必须写成一个 `WITH` 里用逗号分隔多个子句；不同层级（子查询里）可以各自有 `WITH`。
- **只能引用前面定义的 CTE**，不能引用后面定义的，所以 MySQL 不支持互递归（`cte1` 引用 `cte2` 且 `cte2` 引用 `cte1`）。
- **名称解析顺序**：派生表遮蔽 CTE，CTE 遮蔽基表、临时表和视图。命名冲突时先在当前查询块找，找不到再往外层找。
- **`WITH` 可以出现在 `SELECT`、`UPDATE`、`DELETE` 开头**，也可以出现在子查询开头，以及 `INSERT ... WITH ... SELECT ...`、`CREATE VIEW ... WITH ... SELECT ...` 这类形态里。
- **版本**：CTE 在 MySQL 8.0.1 引入；8.0.14 之前 CTE 不能引用外层查询的列，这一限制在 8.0.14 解除。

流传较广的一个误解是「CTE 能提升性能」。更准确的说法是：CTE 给优化器留了选择空间，本身不保证更快。它带来的是结构化表达能力和「多次引用时物化一次」的可能，而不是执行效率的承诺。

## 二、它主要用来做什么

### 用途一：把嵌套子查询拆成线性叙述

三层以上嵌套的派生表读起来需要从里往外跳，改成 CTE 后是自上而下的顺序阅读，逻辑顺序和阅读顺序一致。评审、交接、半年后自己回来改，代价差别很大。

### 用途二：同一份中间结果被多次引用

派生表写两次就要复制两段子查询，既冗余又容易改漏一边。CTE 写成一次、引用多次：

```sql
WITH active AS (
    SELECT id, dept_id FROM users WHERE status = 1
)
SELECT
    (SELECT COUNT(*) FROM active)                       AS total_active,
    (SELECT COUNT(*) FROM active WHERE dept_id = 7)    AS dept7_active;
```

优化器对这种写法通常会把 CTE 物化一次再共享，而不是把同一段子查询算两遍。

### 用途三：递归遍历层级数据

这是 CTE 真正不可替代的地方。组织架构、商品分类、菜单树、审批链、BOM 物料清单、评论回复链，这类「父子关系存一行 `parent_id`」的数据，不用递归 CTE 就要在应用层循环查库，或者写存储过程。

```sql
WITH RECURSIVE dept_tree AS (
    -- 锚点成员：从根节点出发
    SELECT id, name, parent_id, 1 AS depth
    FROM departments
    WHERE parent_id IS NULL

    UNION ALL

    -- 递归成员：拿上一轮结果继续向下钻
    SELECT d.id, d.name, d.parent_id, t.depth + 1
    FROM departments d
    JOIN dept_tree t ON d.parent_id = t.id
    WHERE t.depth < 10
)
SELECT id, name, depth FROM dept_tree ORDER BY depth, id;
```

递归 CTE 的执行过程是固定的四步：

```mermaid
flowchart TB
    A["锚点成员<br/>产出初始行集 R0"] --> B["递归成员<br/>以 Ri 为输入产出 Ri+1"]
    B --> C{"本轮是否产出新行?"}
    C -->|是| B
    C -->|否| D["合并 R0..Rn<br/>UNION ALL 输出"]
    D --> E["外层查询消费结果"]

    style A fill:#c6f6d5,stroke:#2f855a
    style E fill:#e9d8fd,stroke:#6b46c1
```

每一轮递归只处理上一轮产出的行，直到某一轮不再产生新行才停。生成序列（1 到 N）、求传递闭包、展开 BOM、拼接完整路径（`总公司/技术部/后端组`）都是同一套模式。

### 用途四：给分步计算和窗口函数搭中间层

「先聚合、再排名、再取每个分组的前几名」这种需求，窗口函数必须写在聚合结果之上，中间需要一层具名的中间结果承接，CTE 正好合适：

```sql
WITH dept_sales AS (
    SELECT dept_id, SUM(amount) AS total
    FROM orders GROUP BY dept_id
),
ranked AS (
    SELECT dept_id, total,
           RANK() OVER (ORDER BY total DESC) AS rk
    FROM dept_sales
)
SELECT * FROM ranked WHERE rk <= 3;
```

`WITH ... DELETE` 还能用来按条件清理重复数据、批量修正历史行，属于把「先算出一批 ID，再改这些行」压缩进一条语句的写法。

| 用途 | 不用 CTE 的替代写法 | CTE 的收益 |
|------|------------------|-----------|
| 拆解复杂查询 | 多层嵌套派生表 | 自上而下线性可读 |
| 中间结果复用 | 复制多段子查询 / 临时表 | 写一次、多次引用 |
| 层级数据遍历 | 应用层循环查库 / 存储过程 | 一条 SQL 完成，语义明确 |
| 分步计算 | 再套一层派生表 | 每一步有名字，便于逐段验证 |

## 三、两类 CTE 的执行差异：合并还是物化

非递归 CTE 的处理方式与派生表、视图引用一致，优化器有两种策略：

| 策略 | 含义 | 典型触发条件 |
|------|------|-------------|
| 合并（Merge / 内联） | 把 CTE 展开进外层查询，与外层条件一起优化 | 只被引用一次，条件下推能更早过滤 |
| 物化（Materialize） | 把结果存进内部临时表，后续引用直接读临时表 | 被多次引用；递归 CTE 恒定走这条 |

几个容易踩的点：

- **物化一次、多次共享**。如果决定物化，整条语句只物化一次，即使被引用多次。
- **递归 CTE 总是被物化**，这是它与非递归 CTE 的重要差别，没有合并这条路。
- **物化后优化器会自动加索引**。如果估计索引能让上层查询走 ref 访问，会在临时表上自动建索引；多次引用时可能为不同引用各建一个最合适的索引。
- **想手动干预用 `MERGE` / `NO_MERGE` 提示**（表级优化器提示，8.0 起可用），写在引用处，每个引用可以单独指定：

```sql
SELECT /*+ NO_MERGE(paid) */ ... FROM paid ...;
```

- **MySQL 不支持 `MATERIALIZED` 关键字**。网上不少文章写 `WITH cte MATERIALIZED AS (...)`，那是 PostgreSQL 12 才有的语法，在 MySQL 里直接报语法错误，强制物化只能靠 `NO_MERGE` 提示或调整写法。
- **大数据集物化会落盘**。物化走内部临时表，超过内存上限（`temptable_max_ram`）后会转成磁盘上的 InnoDB 临时表，中间结果越大越要留意。

用 `EXPLAIN` 验证实际走的是哪条路：合并的 CTE 不会在计划里以节点形式出现，只有底层表；被物化的会出现 `<derived2>`、`materialized from ...` 这类标记。

## 四、递归 CTE 的硬性限制

递归成员的限制不是「最佳实践」，是语法级约束，写错直接报错：

- 递归成员里不能用聚合函数、`GROUP BY`、`ORDER BY`、`LIMIT`、`SELECT DISTINCT`；这些限制只针对递归成员，锚点成员不受限。
- CTE 名在递归成员里只能引用一次，且必须出现在 `FROM` 子句中，不能放进子查询或派生表；也不能出现在 `LEFT JOIN` 的右侧（执行计划必须先访问 CTE）。
- **列类型由锚点成员决定**，递归成员产出的更宽的值会被截断，严格模式下报 `ERROR 1406 Data too long`。拼路径、累加字符串时要在锚点里用 `CAST` 预先加宽：

```sql
WITH RECURSIVE path_tree AS (
    SELECT id, CAST(name AS CHAR(255)) AS full_path
    FROM departments WHERE parent_id IS NULL
    UNION ALL
    SELECT d.id, CONCAT(p.full_path, '/', d.name)
    FROM departments d JOIN path_tree p ON d.parent_id = p.id
)
SELECT * FROM path_tree;
```

- **必须有终止条件**。忘了写 `WHERE` 条件就是死循环，MySQL 用 `cte_max_recursion_depth` 兜底，默认 1000，超限报 `ERROR 3636`（递归在第 1001 轮被中止）。该参数可在会话或全局调整，但更该做的是在递归成员里加深度计数并设上限。
- **数据成环是真实风险**。父子关系表被写脏后（A 的父是 B、B 的父是 A），`UNION ALL` 会一直转下去直到撞深度上限。做法有两种：用 `UNION DISTINCT` 让重复行被消掉，天然防环；或者在递归成员里维护一个已访问路径并排除。
- **递归连接列要有索引**。`parent_id` 上没有索引，每一轮都是全表扫描，层级越深越慢。

## 五、CTE、派生表、临时表、视图怎么选

| 维度 | CTE | 派生表 | 临时表 | 视图 |
|------|-----|--------|--------|------|
| 生命周期 | 单条语句内 | 单条语句内 | 整个会话或显式删除 | 持久存在 |
| 引用次数 | 可多次 | 一次（要重复写） | 跨语句多次 | 多次 |
| 递归 | 支持 | 不支持 | 不适用 | 不支持 |
| 中间结果建索引 | 优化器自动尝试 | 优化器自动尝试 | 可手动创建 | 不存储数据 |
| 可见范围 | 当前语句 | 当前语句 | 当前会话 | 全局，需权限 |
| 典型场景 | 一次性复杂查询、递归 | 简单内联子查询 | 跨语句复用、中间结果要改 | 长期共享的查询语义 |

判断顺序很清晰：单条语句内的逻辑拆解或递归用 CTE；会话内多语句复用同一份中间结果用临时表；需要跨应用长期共享的查询语义用视图。

## 六、权限服务里的分工：CTE 与 Permify

权限服务里同时存在两条判定路线：一条是直接用 SQL（CTE）在业务库上算，另一条是交给 Permify 这类授权服务判定。两者不是替代关系，差别在于「授权关系是不是一等公民」。

Permify 走的是 Google Zanzibar 那套关系型授权（ReBAC）思路：实体、关系、权限用专门的 schema 语言建模，授权数据以关系元组（`document:2#owner@user:1`）的形式存进独立数据库（PostgreSQL），对外提供 Check、BulkCheck、LookupEntity、Expand 等接口，判断结果带 snap token 保证读到的是同一份数据快照。优势是模型集中、可审计、能表达跨实体的复杂关系；代价是要额外部署服务、权限数据要同步过去、每次判定多一跳 RPC。

CTE 路线则相反：权限关系本来就是业务表里的几列（角色表、用户角色表、角色权限表），不引入同步，不引入新的一致性问题，业务写入和权限读取在同一个事务里，延迟也是一次查询的量级。代价是权限语义散落在 SQL 里，模型变更要改代码，复杂规则难表达。

### 两条路线各自适合什么

| 维度 | CTE 路线 | Permify 路线 |
|------|---------|--------------|
| 数据位置 | 业务库原表 | 独立授权库里的关系元组 |
| 建模方式 | 表结构 + SQL | schema DSL（实体 / 关系 / 权限 / 属性） |
| 判定入口 | 业务 SQL 内联 | Check、BulkCheck、LookupEntity、Expand |
| 一致性 | 与业务数据同事务 | snap token 快照，写入需同步 |
| 表达力 | 固定层级的关系表 | ReBAC、RBAC、ABAC 统一建模 |
| 审计 | 需要自己补日志 | 决策日志与 schema 版本自带 |
| 运维成本 | 无额外组件，改 SQL 即生效 | 部署 + 数据同步 + schema 版本管理 |

落到具体场景：

- **功能点与菜单权限**（前端菜单、后端接口开关）：角色层级固定、层级浅、权限码数量有限、和业务数据强耦合，用 CTE 最省事。
- **角色继承展开**：角色表带 `parent_id`，用户的权限 = 直接角色 + 所有祖先角色的并集，典型递归 CTE。
- **资源实例级授权**（某份文档、某个项目谁能看）：关系维度多（owner、member、父级组织、临时授权），还有撤销、过期这类动态变化，交给 Permify 判定更合适。
- **反向集合查询**（列出某人能访问的全部资源）：如果权限关系在业务库且层级浅，CTE 一次查完；如果关系复杂，Permify 的 LookupEntity 更稳。
- **需要和业务写入同事务的判定**：只能走 CTE，跨服务调用没法进业务事务。

### 角色继承展开的递归写法

```sql
WITH RECURSIVE role_chain AS (
    -- 锚点：用户直接持有的角色
    SELECT r.id, r.parent_id, 1 AS depth
    FROM user_roles ur
    JOIN roles r ON r.id = ur.role_id
    WHERE ur.user_id = 1001

    UNION ALL

    -- 递归：向上继承父角色
    SELECT p.id, p.parent_id, rc.depth + 1
    FROM roles p
    JOIN role_chain rc ON p.id = rc.parent_id
    WHERE rc.depth < 10
)
SELECT DISTINCT p.code
FROM role_chain rc
JOIN role_permissions rp ON rp.role_id = rc.id
JOIN permissions p ON p.id = rp.permission_id;
```

注意这里的三处设计：`depth < 10` 是显式深度兜底，不依赖 `cte_max_recursion_depth`；最外层用 `DISTINCT` 去重，因为同一个权限码可能挂在多个角色上；`roles.parent_id` 必须有索引。

### 非递归的菜单权限聚合

层级只有一层时，递归是多余的，普通 CTE 更直接：

```sql
WITH granted AS (
    SELECT rp.permission_id
    FROM user_roles ur
    JOIN role_permissions rp ON rp.role_id = ur.role_id
    WHERE ur.user_id = 1001
)
SELECT m.id, m.name, m.path
FROM menus m
JOIN granted g ON g.permission_id = m.permission_id
WHERE m.status = 1
ORDER BY m.sort;
```

### 路由怎么定

```mermaid
graph TD
    A[权限判定请求] --> B{单点判断还是集合查询?}
    B -->|能否访问某个资源| C{授权关系存在哪?}
    B -->|列出可访问的资源| D{需要与业务写入同事务?}
    C -->|已同步为关系元组| E[Permify Check]
    C -->|只在业务库| F{规则复杂度?}
    F -->|固定层级 / 角色继承| G[CTE 递归展开]
    F -->|跨实体关系 + 属性条件| H[同步为元组后走 Check]
    D -->|是| G
    D -->|否| I[Permify LookupEntity]

    style G fill:#c6f6d5,stroke:#2f855a
    style E fill:#e9d8fd,stroke:#6b46c1
    style I fill:#e9d8fd,stroke:#6b46c1
    style H fill:#fed7d7,stroke:#c53030
```

工程上有几条经验值得固定成团队约定：

- **判定入口要收敛**。不要在业务代码里到处手写权限 SQL，收进权限服务统一暴露「查权限码集合」和「判单点」两个接口，内部决定走哪条路线，调用方不感知。
- **高频判定的结果要缓存**。无论哪条路线，权限判定都是读多写少，缓存 key 带上权限版本号或 snap token，角色变更时主动失效。
- **同步链路要能补偿**。走 Permify 的那部分，业务写入和元组写入不是同一个事务，需要重试或对账，否则会出现「权限已授予但元组没写进去」的窗口。
- **别让 CTE 承担复杂策略**。时间窗、IP 段、余额这类条件判断一旦写进 SQL 就难以审计和灰度，这类规则更适合交给授权服务的属性模型。

## 写在最后

CTE 的价值可以压成一句话：它让一条 SQL 有结构，让层级数据可以用一条 SQL 遍历。前者是可维护性，后者是能力边界——递归查询在没有 CTE 的年代要在应用层循环查库，写出来既慢又难懂。

它不保证性能，递归 CTE 更是恒定物化、层级越深越贵，用之前先确认连接列有索引、终止条件写得出来、中间结果量级可控。

在权限服务里，CTE 和 Permify 分工的实质是「授权关系是业务表的附属列，还是需要独立建模的一等公民」。前者留在 SQL 里最省事，后者交给专门的授权服务才管得住。划分清楚这条线，比在两边都用一半要重要。
