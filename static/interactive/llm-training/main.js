// 大模型训练过程交互演示（static/interactive/llm-training/main.js）
// 3D 网络、权重连线、概率条、信号脉冲全部读 model.js 的真实参数，
// 面板上的 Loss / 准确率 / 生成结果也是真实计算结果。

import { createStage, THREE } from '../lib/core/stage.js';
import { VOCAB, CTX, HIDDEN, PREFIXES, buildDataset, createModel } from './model.js';

const $ = (id) => document.getElementById(id);
const V = VOCAB.length;
const H = HIDDEN;
const END_ID = VOCAB.indexOf('。');

const dataset = buildDataset();
const model = createModel();
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- 状态 ----------

const state = {
  running: false,
  step: 0,
  loss: null,
  accuracy: null,
  history: [],
  lr: 0.05,
  stepsPerFrame: 1,
  sampleIndex: 0,
  sampleTimer: 0,
  view: null, // { ctx, target, probs, a, h, source }
  walk: 3,
  walkPhase: 'idle', // 'idle' | 'forward' | 'backward'
  oneshot: -1, // 单步更新时播放一次完整的前向 + 反向
  phaseT: 0,
  selected: null,
  gen: { prefix: 0, tokens: [], sample: false, timer: null },
  resetCount: 0,
  wMax: 1,
  aMax: 1,
  frame: 0,
};

const STEPS = [
  {
    title: '网络结构',
    html: () =>
      '<strong>三层结构</strong>：左边 4 个节点是上下文 token（这里是「北京 是 中国 的」），中间 12 个神经元是隐藏层，右边 10 个是词表里的 token。节点之间的连线就是模型的全部参数——训练做的事，就是不断改这些连线。',
    apply() {
      pauseTraining();
      state.walkPhase = 'idle';
    },
  },
  {
    title: '前向预测',
    html: () =>
      '<strong>预测下一个 token</strong>：信号从左往右流一遍，每个输出 token 得到一个分数，softmax 把分数变成概率分布。刚初始化的参数是随机的，所以概率接近均匀分布——它在瞎猜。',
    apply() {
      pauseTraining();
      state.walkPhase = 'forward';
      setViewFromSample(state.sampleIndex);
    },
  },
  {
    title: '计算误差',
    html: () => {
      const view = state.view;
      const p = view.probs[view.target];
      const loss = model.crossEntropy(view.probs, view.target);
      return (
        `<strong>误差从哪来</strong>：原文里「${view.ctx.map((id) => VOCAB[id]).join(' ')}」后面就是「${VOCAB[view.target]}」，所以目标是「${VOCAB[view.target]}」，不需要人工标注。<br>` +
        `损失 = −ln(目标 token 的概率) = −ln(<span class="num">${p.toFixed(3)}</span>) = <span class="num">${loss.toFixed(3)}</span>。概率越低，损失越大。`
      );
    },
    apply() {
      pauseTraining();
      state.walkPhase = 'idle';
    },
  },
  {
    title: '反向传播',
    html: () =>
      `<strong>梯度下降</strong>：误差从右往左传回去，算出每条连线该往哪个方向、改多少（梯度），然后每个参数减去「学习率 × 梯度」。重复几千次，概率分布就被推到目标 token 上。<br>当前学习率 <span class="num">${state.lr.toFixed(2)}</span>；调到 2 以上可以看到参数来回震荡、Loss 不降反升。`,
    apply() {
      startTraining();
    },
  },
  {
    title: '生成回答',
    html: () =>
      '<strong>自回归生成</strong>：把上文交给训练好的模型，预测下一个 token；把这个 token 接到末尾，再预测下一个，如此循环。默认取概率最高的那个；打开「按概率采样」会按概率抽样，同一句上文可能生成不同结果。',
    apply() {
      pauseTraining();
      state.walkPhase = 'forward';
      clearGenerated();
      autoGenerate();
    },
  },
];

// ---------- 3D 舞台 ----------

// 嵌入模式（?embed=1，由 layouts/shortcodes/interactive.html 追加）：
// 页面活在文章的 iframe 里，滚轮和纵向触摸属于文章滚动，不能被画布吃掉，
// 所以关掉滚轮缩放、把画布 touch-action 放行纵向滑动（横向仍可拖拽旋转）。
const EMBED = new URLSearchParams(window.location.search).get('embed') === '1';
if (EMBED) document.documentElement.classList.add('ix-embed');

