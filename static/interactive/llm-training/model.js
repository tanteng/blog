// 迷你语言模型（static/interactive/llm-training/model.js）
// 结构：上下文 4 个 token（one-hot）→ 隐藏层 ReLU → softmax(词表)，
// 交叉熵损失 + 手写反向传播 + 梯度下降。参数与梯度都是真实计算的，
// 页面上的概率、Loss、权重连线都直接读这里的结果，没有预录动画。
//
// 规模说明：真实大模型的上下文窗口是几千个 token、参数上千亿；
// 这里把词表压到 10 个词、上下文压到 4 个，只是为了让训练过程看得见。

export const VOCAB = ['北京', '上海', '广州', '深圳', '是', '中国', '的', '首都', '城市', '。'];
export const TOKEN_ID = Object.fromEntries(VOCAB.map((word, i) => [word, i]));
export const CTX = 4;
export const HIDDEN = 12;

// 语料：四句话。刻意让「第 1 个位置的词」决定后面是「首都」还是「城市」，
// 这样模型必须学会看上下文，不能只靠位置记忆。
const SENTENCES = [
  '北京 是 中国 的 首都 。',
  '上海 是 中国 的 城市 。',
  '广州 是 中国 的 城市 。',
  '深圳 是 中国 的 城市 。',
];

// 训练样本：滑窗切成「前 4 个 token → 第 5 个 token」，共 8 条。
export function buildDataset() {
  const samples = [];
  for (const sentence of SENTENCES) {
    const ids = sentence.split(' ').map((word) => TOKEN_ID[word]);
    for (let i = 0; i + CTX < ids.length; i++) {
      samples.push({
        ctx: ids.slice(i, i + CTX),
        target: ids[i + CTX],
      });
    }
  }
  return samples;
}

// 生成演示用的前缀（4 个 token）
export const PREFIXES = [
  { label: '北京', ids: ['北京', '是', '中国', '的'].map((w) => TOKEN_ID[w]) },
  { label: '上海', ids: ['上海', '是', '中国', '的'].map((w) => TOKEN_ID[w]) },
  { label: '广州', ids: ['广州', '是', '中国', '的'].map((w) => TOKEN_ID[w]) },
  { label: '深圳', ids: ['深圳', '是', '中国', '的'].map((w) => TOKEN_ID[w]) },
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(random) {
  // Box–Muller
  const u = Math.max(random(), 1e-12);
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function createModel({ hidden = HIDDEN, seed = 20261204 } = {}) {
  const V = VOCAB.length;
  const H = hidden;
  const W1 = new Float64Array(V * H); // 输入 one-hot 等价于查表：W1[tokenId] 就是该词的向量
  const b1 = new Float64Array(H);
  const W2 = new Float64Array(H * V);
  const b2 = new Float64Array(V);

  const gW1 = new Float64Array(V * H);
  const gb1 = new Float64Array(H);
  const gW2 = new Float64Array(H * V);
  const gb2 = new Float64Array(V);
  const dLogits = new Float64Array(V);

  function reset(nextSeed = seed) {
    const random = mulberry32(nextSeed);
    const s1 = Math.sqrt(2 / (V + H));
    const s2 = Math.sqrt(2 / (H + V));
    for (let i = 0; i < W1.length; i++) W1[i] = gaussian(random) * s1;
    for (let i = 0; i < W2.length; i++) W2[i] = gaussian(random) * s2;
    b1.fill(0);
    b2.fill(0);
  }

  function forward(ctxIds) {
    const h = new Float64Array(H);
    const a = new Float64Array(H);
    for (let j = 0; j < H; j++) {
      let sum = b1[j];
      for (let k = 0; k < ctxIds.length; k++) sum += W1[ctxIds[k] * H + j];
      h[j] = sum;
      a[j] = sum > 0 ? sum : 0;
    }

    const logits = new Float64Array(V);
    let maxLogit = -Infinity;
    for (let v = 0; v < V; v++) {
      let sum = b2[v];
      for (let j = 0; j < H; j++) sum += a[j] * W2[j * V + v];
      logits[v] = sum;
      if (sum > maxLogit) maxLogit = sum;
    }

    const probs = new Float64Array(V);
    let total = 0;
    for (let v = 0; v < V; v++) {
      const e = Math.exp(logits[v] - maxLogit);
      probs[v] = e;
      total += e;
    }
    for (let v = 0; v < V; v++) probs[v] /= total;

    return { h, a, logits, probs };
  }

  function crossEntropy(probs, target) {
    return -Math.log(Math.max(probs[target], 1e-12));
  }

  // 全量 batch 梯度下降一步，返回这一步的平均损失与准确率
  function trainBatch(samples, lr) {
    gW1.fill(0);
    gb1.fill(0);
    gW2.fill(0);
    gb2.fill(0);

    let lossSum = 0;
    let correct = 0;

    for (const sample of samples) {
      const { h, a, probs } = forward(sample.ctx);
      lossSum += crossEntropy(probs, sample.target);

      let argmax = 0;
      for (let v = 1; v < V; v++) if (probs[v] > probs[argmax]) argmax = v;
      if (argmax === sample.target) correct++;

      for (let v = 0; v < V; v++) dLogits[v] = probs[v] - (v === sample.target ? 1 : 0);

      for (let j = 0; j < H; j++) {
        const aj = a[j];
        for (let v = 0; v < V; v++) gW2[j * V + v] += aj * dLogits[v];
      }
      for (let v = 0; v < V; v++) gb2[v] += dLogits[v];

      for (let j = 0; j < H; j++) {
        if (h[j] <= 0) continue; // ReLU 门关闭，这一路梯度为 0
        let grad = 0;
        for (let v = 0; v < V; v++) grad += dLogits[v] * W2[j * V + v];
        gb1[j] += grad;
        for (let k = 0; k < sample.ctx.length; k++) gW1[sample.ctx[k] * H + j] += grad;
      }
    }

    const scale = lr / samples.length;
    for (let i = 0; i < W1.length; i++) W1[i] -= gW1[i] * scale;
    for (let j = 0; j < H; j++) b1[j] -= gb1[j] * scale;
    for (let i = 0; i < W2.length; i++) W2[i] -= gW2[i] * scale;
    for (let v = 0; v < V; v++) b2[v] -= gb2[v] * scale;

    return { loss: lossSum / samples.length, accuracy: correct / samples.length };
  }

  // 自回归生成：每次预测一个 token，接到末尾、丢掉最早的 token，再预测下一个
  function generate(prefixIds, { maxTokens = 3, sample = false, stopAt = '。', random = Math.random } = {}) {
    const ctx = prefixIds.slice(-CTX);
    const steps = [];
    for (let n = 0; n < maxTokens; n++) {
      const { probs } = forward(ctx);
      let picked = 0;
      if (sample) {
        let r = random();
        for (let v = 0; v < V; v++) {
          r -= probs[v];
          if (r <= 0) {
            picked = v;
            break;
          }
          picked = v;
        }
      } else {
        for (let v = 1; v < V; v++) if (probs[v] > probs[picked]) picked = v;
      }
      steps.push({ ctx: ctx.slice(), picked, probs: Float64Array.from(probs) });
      ctx.shift();
      ctx.push(picked);
      if (VOCAB[picked] === stopAt) break;
    }
    return steps;
  }

  reset();

  return { V, H, W1, b1, W2, b2, forward, trainBatch, crossEntropy, generate, reset };
}
