// 胶片机械快门交互演示
//
// 模型：纵走式焦平面快门，画幅高度按 24mm 计，帘幕匀速自上而下运动。
//   前帘边缘  y1(t) = v · t              t ≥ 0
//   后帘边缘  y2(t) = v · (t − tE)        t ≥ tE
//   v  = H / T   （T = 帘幕走完画幅的时间，机身结构决定，改不了）
//   tE = 快门速度（每点曝光时长）
// 于是 y 处的曝光窗口是 [ y/v , tE + y/v ]，时长恒为 tE；
// 缝隙宽度 = v · tE = H · tE / T，tE ≥ T 时等于整幅（全开）。
//
// 画布上不做拖拽，时间用滑块控制，所以纵向滑动一律放行给文章页滚动。

const H = 24; // 画幅高度 mm
const SLOW = 250; // 慢放倍率：屏幕 1 秒 = 真实 1/SLOW 秒

const SPEEDS = [
  { label: '1/60', ms: 1000 / 60 },
  { label: '1/125', ms: 8 },
  { label: '1/250', ms: 4 },
  { label: '1/500', ms: 2 },
  { label: '1/1000', ms: 1 },
  { label: '1/4000', ms: 0.25 },
];

const TRAVELS = [
  { label: '4ms 金属帘', ms: 4, sync: '1/250' },
  { label: '16ms 布帘', ms: 16, sync: '1/60' },
];

const COL = {
  text: '#e8eaed',
  dim: '#9aa0a6',
  faint: '#6b7280',
  border: '#2c313d',
  grid: '#222733',
  film: '#1a1d25',
  exposed: '#f2ead8',
  front: '#7fb3d5',
  frontBody: '#283646',
  rear: '#f6ad55',
  rearBody: '#3a3028',
  good: '#68d391',
  bad: '#fc8181',
};

const FONT = '11px ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace';
const FONT_SANS = '11px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';

const state = {
  speedIdx: 3, // 默认 1/500：缝隙明显，又不至于窄到看不见
  travelIdx: 0,
  t: 0, // 当前时刻（ms，真实时间）
  probe: 12, // 探针位置 mm
  playing: false,
};

// ---------- 派生量 ----------

function derive() {
  const tE = SPEEDS[state.speedIdx].ms;
  const T = TRAVELS[state.travelIdx].ms;
  const v = H / T;
  return { tE, T, v, D: tE + T, slit: Math.min(H, v * tE), full: tE >= T - 1e-9 };
}

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

function fmtMs(x) {
  if (x >= 10) return String(+x.toFixed(1));
  return String(+x.toFixed(2));
}

function fmtMm(x) {
  return String(+x.toFixed(1));
}

// ---------- 画布基础 ----------

function setupCanvas(cv) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  if (w === 0 || h === 0) return null;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function mixColor(a, b, k) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((x, i) => Math.round(x + (pb[i] - x) * k));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

// ---------- 左：画幅窗口 ----------

