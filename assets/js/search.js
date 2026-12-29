const input = document.querySelector('[data-search-client]');
const output = document.getElementById('search-results');
const status = document.getElementById('search-status');
const facetBox = document.getElementById('search-facets');

// 分类 slug → 中文显示名，由 search.html 模板从 site.Taxonomies 注入
let categoryNames = {};
try {
  categoryNames = JSON.parse(document.getElementById('search-category-names')?.textContent || '{}');
} catch {
  // 映射缺失时退回显示 slug，不影响搜索本身
}
const categoryName = (slug) => categoryNames[slug] || slug;

// 中文常用词常只有一两个字，技术站还要能搜 Go / JS 这类短词，所以最小长度取 1。
// 用 [...query].length 按 Unicode 码点计数，避免 emoji 被算成两个字符。
const MIN_QUERY_LENGTH = 1;
const DEBOUNCE_MS = 150;
const LIMIT = 20;
// 每篇文章最多列出几个命中小节（按相关度排序），避免长文章刷屏
const MAX_HITS_PER_PAGE = 3;

// 中文没有空格分词，短查询（如「Go」）会命中大量含该词的正文。
// 用 groupByPage 按文章聚合：结果按文章去重，文章内再列命中小节，比平铺所有小节有用得多。
if (input && output) {
  let clientPromise;
  let timer;
  let seq = 0;
  let activeCategory = '';

  const getClient = () => {
    if (!clientPromise) {
      clientPromise = import(input.dataset.searchClient).then(async ({ createSearch }) => {
        const client = createSearch();
        await client.init();
        return client;
      });
    }
    return clientPromise;
  };

  const setStatus = (text) => {
    if (status) status.textContent = text;
  };

  const renderFacets = (facets) => {
    if (!facetBox) return;
    facetBox.replaceChildren();
    const counts = facets?.categories;
    if (!counts || Object.keys(counts).length < 2) return;

    const label = document.createElement('span');
    label.className = 'search-facet-label';
    label.textContent = '分类';
    facetBox.append(label);

    const all = document.createElement('button');
    all.type = 'button';
    all.className = 'search-facet' + (activeCategory ? '' : ' is-active');
    all.textContent = '全部';
    all.addEventListener('click', () => {
      activeCategory = '';
      run();
    });
    facetBox.append(all);

    for (const [name, count] of Object.entries(counts).sort((a, b) => b[1] - a[1])) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'search-facet' + (activeCategory === name ? ' is-active' : '');
      btn.textContent = `${categoryName(name)} (${count})`;
      btn.addEventListener('click', () => {
        activeCategory = name;
        run();
      });
      facetBox.append(btn);
    }
  };

  // 小节命中：标题 + 面包屑 + 摘要
  const renderHit = (hit) => {
    const li = document.createElement('li');
    li.className = 'search-hit';

    const a = document.createElement('a');
    a.className = 'search-hit-title';
    a.href = hit.url;
    a.textContent = hit.title || hit.pageCrumbs?.at(-1) || hit.url;
    li.append(a);

    const local = hit.localCrumbs?.length ? hit.localCrumbs.join(' › ') : '';
    if (local && local !== a.textContent) {
      const p = document.createElement('p');
      p.className = 'search-hit-crumbs';
      p.textContent = local;
      li.append(p);
    }

    if (hit.snippet) {
      const p = document.createElement('p');
      p.className = 'search-hit-snippet';
      p.textContent = hit.snippet;
      li.append(p);
    }

    return li;
  };

  const render = (query, total, groups) => {
    output.replaceChildren();
    if (!query) {
      setStatus('');
      renderFacets(null);
      return;
    }

    setStatus(total ? `「${query}」找到 ${total} 篇文章` : `没有找到「${query}」`);
    if (!groups.length) return;

    const list = document.createElement('ul');
    list.className = 'search-list';

    for (const g of groups) {
      const li = document.createElement('li');
      li.className = 'search-item';

      // 文章标题：链到文章本身（不是第一个命中小节），小节链接放在下面
      const pageTitle = g.hierarchy?.at(-1) || g.hits?.[0]?.title || g.url;
      const a = document.createElement('a');
      a.className = 'search-item-title';
      a.href = g.hits?.[0]?.pageUrl || g.url;
      a.textContent = pageTitle;
      li.append(a);

      const cats = (g.facets?.categories || []).map(categoryName);
      if (cats.length) {
        const p = document.createElement('p');
        p.className = 'search-item-crumbs';
        p.textContent = cats.join(' · ');
        li.append(p);
      }

      // 只列带锚点的小节命中；页面级命中（anchor 为空）已经由文章标题体现
      const sectionHits = (g.hits || []).filter((h) => h.anchor);
      if (sectionHits.length) {
        const sub = document.createElement('ul');
        sub.className = 'search-hits';
        for (const hit of sectionHits.slice(0, MAX_HITS_PER_PAGE)) sub.append(renderHit(hit));
        li.append(sub);

        const rest = sectionHits.length - MAX_HITS_PER_PAGE;
        if (rest > 0) {
          const more = document.createElement('p');
          more.className = 'search-hits-more';
          more.textContent = `… 另有 ${rest} 个小节命中`;
          li.append(more);
        }
      }

      list.append(li);
    }

    output.append(list);
  };

  const run = async () => {
    const query = input.value.trim();
    const current = ++seq;

    if ([...query].length < MIN_QUERY_LENGTH) {
      render('', 0, []);
      return;
    }

    try {
      const client = await getClient();
      const options = { limit: LIMIT, groupByPage: true };
      if (activeCategory) options.filters = { categories: activeCategory };
      const { total, results, facets } = await client.search(query, options);
      if (current !== seq) return; // 有更新的查询已完成，丢弃这次结果
      render(query, total, results);
      renderFacets(facets);
    } catch (err) {
      console.error(err);
      if (current === seq) setStatus('搜索失败，请查看控制台。');
    }
  };

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(run, DEBOUNCE_MS);
  });

  // 导航栏搜索框用 GET 跳到 /search/?q=xxx，这里把 q 填回输入框并立即搜索
  const q = new URLSearchParams(window.location.search).get('q');
  if (q) {
    input.value = q;
    run();
  }
}