let stage;
try {
  stage = createStage({
    canvas: $('canvas'),
    container: $('stage'),
    overlay: $('overlay'),
    fov: 36,
    cameraPosition: [1.2, 1.2, 30],
    minDistance: 8,
    maxDistance: 70,
  });
  if (EMBED) {
    stage.controls.enableZoom = false;
    $('canvas').style.touchAction = 'pan-y';
  }
} catch (err) {
  const tip = document.createElement('div');
  tip.className = 'ix-fallback';
  tip.textContent = '当前浏览器或设备无法创建 WebGL 上下文，三维画面不可用。右侧面板里的训练、Loss 与生成仍然可以正常使用。';
  $('stage').appendChild(tip);
  $('canvas').style.display = 'none';
}

const X_IN = -6.4;
const X_HID = -0.4;
const X_OUT = 4.4;
const BAR_X = 5.0;
const BAR_MAX = 2.9;
const BAR_H = 0.26;
const NODE_R = 0.27;
const LABEL_GAP = 0.72;

const inY = (i) => ((CTX - 1) / 2 - i) * 1.7; // 第 1 个 token 在最上面，自上而下读
const hidY = (j) => (j - (H - 1) / 2) * 0.6;
const outY = (v) => (v - (V - 1) / 2) * 0.72;
const zArc = (t) => -0.45 * Math.sin(Math.PI * t);

const inPos = [];
const hidPos = [];
const outPos = [];
for (let i = 0; i < CTX; i++) inPos.push(new THREE.Vector3(X_IN, inY(i), zArc(i / (CTX - 1))));
for (let j = 0; j < H; j++) hidPos.push(new THREE.Vector3(X_HID, hidY(j), zArc(j / (H - 1))));
for (let v = 0; v < V; v++) outPos.push(new THREE.Vector3(X_OUT, outY(v), zArc(v / (V - 1))));

const links1 = []; // 输入 → 隐藏
const links2 = []; // 隐藏 → 输出
for (let i = 0; i < CTX; i++) {
  for (let j = 0; j < H; j++) links1.push({ from: inPos[i], to: hidPos[j], src: i, dst: j });
}
for (let j = 0; j < H; j++) {
  for (let v = 0; v < V; v++) links2.push({ from: hidPos[j], to: outPos[v], src: j, dst: v });
}

const COLORS = {
  dim: new THREE.Color(0x232836),
  pos: new THREE.Color(0x7fb3d5),
  neg: new THREE.Color(0xfc8181),
  warm: new THREE.Color(0xf6ad55),
  good: new THREE.Color(0x68d391),
  blue: new THREE.Color(0x7fb3d5),
  barIdle: new THREE.Color(0x3d4a5c),
  forward: new THREE.Color(0x9ae6ff),
  backward: new THREE.Color(0xff8a8a),
};

const dummy = new THREE.Object3D();
const UP = new THREE.Vector3(0, 1, 0);
const dirVec = new THREE.Vector3();
const tmpColor = new THREE.Color();
const tmpVec = new THREE.Vector3();

let inNodes;
let hidNodes;
let outNodes;
let bars;
let mesh1;
let mesh2;
let pulses;
let inLabels = [];
let outLabels = [];
let layerTitles = [];
const displayProbs = new Float64Array(V).fill(1 / V);
const displayAct = new Float64Array(H);

