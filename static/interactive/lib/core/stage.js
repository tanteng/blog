// 交互演示页共享舞台（static/interactive/lib/core/stage.js）
// 封装所有演示都要用的一堆样板：WebGLRenderer + 相机 + OrbitControls、
// DPR 上限、ResizeObserver 尺寸同步、页面不可见/滚出视口时自动停帧、
// 3D → 屏幕标签投影、Raycaster 拾取。
//
// 页面里必须先声明 importmap（把 three 指到本地 vendor 文件）：
//   <script type="importmap">
//   { "imports": { "three": "../lib/three/three.module.min.js", "three/addons/": "../lib/three/" } }
//   </script>
// 然后：
//   import { createStage } from '../lib/core/stage.js';
//   const stage = createStage({ canvas: document.querySelector('.ix-canvas') });
//   stage.onTick((dt, elapsed) => { ... });
//   stage.start();
//
// 注意：ES module 不能通过 file:// 加载，必须走 http（hugo server / 线上）。

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';

export { THREE };

export function createStage(options = {}) {
  const {
    canvas,
    container = canvas.parentElement,
    overlay = container.querySelector('.ix-overlay'),
    fov = 40,
    near = 0.1,
    far = 500,
    cameraPosition = [0, 0, 12],
    background = 0x0f1115,
    maxPixelRatio = 2,
    enablePan = false,
    minDistance = 4,
    maxDistance = 80,
    autoRotate = false,
    maxDelta = 0.05,
  } = options;

  // WebGL 不可用时抛错，由页面 catch 后显示降级提示
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
  if (background !== null) renderer.setClearColor(background, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, near, far);
  camera.position.set(cameraPosition[0], cameraPosition[1], cameraPosition[2]);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = enablePan;
  controls.minDistance = minDistance;
  controls.maxDistance = maxDistance;
  controls.autoRotate = autoRotate;

  const ticks = new Set();
  const resizeHandlers = new Set();
  const labelItems = new Set();
  const projected = new THREE.Vector3();

  let width = 0;
  let height = 0;
  let rafId = 0;
  let lastTime = 0;
  let elapsed = 0;
  let started = false;
  let pageVisible = !document.hidden;
  let inView = true;

  function resize() {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    if (w === width && h === height) return false;
    width = w;
    height = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    resizeHandlers.forEach((fn) => fn(w, h));
    return true;
  }

  // ---------- 3D 标签 ----------

  function createLabel(html = '', className = '') {
    const el = document.createElement('div');
    el.className = className ? `ix-label ${className}` : 'ix-label';
    el.innerHTML = html;
    if (overlay) overlay.appendChild(el);
    const item = {
      el,
      html,
      position: new THREE.Vector3(),
      offsetX: 0,
      offsetY: 0,
      visible: true,
      shown: null,
    };
    labelItems.add(item);

    return {
      el,
      setPosition(x, y, z) {
        item.position.set(x, y, z);
      },
      setHTML(next) {
        if (next === item.html) return;
        item.html = next;
        el.innerHTML = next;
      },
      setOffset(x, y) {
        item.offsetX = x;
        item.offsetY = y;
      },
      setVisible(visible) {
        item.visible = visible;
      },
      remove() {
        labelItems.delete(item);
        el.remove();
      },
    };
  }

  function updateLabels() {
    for (const item of labelItems) {
      projected.copy(item.position).project(camera);
      const visible = item.visible && projected.z < 1 && projected.z > -1;
      if (!visible) {
        if (item.shown !== false) {
          item.el.style.display = 'none';
          item.shown = false;
        }
        continue;
      }
      if (item.shown !== true) {
        item.el.style.display = '';
        item.shown = true;
      }
      const x = (projected.x * 0.5 + 0.5) * width + item.offsetX;
      const y = (-projected.y * 0.5 + 0.5) * height + item.offsetY;
      item.el.style.transform =
        `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }
  }

  // ---------- 帧循环（不可见时自动停） ----------

  function shouldRun() {
    return started && pageVisible && inView;
  }

  function frame(now) {
    rafId = 0;
    if (!shouldRun()) return;
    const dt = Math.min(maxDelta, lastTime ? (now - lastTime) / 1000 : 1 / 60);
    lastTime = now;
    elapsed += dt;

    controls.update();
    ticks.forEach((fn) => fn(dt, elapsed));
    renderer.render(scene, camera);
    updateLabels();

    rafId = requestAnimationFrame(frame);
  }

  function sync() {
    if (shouldRun() && !rafId) {
      lastTime = 0;
      rafId = requestAnimationFrame(frame);
    } else if (!shouldRun() && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function renderOnce() {
    resize();
    renderer.render(scene, camera);
    updateLabels();
  }

  const onVisibility = () => {
    pageVisible = !document.hidden;
    sync();
  };
  document.addEventListener('visibilitychange', onVisibility);

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      inView = entries[0] ? entries[0].isIntersecting : true;
      sync();
    },
    { threshold: 0.01 },
  );
  intersectionObserver.observe(container);

  const resizeObserver = new ResizeObserver(() => {
    if (resize()) renderOnce();
  });
  resizeObserver.observe(container);

  // 停帧状态下拖拽相机时也要重画一帧
  controls.addEventListener('change', () => {
    if (!rafId) renderOnce();
  });

  resize();

  // ---------- 拾取 ----------

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function pick(clientX, clientY, objects) {
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(objects, true);
    return hits[0] || null;
  }

  return {
    THREE,
    scene,
    camera,
    renderer,
    controls,
    createLabel,
    pick,
    renderOnce,
    start() {
      started = true;
      sync();
    },
    stop() {
      started = false;
      sync();
    },
    onTick(fn) {
      ticks.add(fn);
      return () => ticks.delete(fn);
    },
    onResize(fn) {
      resizeHandlers.add(fn);
      fn(width, height);
      return () => resizeHandlers.delete(fn);
    },
    size() {
      return { width, height };
    },
    dispose() {
      started = false;
      if (rafId) cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
      intersectionObserver.disconnect();
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      ticks.clear();
      resizeHandlers.clear();
      labelItems.forEach((item) => item.el.remove());
      labelItems.clear();
    },
  };
}