function drawShutter(cv) {
  const s = setupCanvas(cv);
  if (!s) return;
  const { ctx, w, h } = s;
  const { tE, v, slit } = derive();
  const t = state.t;

  ctx.font = FONT_SANS;
  ctx.fillStyle = COL.dim;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('从镜头方向看画幅窗口', 10, 8);

  // 画幅 3:2，纵走式帘幕扫的是 24mm 的高度
  const top = 26;
  const availW = w - 20;
  const availH = h - top - 12;
  const gw = Math.max(40, Math.min(availW, availH * 1.5));
  const gh = gw / 1.5;
  const gx = (w - gw) / 2;
  const gy = top + (availH - gh) / 2;
  const yToPx = (mm) => gy + (mm / H) * gh;

  const y1 = clamp(v * t, 0, H); // 前帘边缘：其下方仍被前帘遮住
  const y2 = clamp(v * (t - tE), 0, H); // 后帘边缘：其上方已被后帘遮住

  // 胶片：累积曝光量是 y 的分段线性函数，用渐变一次画完
  ctx.save();
  ctx.beginPath();
  ctx.rect(gx, gy, gw, gh);
  ctx.clip();

  ctx.fillStyle = COL.film;
  ctx.fillRect(gx, gy, gw, gh);

  const bright = (mm) => clamp((t - mm / v) / tE, 0, 1);
  const grad = ctx.createLinearGradient(0, gy, 0, gy + gh);
  const stops = [0, clamp((t - tE) * v, 0, H), clamp(t * v, 0, H), H];
  let last = -1;
  for (const mm of stops) {
    if (mm <= last) continue;
    last = mm;
    grad.addColorStop(mm / H, mixColor(COL.film, COL.exposed, bright(mm)));
  }
  ctx.fillStyle = grad;
  ctx.fillRect(gx, gy, gw, gh);

  // 帘幕：前帘占 [y1, H]，后帘占 [0, y2]
  const drawCurtain = (mmFrom, mmTo, body, accent, label) => {
    const a = yToPx(mmFrom);
    const b = yToPx(mmTo);
    if (b - a < 0.5) return;
    // 帘幕略微透明：示意上让被遮住的胶片仍能看出已曝光到哪一步
    ctx.globalAlpha = 0.78;
    ctx.fillStyle = body;
    ctx.fillRect(gx, a, gw, b - a);
    ctx.globalAlpha = 1;
    // 叶片纹理
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    for (let y = a + 6; y < b - 1; y += 7) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx + gw, y);
      ctx.stroke();
    }
    // 运动边缘用标识色加亮
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    const edge = mmFrom === 0 ? b : a;
    ctx.beginPath();
    ctx.moveTo(gx, edge);
    ctx.lineTo(gx + gw, edge);
    ctx.stroke();

    if (b - a > 16) {
      ctx.font = FONT_SANS;
      ctx.fillStyle = accent;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, gx + gw / 2, (a + b) / 2);
    }
  };

  drawCurtain(y1, H, COL.frontBody, COL.front, '前帘');
  drawCurtain(0, y2, COL.rearBody, COL.rear, '后帘');

  // 探针行
  const py = yToPx(state.probe);
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = 'rgba(232,234,237,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(gx, py);
  ctx.lineTo(gx + gw, py);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 画幅边框
  ctx.strokeStyle = COL.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1);

  // 缝隙标注：只有缝隙开着才画
  const open = y1 - y2;
  if (open > 0.6) {
    const bx = gx + gw + 6;
    const a = yToPx(y2);
    const b = yToPx(y1);
    ctx.strokeStyle = COL.exposed;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(bx, a);
    ctx.lineTo(bx + 4, a);
    ctx.lineTo(bx + 4, b);
    ctx.lineTo(bx, b);
    ctx.stroke();
    if (b - a > 12) {
      ctx.font = FONT;
      ctx.fillStyle = COL.exposed;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const txt = `${fmtMm(Math.min(open, slit))}mm`;
      if (bx + 8 + ctx.measureText(txt).width < w) ctx.fillText(txt, bx + 8, (a + b) / 2);
    }
  }
}

// ---------- 右：时间–位置图 ----------

function niceStep(span, target) {
  const raw = span / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * mag;
}