if (stage) {
  const { scene, camera, controls } = stage;
  controls.target.set(1.1, 0, 0);

  scene.add(new THREE.AmbientLight(0xffffff, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(6, 10, 14);
  scene.add(key);

  const linkGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true);
  const linkMat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.1 });
  mesh1 = new THREE.InstancedMesh(linkGeo, linkMat, links1.length);
  mesh2 = new THREE.InstancedMesh(linkGeo, linkMat, links2.length);

  const nodeGeo = new THREE.SphereGeometry(1, 24, 16);
  const nodeMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.2 });
  inNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, CTX);
  hidNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, H);
  outNodes = new THREE.InstancedMesh(nodeGeo, nodeMat, V);

  const barGeo = new THREE.BoxGeometry(1, 1, 1);
  const barMat = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.1 });
  bars = new THREE.InstancedMesh(barGeo, barMat, V);

  const pulseGeo = new THREE.SphereGeometry(1, 12, 8);
  const pulseMat = new THREE.MeshBasicMaterial();
  pulses = new THREE.InstancedMesh(pulseGeo, pulseMat, links1.length + links2.length);

  [mesh1, mesh2, inNodes, hidNodes, outNodes, bars, pulses].forEach((mesh) => {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
  });

  // 标签：输入 token、输出 token + 概率、三层标题
  for (let i = 0; i < CTX; i++) {
    inLabels.push(stage.createLabel('', 'tok'));
  }
  for (let v = 0; v < V; v++) {
    outLabels.push(stage.createLabel('', 'tok'));
  }
  const titleY = 4.25;
  const TITLE_TEXTS = [
    ['输入：上下文 4 个 token', '输入'],
    ['隐藏层：12 个神经元（ReLU）', '隐藏层'],
    ['输出：词表 10 个 token 的概率', '输出'],
  ];
  const titleX = [X_IN - 0.2, X_HID, X_OUT + 1.4];
  layerTitles = TITLE_TEXTS.map((texts, index) => ({
    label: stage.createLabel(texts[0], 'layer-title'),
    x: titleX[index],
  }));
  layerTitles.forEach((item) => item.label.setPosition(item.x, titleY, 0));

  stage.onResize((w, h) => {
    // 窄屏用短标题，避免三层标题互相重叠
    const useShort = w < 700;
    layerTitles.forEach((item, index) => {
      item.label.setHTML(TITLE_TEXTS[index][useShort ? 1 : 0]);
      item.label.setPosition(useShort ? Math.max(item.x, X_IN + 0.4) : item.x, titleY, 0);
    });

    const aspect = w / h;
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const halfW = 10.4;
    const halfH = 4.9;
    const dist = Math.max(halfW / (Math.tan(vFov / 2) * aspect), halfH / Math.tan(vFov / 2)) * 1.02;
    dirVec.copy(camera.position).sub(controls.target).normalize();
    camera.position.copy(controls.target).addScaledVector(dirVec, dist);
    controls.minDistance = dist * 0.45;
    controls.maxDistance = dist * 2.2;
  });
}

// ---------- 视图同步 ----------

function setViewFromSample(index) {
  const sample = dataset[index];
  const out = model.forward(sample.ctx);
  state.view = {
    ctx: sample.ctx.slice(),
    target: sample.target,
    probs: out.probs,
    a: out.a,
    h: out.h,
    source: 'train',
  };
}

function setViewFromTokens(ctx, picked) {
  const out = model.forward(ctx);
  state.view = {
    ctx: ctx.slice(),
    target: picked,
    probs: out.probs,
    a: out.a,
    h: out.h,
    source: 'generate',
  };
}

function argmax(probs) {
  let best = 0;
  for (let v = 1; v < probs.length; v++) if (probs[v] > probs[best]) best = v;
  return best;
}

function pickToken(probs, sample) {
  if (!sample) return argmax(probs);
  let r = Math.random();
  let picked = probs.length - 1;
  for (let v = 0; v < probs.length; v++) {
    r -= probs[v];
    if (r <= 0) {
      picked = v;
      break;
    }
  }
  return picked;
}

// ---------- 训练控制 ----------

function startTraining() {
  state.running = true;
  state.walkPhase = 'idle';
  state.selected = null;
  if (state.view && state.view.source === 'generate') setViewFromSample(state.sampleIndex);
  renderControls();
}

function pauseTraining() {
  state.running = false;
  stopAutoGenerate();
  renderControls();
}

function trainSteps(count) {
  let result = null;
  for (let n = 0; n < count; n++) {
    result = model.trainBatch(dataset, state.lr);
    state.step += 1;
    state.loss = result.loss;
    state.accuracy = result.accuracy;
    state.history.push(result.loss);
  }
  if (state.history.length > 6000) state.history.splice(0, state.history.length - 6000);
  if (state.view && state.view.source === 'train') setViewFromSample(state.sampleIndex);
  return result;
}

function resetAll() {
  state.resetCount += 1;
  model.reset(20261204 + state.resetCount);
  state.step = 0;
  state.loss = null;
  state.accuracy = null;
  state.history = [];
  state.selected = null;
  clearGenerated();
  setViewFromSample(state.sampleIndex);
  renderControls();
  refreshPanel(true);
}

// ---------- 生成 ----------

function clearGenerated() {
  stopAutoGenerate();
  state.gen.tokens = [];
  if (state.view && state.view.source === 'generate') setViewFromSample(state.sampleIndex);
  renderGeneration();
}

function generateNext() {
  const ids = PREFIXES[state.gen.prefix].ids.concat(state.gen.tokens).slice(-CTX);
  const out = model.forward(ids);
  const picked = pickToken(out.probs, state.gen.sample);
  state.gen.tokens.push(picked);
  setViewFromTokens(ids, picked);
  renderGeneration();
  return picked;
}

function autoGenerate() {
  stopAutoGenerate();
  state.gen.tokens = [];
  const tick = () => {
    const picked = generateNext();
    if (picked === END_ID || state.gen.tokens.length >= 3) {
      state.gen.timer = null;
      renderGeneration();
      return;
    }
    state.gen.timer = setTimeout(tick, 650);
  };
  tick();
}

function stopAutoGenerate() {
  if (state.gen.timer) {
    clearTimeout(state.gen.timer);
    state.gen.timer = null;
  }
}

// ---------- 面板渲染 ----------

const top3Rows = [];

function buildPanel() {
  const stepsBox = $('steps');
  STEPS.forEach((stepItem, index) => {
    const btn = document.createElement('button');
    btn.className = 'ix-step';
    btn.type = 'button';
    btn.textContent = `${index + 1}. ${stepItem.title}`;
    btn.addEventListener('click', () => {
      state.walk = index;
      state.selected = null;
      stepItem.apply();
      renderControls();
      refreshPanel(true);
    });
    stepsBox.appendChild(btn);
  });

  const top3Box = $('top3');
  for (let n = 0; n < 3; n++) {
    const row = document.createElement('div');
    row.className = 'ix-bar-row';
    row.innerHTML = '<span></span><span class="ix-bar-track"><span class="ix-bar-fill"></span></span><span class="ix-bar-value"></span>';
    top3Box.appendChild(row);
    top3Rows.push({
      token: row.children[0],
      fill: row.querySelector('.ix-bar-fill'),
      value: row.children[2],
    });
  }

  const prefixBox = $('prefix-chips');
  PREFIXES.forEach((prefix, index) => {
    const btn = document.createElement('button');
    btn.className = 'ix-step';
    btn.type = 'button';
    btn.textContent = prefix.label;
    btn.addEventListener('click', () => {
      state.gen.prefix = index;
      clearGenerated();
    });
    prefixBox.appendChild(btn);
  });
}

function renderControls() {
  const runBtn = $('btn-run');
  runBtn.textContent = state.running ? '暂停训练' : '开始训练';
  $('btn-step').disabled = state.running;

  const stepButtons = $('steps').children;
  for (let i = 0; i < stepButtons.length; i++) {
    const active = i === state.walk && !state.selected;
    stepButtons[i].classList.toggle('is-active', active);
    stepButtons[i].setAttribute('aria-selected', active ? 'true' : 'false');
  }
  layerTitles.forEach((item) => item.label.el.classList.toggle('is-active', state.walk === 0 && !state.selected));

  const prefixButtons = $('prefix-chips').children;
  for (let i = 0; i < prefixButtons.length; i++) {
    prefixButtons[i].classList.toggle('is-active', i === state.gen.prefix);
  }
  $('btn-sample').setAttribute('aria-pressed', state.gen.sample ? 'true' : 'false');
}

function formatLoss(value) {
  if (value === null) return '–';
  if (value < 0.0001) return value.toExponential(1);
  if (value < 0.01) return value.toFixed(4);
  return value.toFixed(3);
}

function detailHtml(sel) {
  const view = state.view;
  const topIndices = (values, count) =>
    values
      .map((value, index) => ({ value, index }))
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value))
      .slice(0, count);

  if (sel.layer === 'in') {
    const tokenId = view.ctx[sel.index];
    const row = [];
    for (let j = 0; j < H; j++) row.push(model.W1[tokenId * H + j]);
    const top = topIndices(row, 3)
      .map((item) => `#${item.index + 1}（${item.value.toFixed(2)}）`)
      .join('、');
    return (
      `<strong>输入槽位 ${sel.index + 1}：「${VOCAB[tokenId]}」</strong><br>` +
      `one-hot 只点亮这一行权重，所以它连到隐藏层的 12 条线就是「${VOCAB[tokenId]}」这个词的向量。权重绝对值最大的三个神经元：${top}。`
    );
  }

  if (sel.layer === 'hid') {
    const j = sel.index;
    const activation = view.a[j];
    const row = [];
    for (let v = 0; v < V; v++) row.push(model.W2[j * V + v]);
    const top = topIndices(row, 3)
      .map((item) => `「${VOCAB[item.index]}」${item.value.toFixed(2)}`)
      .join('、');
    return (
      `<strong>隐藏神经元 #${j + 1}</strong><br>` +
      `偏置 ${model.b1[j].toFixed(2)}，当前激活值 ${activation.toFixed(2)}（${activation > 0 ? '已激活' : '被 ReLU 截断为 0'}）。它连向输出层最强的三条：${top}。`
    );
  }

  const v = sel.index;
  const contrib = [];
  for (let j = 0; j < H; j++) contrib.push(view.a[j] * model.W2[j * V + v]);
  const top = topIndices(contrib, 3)
    .map((item) => `#${item.index + 1}（${item.value.toFixed(2)}）`)
    .join('、');
  return (
    `<strong>输出 token「${VOCAB[v]}」</strong><br>` +
    `当前概率 ${(view.probs[v] * 100).toFixed(1)}%，偏置 ${model.b2[v].toFixed(2)}。当前这条样本里对它贡献最大的三个隐藏神经元：${top}。`
  );
}