function drawTiming(cv) {
  const s = setupCanvas(cv);
  if (!s) return;
  const { ctx, w, h } = s;
  const { tE, T, D, full } = derive();
  const t = state.t;

  ctx.font = FONT_SANS;
  ctx.fillStyle = COL.dim;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText('时间–位置图：两线之间就是曝光窗口', 10, 8);

  const L = 34;
  const R = 12;
  const Tp = 28;
  const B = 26;
  const pw = w - L - R;
  const ph = h - Tp - B;
  if (pw < 40 || ph < 30) return;

  const xOf = (ms) => L + (ms / D) * pw;
  const yOf = (mm) => Tp + (mm / H) * ph;

  // 网格与刻度
  ctx.strokeStyle = COL.grid;
  ctx.lineWidth = 1;
  ctx.font = FONT;
  ctx.fillStyle = COL.faint;

  for (let mm = 0; mm <= H; mm += 6) {
    const y = Math.round(yOf(mm)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(L, y);
    ctx.lineTo(L + pw, y);
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(mm === H ? '24mm' : String(mm), L - 6, y);
  }

  const step = niceStep(D, 5);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let ms = 0; ms <= D + 1e-9; ms += step) {
    const x = Math.round(xOf(ms)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, Tp);
    ctx.lineTo(x, Tp + ph);
    ctx.stroke();
    ctx.fillText(fmtMs(ms) + (ms === 0 ? '' : 'ms'), x, Tp + ph + 6);
  }

  // 曝光窗口：两条平行线之间的平行四边形
  const winPath = () => {
    ctx.beginPath();
    ctx.moveTo(xOf(0), yOf(0));
    ctx.lineTo(xOf(T), yOf(H));
    ctx.lineTo(xOf(T + tE), yOf(H));
    ctx.lineTo(xOf(tE), yOf(0));
    ctx.closePath();
  };

  winPath();
  ctx.fillStyle = 'rgba(242,234,216,0.14)';
  ctx.fill();

  // 已扫过的部分加重
  ctx.save();
  ctx.beginPath();
  ctx.rect(L, Tp, xOf(Math.min(t, D)) - L, ph);
  ctx.clip();
  winPath();
  ctx.fillStyle = 'rgba(242,234,216,0.30)';
  ctx.fill();
  ctx.restore();

  // 全开段：前帘已到位、后帘还没启动
  if (full) {
    const xa = xOf(T);
    const xb = xOf(tE);
    ctx.save();
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = COL.good;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(xa + 0.5, Tp);
    ctx.lineTo(xa + 0.5, Tp + ph);
    ctx.moveTo(xb + 0.5, Tp);
    ctx.lineTo(xb + 0.5, Tp + ph);
    ctx.stroke();
    ctx.restore();
    ctx.font = FONT_SANS;
    ctx.fillStyle = COL.good;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    if (xb - xa > 26) ctx.fillText('全开', (xa + xb) / 2, Tp + 5);
  }

  // 前帘线 / 后帘线
  const line = (t0, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(xOf(t0), yOf(0));
    ctx.lineTo(xOf(t0 + T), yOf(H));
    ctx.stroke();
  };
  line(0, COL.front);
  line(tE, COL.rear);

  // 探针行：这一行的曝光窗口
  const py = yOf(state.probe);
  const tA = state.probe / (H / T);
  const tB = tA + tE;
  ctx.save();
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = 'rgba(232,234,237,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(L, py);
  ctx.lineTo(L + pw, py);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = COL.exposed;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(xOf(tA), py);
  ctx.lineTo(xOf(tB), py);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.fillStyle = COL.exposed;
  for (const tt of [tA, tB]) {
    ctx.beginPath();
    ctx.arc(xOf(tt), py, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // 当前时刻
  const cx = xOf(Math.min(t, D));
  ctx.strokeStyle = COL.text;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(Math.round(cx) + 0.5, Tp - 4);
  ctx.lineTo(Math.round(cx) + 0.5, Tp + ph);
  ctx.stroke();

  // 边框
  ctx.strokeStyle = COL.border;
  ctx.strokeRect(L + 0.5, Tp + 0.5, pw - 1, ph - 1);
}

// ---------- 面板文字 ----------

function updatePanel() {
  const { tE, T, D, slit, full } = derive();
  const sp = SPEEDS[state.speedIdx];
  const tr = TRAVELS[state.travelIdx];

  document.getElementById('stat-exp').textContent = `${fmtMs(tE)}ms`;
  document.getElementById('stat-gap').textContent = full ? '全开' : `${fmtMm(slit)}mm`;
  document.getElementById('stat-total').textContent = `${fmtMs(D)}ms`;
  document.getElementById('hint').textContent =
    `慢放 ×${SLOW} · 帘幕速度恒定，只改缝隙宽度`;

  document.getElementById('scrub').value = String(Math.round((state.t / D) * 1000));
  document.getElementById('scrub-val').textContent = `${fmtMs(state.t)}ms`;
  document.getElementById('probe-val').textContent = `${fmtMm(state.probe)}mm`;

  const tA = state.probe / (H / T);
  document.getElementById('probe-note').textContent =
    `距顶部 ${fmtMm(state.probe)}mm 那一行：${fmtMs(tA)}ms 开始受光，${fmtMs(tA + tE)}ms 被后帘遮住，曝光 ${fmtMs(tE)}ms。`;

  const el = document.getElementById('explain');
  if (full) {
    el.innerHTML =
      `前帘走完整个画幅之后，后帘才启动，缝隙宽度等于画幅高度 24mm，` +
      `<b>整个画幅在同一段时间里见光</b>。闪光灯一次闪光能照亮整幅画面，` +
      `<span class="good">可以闪光同步</span>。这台机身的同步上限就是 ${tr.sync}——` +
      `快门再快，帘幕也跑不快。`;
  } else {
    el.innerHTML =
      `后帘在前帘还没走完时就启动，两帘之间只剩 <span class="w">${fmtMm(slit)}mm</span> 的缝隙扫过画幅。` +
      `每个位置仍然只曝光 <span class="w">${fmtMs(tE)}ms</span>，但顶部比底部早 ` +
      `<span class="w">${fmtMs(T)}ms</span> 结束。闪光灯只亮一瞬，只能照亮缝隙那一条，` +
      `<span class="bad">无法闪光同步</span>。`;
  }

  document.getElementById('btn-play').textContent = state.playing
    ? '暂停'
    : state.t >= D - 1e-9
      ? '再放一次'
      : '释放快门';

  for (const b of document.querySelectorAll('#speeds .ix-step')) {
    b.classList.toggle('is-active', Number(b.dataset.i) === state.speedIdx);
    b.setAttribute('aria-pressed', String(Number(b.dataset.i) === state.speedIdx));
  }
  for (const b of document.querySelectorAll('#travels .ix-step')) {
    b.classList.toggle('is-active', Number(b.dataset.i) === state.travelIdx);
    b.setAttribute('aria-pressed', String(Number(b.dataset.i) === state.travelIdx));
  }

  // 只读调试句柄，供自动化校验读取内部状态
  window.__shutterDemo = {
    speed: sp.label,
    travel: tr.ms,
    t: state.t,
    tE,
    T,
    D,
    slit,
    full,
    probe: state.probe,
    playing: state.playing,
  };
}

// ---------- 渲染循环 ----------

const cvShutter = document.getElementById('cv-shutter');
const cvTiming = document.getElementById('cv-timing');
let dirty = true;
let visible = true;
let lastNow = 0;

function render() {
  drawShutter(cvShutter);
  drawTiming(cvTiming);
  updatePanel();
  dirty = false;
}

function tick(now) {
  const dt = Math.min(64, now - lastNow);
  lastNow = now;

  if (state.playing && visible) {
    const { D } = derive();
    state.t += dt / SLOW;
    if (state.t >= D) {
      state.t = D;
      state.playing = false;
    }
    dirty = true;
  }

  if (dirty && visible) render();
  requestAnimationFrame(tick);
}

// ---------- 控件 ----------

function buildSteps(hostId, items, onPick) {
  const host = document.getElementById(hostId);
  items.forEach((it, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ix-step';
    b.dataset.i = String(i);
    b.textContent = it.label;
    b.addEventListener('click', () => onPick(i));
    host.appendChild(b);
  });
}

buildSteps('speeds', SPEEDS, (i) => {
  state.speedIdx = i;
  state.t = 0;
  state.playing = false;
  dirty = true;
});

buildSteps('travels', TRAVELS, (i) => {
  state.travelIdx = i;
  state.t = 0;
  state.playing = false;
  dirty = true;
});

document.getElementById('btn-play').addEventListener('click', () => {
  const { D } = derive();
  if (!state.playing && state.t >= D - 1e-9) state.t = 0;
  state.playing = !state.playing;
  dirty = true;
});

document.getElementById('btn-reset').addEventListener('click', () => {
  state.t = 0;
  state.playing = false;
  dirty = true;
});

document.getElementById('scrub').addEventListener('input', (e) => {
  const { D } = derive();
  state.playing = false;
  state.t = (Number(e.target.value) / 1000) * D;
  dirty = true;
});

document.getElementById('probe').addEventListener('input', (e) => {
  state.probe = Number(e.target.value);
  dirty = true;
});

// 嵌入模式：文章正文里已有标题，iframe 内不再重复
if (new URLSearchParams(location.search).has('embed')) {
  document.documentElement.classList.add('ix-embed');
}

// 尺寸变化重画
const ro = new ResizeObserver(() => {
  dirty = true;
});
ro.observe(cvShutter);
ro.observe(cvTiming);

// 不在视口内就停帧（iframe 懒加载时省电）
const io = new IntersectionObserver(
  (entries) => {
    visible = entries.some((e) => e.isIntersecting);
    if (visible) dirty = true;
  },
  { threshold: 0.01 },
);
io.observe(document.getElementById('stage'));

requestAnimationFrame((now) => {
  lastNow = now;
  render();
  requestAnimationFrame(tick);
});