function updateExplain() {
  const title = $('explain-title');
  const box = $('explain');
  if (state.selected) {
    title.textContent = '神经元详情（再点一次空白处返回讲解）';
    box.innerHTML = detailHtml(state.selected);
    return;
  }
  const stepItem = STEPS[state.walk];
  title.textContent = `讲解 ${state.walk + 1}/5 · ${stepItem.title}`;
  box.innerHTML = stepItem.html();
}

function renderSampleChips() {
  const view = state.view;
  const box = $('sample-chips');
  const parts = view.ctx.map((id) => `<span class="ix-chip">${VOCAB[id]}</span>`);
  const targetLabel = view.source === 'generate' ? '模型选出的' : '原文下一个';
  parts.push(`<span class="arrow">→</span>`);
  parts.push(`<span class="ix-chip is-target">${VOCAB[view.target]}</span>`);
  parts.push(`<span class="ix-note">（${targetLabel}）</span>`);
  box.innerHTML = parts.join('');
}

function renderGeneration() {
  const box = $('gen-output');
  const parts = PREFIXES[state.gen.prefix].ids.map((id) => `<span class="ix-chip">${VOCAB[id]}</span>`);
  state.gen.tokens.forEach((id) => {
    parts.push(`<span class="ix-chip is-pred">${VOCAB[id]}</span>`);
  });
  box.innerHTML = parts.join('');

  const notes = [];
  if (state.loss !== null && state.loss > 0.5) {
    notes.push('模型还没学会（Loss 仍高），生成结果多半是错的——先训练一会儿再看。');
  }
  if (state.gen.sample) notes.push('按概率抽样：同一句上文可能得到不同结果。');
  if (state.gen.tokens.length && state.gen.tokens[state.gen.tokens.length - 1] === END_ID) {
    notes.push('生成到句号就停止。');
  }
  $('gen-note').textContent = notes.join(' ');
}

function renderTop3() {
  const view = state.view;
  const ranked = [];
  for (let v = 0; v < V; v++) ranked.push({ v, p: view.probs[v] });
  ranked.sort((a, b) => b.p - a.p);
  const top = ranked[0].v;
  for (let n = 0; n < 3; n++) {
    const item = ranked[n];
    const row = top3Rows[n];
    row.token.textContent = VOCAB[item.v];
    row.fill.style.width = `${(item.p * 100).toFixed(1)}%`;
    row.fill.classList.toggle('is-top', item.v === top);
    row.fill.classList.toggle('is-wrong', item.v === top && item.v !== view.target);
    row.value.textContent = `${(item.p * 100).toFixed(1)}%`;
  }
}

function drawLoss() {
  const canvas = $('loss-canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cssW = canvas.clientWidth || 300;
  const cssH = canvas.clientHeight || 120;
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const padL = 44;
  const padR = 8;
  const padT = 8;
  const padB = 18;
  const plotW = cssW - padL - padR;
  const plotH = cssH - padT - padB;
  const logMin = -4;
  const logMax = 1;
  const yToPx = (value) => {
    const log = Math.log10(Math.min(Math.max(value, 1e-4), 10));
    return padT + plotH * (1 - (log - logMin) / (logMax - logMin));
  };

  ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  [10, 1, 0.1, 0.01, 0.001, 0.0001].forEach((tick) => {
    const y = yToPx(tick);
    ctx.strokeStyle = '#222836';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();
    ctx.fillStyle = '#6b7280';
    ctx.fillText(tick >= 1 ? String(tick) : String(tick), padL - 5, y);
  });

  const history = state.history;
  const maxStep = Math.max(200, history.length);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#6b7280';
  ctx.fillText('0', padL, cssH - 7);
  ctx.textAlign = 'right';
  ctx.fillText(`步数 ${maxStep}`, padL + plotW, cssH - 7);

  if (history.length < 2) return;

  const stride = Math.max(1, Math.ceil(history.length / (plotW * 1.5)));
  ctx.strokeStyle = '#7fb3d5';
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < history.length; i += stride) {
    const x = padL + (i / maxStep) * plotW;
    const y = yToPx(history[i]);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  const lastIndex = history.length - 1;
  const lastX = padL + (lastIndex / maxStep) * plotW;
  const lastY = yToPx(history[lastIndex]);
  ctx.lineTo(lastX, lastY);
  ctx.stroke();

  ctx.fillStyle = '#7fb3d5';
  ctx.beginPath();
  ctx.arc(lastX, lastY, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

function refreshPanel(force = false) {
  if (!force && state.frame % 6 !== 0) return;
  $('stat-step').textContent = String(state.step);
  $('stat-loss').textContent = formatLoss(state.loss);
  $('stat-acc').textContent = state.accuracy === null ? '–' : `${Math.round(state.accuracy * 100)}%`;
  renderSampleChips();
  renderTop3();
  updateExplain();
  renderGeneration();
  drawLoss();
}

// ---------- 3D 每帧更新 ----------

function linkStyle(weight, related) {
  const mag = Math.min(1, Math.abs(weight) / state.wMax);
  const thickness = 0.012 + mag * 0.07;
  tmpColor.copy(COLORS.dim).lerp(weight >= 0 ? COLORS.pos : COLORS.neg, 0.22 + 0.78 * mag);
  if (!related) tmpColor.multiplyScalar(0.28);
  return { thickness, color: tmpColor };
}

function setLinkMatrix(mesh, index, from, to, thickness) {
  dirVec.subVectors(to, from);
  const length = dirVec.length();
  dummy.position.addVectors(from, to).multiplyScalar(0.5);
  dummy.quaternion.setFromUnitVectors(UP, dirVec.normalize());
  dummy.scale.set(thickness, length, thickness);
  dummy.updateMatrix();
  mesh.setMatrixAt(index, dummy.matrix);
}

function setSphere(mesh, index, position, radius) {
  dummy.position.copy(position);
  dummy.quaternion.identity();
  dummy.scale.setScalar(radius);
  dummy.updateMatrix();
  mesh.setMatrixAt(index, dummy.matrix);
}

function isRelated(link, group, sel) {
  if (!sel) return true;
  if (sel.layer === 'in') return group === 1 && link.src === sel.index;
  if (sel.layer === 'hid') return (group === 1 && link.dst === sel.index) || (group === 2 && link.src === sel.index);
  return group === 2 && link.dst === sel.index;
}

function updateScene(dt) {
  const view = state.view;
  const sel = state.selected;
  const { camera, controls } = stage;

  // 动态归一化参考值，让连线粗细始终有对比
  let wMax = 0.001;
  let aMax = 0.001;
  for (let i = 0; i < CTX; i++) {
    const base = view.ctx[i] * H;
    for (let j = 0; j < H; j++) wMax = Math.max(wMax, Math.abs(model.W1[base + j]));
  }
  for (let j = 0; j < H; j++) {
    aMax = Math.max(aMax, view.a[j]);
    for (let v = 0; v < V; v++) wMax = Math.max(wMax, Math.abs(model.W2[j * V + v]));
  }
  state.wMax += (wMax - state.wMax) * Math.min(1, dt * 6);
  state.aMax += (aMax - state.aMax) * Math.min(1, dt * 6);

  // 连线：粗细与颜色随权重实时变化
  links1.forEach((link, index) => {
    const weight = model.W1[view.ctx[link.src] * H + link.dst];
    const style = linkStyle(weight, isRelated(link, 1, sel));
    setLinkMatrix(mesh1, index, link.from, link.to, style.thickness);
    mesh1.setColorAt(index, style.color);
  });
  links2.forEach((link, index) => {
    const weight = model.W2[link.src * V + link.dst];
    const style = linkStyle(weight, isRelated(link, 2, sel));
    setLinkMatrix(mesh2, index, link.from, link.to, style.thickness);
    mesh2.setColorAt(index, style.color);
  });

  // 隐藏层节点：亮度与大小随激活值变化
  const top = argmax(view.probs);
  for (let j = 0; j < H; j++) {
    const target = Math.min(1, view.a[j] / state.aMax);
    displayAct[j] += (target - displayAct[j]) * Math.min(1, dt * 10);
    const norm = displayAct[j];
    setSphere(hidNodes, j, hidPos[j], NODE_R * (0.72 + 0.5 * norm));
    tmpColor.copy(COLORS.dim).lerp(COLORS.blue, 0.12 + 0.88 * norm);
    if (sel && !(sel.layer === 'hid' && sel.index === j) && !isRelated({ src: 0, dst: j }, 1, sel)) {
      tmpColor.multiplyScalar(0.5);
    }
    hidNodes.setColorAt(j, tmpColor);
  }

  // 输入节点：当前上下文 token
  for (let i = 0; i < CTX; i++) {
    setSphere(inNodes, i, inPos[i], NODE_R * 1.05);
    tmpColor.copy(COLORS.warm);
    if (sel && !(sel.layer === 'in' && sel.index === i)) tmpColor.multiplyScalar(0.45);
    inNodes.setColorAt(i, tmpColor);
  }

  // 输出节点 + 概率条
  for (let v = 0; v < V; v++) {
    displayProbs[v] += (view.probs[v] - displayProbs[v]) * Math.min(1, dt * 10);
    const p = displayProbs[v];
    const isTop = v === top;
    const isTarget = v === view.target;
    const radius = NODE_R * (0.75 + 0.55 * Math.min(1, p * 1.6));
    setSphere(outNodes, v, outPos[v], radius);
    tmpColor.copy(COLORS.dim).lerp(COLORS.barIdle, 0.6);
    if (isTop && isTarget) tmpColor.copy(COLORS.good);
    else if (isTop) tmpColor.copy(COLORS.good).multiplyScalar(0.75);
    else if (isTarget) tmpColor.copy(COLORS.blue);
    if (sel && sel.layer === 'out' && sel.index !== v) tmpColor.multiplyScalar(0.45);
    outNodes.setColorAt(v, tmpColor);

    const length = Math.max(0.03, p * BAR_MAX);
    dummy.position.set(BAR_X + length / 2, outY(v), outPos[v].z);
    dummy.quaternion.identity();
    dummy.scale.set(length, BAR_H, BAR_H);
    dummy.updateMatrix();
    bars.setMatrixAt(v, dummy.matrix);
    tmpColor.copy(COLORS.barIdle);
    if (isTop && isTarget) tmpColor.copy(COLORS.good);
    else if (isTop) tmpColor.copy(COLORS.good).multiplyScalar(0.7);
    else if (isTarget) tmpColor.copy(COLORS.blue);
    bars.setColorAt(v, tmpColor);

    outLabels[v].setHTML(`<b>${VOCAB[v]}</b><span class="pct">${(view.probs[v] * 100).toFixed(1)}%</span>`);
    outLabels[v].el.classList.toggle('is-top', isTop);
    outLabels[v].el.classList.toggle('is-target', isTarget && !isTop);
    outLabels[v].setPosition(BAR_X + Math.max(length, 0.12) + LABEL_GAP, outY(v), outPos[v].z);
  }

  for (let i = 0; i < CTX; i++) {
    inLabels[i].setHTML(`<b>${VOCAB[view.ctx[i]]}</b>`);
    inLabels[i].setPosition(X_IN - LABEL_GAP, inY(i), inPos[i].z);
  }

  // 信号脉冲
  let mode = 'idle';
  let t = 0;
  if (state.oneshot >= 0) {
    state.oneshot += dt;
    const total = 0.7;
    if (state.oneshot >= total) {
      state.oneshot = -1;
    } else {
      t = state.oneshot / total;
      mode = t < 0.5 ? 'forward' : 'backward';
      t = (t % 0.5) / 0.5;
    }
  } else if (state.running) {
    state.phaseT += dt / 0.56;
    const cycle = state.phaseT % 1;
    mode = cycle < 0.5 ? 'forward' : 'backward';
    t = (cycle % 0.5) / 0.5;
  } else if (state.walkPhase !== 'idle') {
    state.phaseT += dt / 0.95;
    mode = state.walkPhase;
    t = state.phaseT % 1;
  }
  if (reduceMotion) mode = 'idle'; // 系统开启「减少动态效果」时不播放脉冲动画

  const uA = mode === 'idle' ? -1 : Math.min(1, t * 2);
  const uB = mode === 'idle' ? -1 : Math.min(1, t * 2 - 1);
  const pulseColor = mode === 'backward' ? COLORS.backward : COLORS.forward;
  const pulseR = 0.075;

  links1.forEach((link, index) => {
    const u = uB;
    if (u <= 0 || u >= 1) {
      setSphere(pulses, index, link.from, 0);
    } else {
      tmpVec.copy(mode === 'backward' ? link.to : link.from).lerp(mode === 'backward' ? link.from : link.to, u);
      setSphere(pulses, index, tmpVec, pulseR);
    }
    pulses.setColorAt(index, pulseColor);
  });
  links2.forEach((link, index) => {
    const u = uA;
    const slot = links1.length + index;
    if (u <= 0 || u >= 1) {
      setSphere(pulses, slot, link.from, 0);
    } else {
      tmpVec.copy(mode === 'backward' ? link.to : link.from).lerp(mode === 'backward' ? link.from : link.to, u);
      setSphere(pulses, slot, tmpVec, pulseR);
    }
    pulses.setColorAt(slot, pulseColor);
  });

  [mesh1, mesh2, inNodes, hidNodes, outNodes, bars, pulses].forEach((mesh) => {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  void camera;
  void controls;
}

function onFrame(dt) {
  state.frame += 1;
  if (state.running) {
    trainSteps(state.stepsPerFrame);
    state.sampleTimer += dt;
    if (state.sampleTimer > 1.6) {
      state.sampleTimer = 0;
      state.sampleIndex = (state.sampleIndex + 1) % dataset.length;
      setViewFromSample(state.sampleIndex);
    }
  }
  if (stage) updateScene(dt);
  refreshPanel();
}

// ---------- 事件 ----------

function bindEvents() {
  $('btn-run').addEventListener('click', () => {
    if (state.running) pauseTraining();
    else startTraining();
    refreshPanel(true);
  });

  $('btn-step').addEventListener('click', () => {
    if (state.running) return;
    trainSteps(1);
    state.oneshot = 0;
    refreshPanel(true);
  });

  $('btn-reset').addEventListener('click', resetAll);

  $('lr').addEventListener('input', (event) => {
    state.lr = Number(event.target.value);
    $('lr-val').textContent = state.lr.toFixed(2);
    updateExplain();
  });

  $('speed').addEventListener('input', (event) => {
    state.stepsPerFrame = Number(event.target.value);
    $('speed-val').textContent = String(state.stepsPerFrame);
  });

  $('btn-next-sample').addEventListener('click', () => {
    state.sampleIndex = (state.sampleIndex + 1) % dataset.length;
    setViewFromSample(state.sampleIndex);
    refreshPanel(true);
  });

  $('btn-generate').addEventListener('click', () => {
    pauseTraining();
    state.walkPhase = 'forward';
    generateNext();
    refreshPanel(true);
  });

  $('btn-auto').addEventListener('click', () => {
    pauseTraining();
    state.walkPhase = 'forward';
    autoGenerate();
  });

  $('btn-sample').addEventListener('click', () => {
    state.gen.sample = !state.gen.sample;
    renderControls();
    renderGeneration();
  });

  $('btn-gen-clear').addEventListener('click', () => {
    clearGenerated();
    refreshPanel(true);
  });

  if (!stage) return;

  const canvas = $('canvas');
  let downX = 0;
  let downY = 0;
  canvas.addEventListener('pointerdown', (event) => {
    downX = event.clientX;
    downY = event.clientY;
  });
  canvas.addEventListener('pointerup', (event) => {
    if (Math.hypot(event.clientX - downX, event.clientY - downY) > 6) return;
    const hit = stage.pick(event.clientX, event.clientY, [inNodes, hidNodes, outNodes]);
    if (!hit || hit.instanceId === undefined) {
      state.selected = null;
    } else {
      const layer = hit.object === inNodes ? 'in' : hit.object === hidNodes ? 'hid' : 'out';
      const same = state.selected && state.selected.layer === layer && state.selected.index === hit.instanceId;
      state.selected = same ? null : { layer, index: hit.instanceId };
    }
    renderControls();
    refreshPanel(true);
  });
}

// ---------- 启动 ----------

if (EMBED) {
  const hint = $('hint');
  if (hint) hint.textContent = '左右拖拽旋转 · 点击神经元查看它的权重';
}

buildPanel();
bindEvents();
setViewFromSample(0);
renderControls();
refreshPanel(true);
startTraining();
if (stage) {
  stage.onTick(onFrame);
  stage.start();
}

// 只读调试句柄：供自动化校验（点击拾取、收敛检查）读取内部状态，不参与页面逻辑
window.__llmDemo = { stage, state, model, dataset, THREE, inPos, hidPos, outPos };
