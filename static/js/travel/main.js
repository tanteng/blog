// 旅行足迹页：点阵地球 + 照片墙 + 灯箱。
//
// 地理可视化说明（重要）：球面只有均匀点阵和经纬线，不含陆地轮廓，也不含任何
// 国界线；城市光点是城市中心的大致经纬度，仅作示意。不加载任何地图瓦片、地图
// SDK 或第三方地理数据源，因此不涉及坐标系转换。
//
// 依赖走本地 vendor：three 由 importmap 指到 /interactive/lib/three/，
// 舞台封装复用 /interactive/lib/core/stage.js。

import { createStage, THREE } from '/interactive/lib/core/stage.js';

const R = 5; // 地球半径（场景单位）
const THUMB = '?imageMogr2/auto-orient/thumbnail/640x/format/webp/quality/75/interlace/1';
const LARGE = '?imageMogr2/auto-orient/thumbnail/1600x/format/webp/quality/82/interlace/1';
const PHOTO_PAGE = 'https://photos.tanteng.space/p/';
const Y_AXIS = new THREE.Vector3(0, 1, 0);

const $ = (id) => document.getElementById(id);
const meta = JSON.parse($('tv-meta').textContent);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// 操作提示的默认文案；选中没有相册的旅行时临时替换，切回「全部」时还原
const HINT = ($('tv-hint')?.textContent || '').trim();

const state = {
  trip: '',
  photos: null,
  lb: null,
  lastInteract: 0,
  markers: [], // { trip, name, position, dot, halo, label }
  arcs: [], // { trip, line, curve, dot }
};

function latLng(lat, lng, r = R) {
  const phi = THREE.MathUtils.degToRad(90 - lat);
  const theta = THREE.MathUtils.degToRad(lng + 180);
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta),
  );
}

function slerp(a, b, t, out) {
  const omega = Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1));
  if (omega < 1e-4) return out.copy(b);
  const sinO = Math.sin(omega);
  const ka = Math.sin((1 - t) * omega) / sinO;
  const kb = Math.sin(t * omega) / sinO;
  return out.set(a.x * ka + b.x * kb, a.y * ka + b.y * kb, a.z * ka + b.z * kb).normalize();
}

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ---------- 地球 ----------

let stage = null;
let fly = null;
const dirVec = new THREE.Vector3();

function buildDots() {
  const count = 4200;
  const positions = new Float32Array(count * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const radius = Math.sqrt(1 - y * y);
    const theta = golden * i;
    positions[i * 3] = Math.cos(theta) * radius * R;
    positions[i * 3 + 1] = y * R;
    positions[i * 3 + 2] = Math.sin(theta) * radius * R;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uSize: { value: 26 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uColor: { value: new THREE.Color(0x8fb8d8) },
      uOpacity: { value: 0.8 },
    },
    vertexShader: `
      uniform float uSize;
      uniform float uPixelRatio;
      varying float vFacing;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 normal = normalize(normalMatrix * normalize(position));
        vFacing = dot(normal, normalize(-mv.xyz));
        gl_PointSize = uSize * uPixelRatio / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vFacing;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        // 背面的点淡出，球体才有体积感
        float alpha = smoothstep(0.5, 0.3, d) * uOpacity * smoothstep(-0.1, 0.4, vFacing);
        gl_FragColor = vec4(uColor, alpha);
      }`,
  });
  return new THREE.Points(geometry, material);
}

function buildGraticule() {
  const pts = [];
  const seg = 96;
  const r = R * 1.002;
  for (let lat = -60; lat <= 60; lat += 30) {
    for (let i = 0; i < seg; i++) {
      pts.push(latLng(lat, (i / seg) * 360, r), latLng(lat, ((i + 1) / seg) * 360, r));
    }
  }
  for (let lng = 0; lng < 180; lng += 30) {
    for (let i = 0; i < seg; i++) {
      const a = -90 + (i / seg) * 180;
      pts.push(latLng(a, lng, r), latLng(a + 180 / seg, lng, r));
    }
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(pts);
  return new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({ color: 0x5f7d99, transparent: true, opacity: 0.16 }),
  );
}

function buildAtmosphere() {
  return new THREE.Mesh(
    new THREE.SphereGeometry(R * 1.16, 64, 64),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(0x4a7fb5) } },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vView = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColor;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          float f = pow(1.0 - abs(dot(vNormal, vView)), 2.5);
          gl_FragColor = vec4(uColor, f * 0.5);
        }`,
    }),
  );
}

function addMarker(scene, { trip, name, lat, lng, color, home = false }) {
  const position = latLng(lat, lng, R * 1.01);
  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(home ? 0.13 : 0.1, 20, 20),
    new THREE.MeshBasicMaterial({ color, transparent: true }),
  );
  dot.position.copy(position);
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(home ? 0.3 : 0.24, 20, 20),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  halo.position.copy(position);
  scene.add(dot, halo);
  const label = stage.createLabel(`<span>${name}</span>`, home ? 'tv-label tv-label-home' : 'tv-label');
  label.setPosition(position.x * 1.07, position.y * 1.07, position.z * 1.07);
  // 引导线：标签被挤远时连回光点，否则分不清它属于哪个城市
  const lead = document.createElement('i');
  lead.className = 'tv-lead';
  lead.hidden = true;
  lead.style.background = `#${new THREE.Color(color).getHexString()}`;
  $('tv-overlay').appendChild(lead);
  const marker = { trip, name, position, dot, halo, label, lead, home, width: label.el.offsetWidth || 60 };
  dot.userData.marker = marker;
  state.markers.push(marker);
  return marker;
}

// 大圆弧线，中段抬高，末端落回球面
function addArc(scene, from, to, color, trip) {
  const a = from.clone().normalize();
  const b = to.clone().normalize();
  const points = [];
  const steps = 72;
  const lift = 0.3 * a.angleTo(b) / Math.PI + 0.06;
  const tmp = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    slerp(a, b, t, tmp);
    points.push(tmp.clone().multiplyScalar(R * (1.01 + lift * Math.sin(Math.PI * t))));
  }
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55 }),
  );
  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 12, 12),
    new THREE.MeshBasicMaterial({ color, transparent: true }),
  );
  scene.add(line, dot);
  state.arcs.push({ trip, line, dot, points, phase: Math.random() });
}

function flyTo(lat, lng) {
  if (!stage) return;
  fly = {
    from: stage.camera.position.clone().normalize(),
    to: latLng(lat, lng, 1),
    t: 0,
  };
  state.lastInteract = performance.now();
}

// 标签布局：背面的不显示；撞上标题区、筛选区或别的标签时，先上下错开试放，
// 还是放不下才隐藏，转动后自然出现
const labelSlots = [];
const slotVec = new THREE.Vector3();
const LABEL_SHIFTS = [
  [0, 0],
  [0, -26],
  [0, 26],
  [48, 0],
  [-48, 0],
  [0, -52],
  [0, 52],
  [48, -26],
  [-48, -26],
  [48, 26],
  [-48, 26],
  [0, -78],
  [0, 78],
];
let reserved = [];

function measureReserved() {
  const overlay = $('tv-overlay');
  if (!overlay) return;
  const base = overlay.getBoundingClientRect();
  reserved = ['.tv-head', '.tv-foot']
    .map((sel) => document.querySelector(sel))
    .filter(Boolean)
    .map((el) => {
      const r = el.getBoundingClientRect();
      return {
        x: r.left - base.left + r.width / 2,
        y: r.top - base.top + r.height / 2,
        w: r.width,
        h: r.height,
      };
    });
}

function layoutLabels() {
  const { width, height } = stage.size();
  const camDir = stage.camera.position.clone().normalize();
  labelSlots.length = 0;
  for (const m of state.markers) {
    const facing = slotVec.copy(m.position).normalize().dot(camDir);
    if (facing <= 0.12 || m.active === false) {
      m.label.setVisible(false);
      m.lead.hidden = true;
      continue;
    }
    slotVec.copy(m.position).multiplyScalar(1.07).project(stage.camera);
    labelSlots.push({
      m,
      x: (slotVec.x * 0.5 + 0.5) * width,
      y: (-slotVec.y * 0.5 + 0.5) * height - 13,
      priority: m.home ? 0 : m.trip === state.trip ? 1 : 2,
    });
  }
  labelSlots.sort((a, b) => a.priority - b.priority);
  const placed = reserved.slice();
  for (const slot of labelSlots) {
    // 原位放不下就上下、左右错开一点再试，仍撞上才隐藏（关西三城、泰国三城这类近距离城市靠这个共存）
    let shift = null;
    for (const [dx, dy] of LABEL_SHIFTS) {
      const x = slot.x + dx;
      const y = slot.y + dy;
      const hit = placed.some(
        (p) =>
          Math.abs(p.x - x) < (p.w + slot.m.width) / 2 + 4 &&
          Math.abs(p.y - y) < (p.h + 20) / 2 + 2,
      );
      if (!hit) {
        shift = [dx, dy];
        break;
      }
    }
    slot.m.label.setVisible(shift !== null);
    if (shift === null) {
      slot.m.lead.hidden = true;
      continue;
    }
    slot.m.label.setOffset(shift[0], shift[1]);
    placed.push({ x: slot.x + shift[0], y: slot.y + shift[1], w: slot.m.width, h: 20 });
    // 标签中心相对光点的位置；离得远（>30px）才画引导线，短偏移靠贴得近就能认出来
    const lx = shift[0];
    const ly = shift[1] - 13;
    const len = Math.hypot(lx, ly);
    if (len > 30) {
      slot.m.lead.hidden = false;
      slot.m.lead.style.transform =
        `translate3d(${slot.x.toFixed(1)}px, ${(slot.y + 13).toFixed(1)}px, 0) ` +
        `rotate(${Math.atan2(ly, lx).toFixed(3)}rad) scaleX(${len.toFixed(1)})`;
    } else {
      slot.m.lead.hidden = true;
    }
  }
}

// 选中某段旅行时：只高亮它的光点、弧线与标签
function updateHighlight() {
  const active = state.trip;
  for (const m of state.markers) {
    const on = active === '' || m.trip === active || m.home;
    m.dot.material.opacity = on ? 1 : 0.25;
    m.halo.material.opacity = on ? 0.22 : 0.05;
    m.active = on;
  }
  for (const a of state.arcs) {
    const on = active === '' || a.trip === active;
    a.line.material.opacity = on ? 0.55 : 0.1;
    a.dot.material.opacity = on ? 1 : 0.15;
  }
}

function initStage() {
  // 初始朝向亚洲一带（相机在 +Z 时看到的是西半球，旅行都在东半球）
  const start = latLng(24, 104, 19);
  try {
    stage = createStage({
      canvas: $('tv-canvas'),
      container: $('tv-stage'),
      overlay: $('tv-overlay'),
      fov: 34,
      cameraPosition: [start.x, start.y, start.z],
      background: 0x0f1115,
      minDistance: 12,
      maxDistance: 40,
    });
  } catch (err) {
    console.warn('WebGL 不可用，地球降级为静态说明', err);
    $('tv-stage').classList.add('is-fallback');
    $('tv-hint').textContent = '当前环境无法渲染三维地球，可直接看下方照片';
    return;
  }

  // 页面要长滚动：滚轮缩放关掉，纵向触摸留给页面
  stage.controls.enableZoom = false;
  stage.controls.enablePan = false;
  stage.controls.rotateSpeed = 0.55;
  $('tv-canvas').style.touchAction = 'pan-y';

  const { scene, camera } = stage;
  const dots = buildDots();
  scene.add(dots, buildGraticule(), buildAtmosphere());

  const home = addMarker(scene, {
    trip: '',
    name: meta.home.name,
    lat: meta.home.lat,
    lng: meta.home.lng,
    color: 0xf6ad55,
    home: true,
  });

  for (const trip of meta.trips) {
    const color = new THREE.Color(trip.color);
    trip.places.forEach((place, index) => {
      addMarker(scene, { trip: trip.id, name: place.name, lat: place.lat, lng: place.lng, color });
      if (index === 0) addArc(scene, home.position, latLng(place.lat, place.lng), color, trip.id);
    });
  }

  // 相机距离按宽高比自适应，窄屏也不会把球裁掉；窄屏再退远一点，给标题和筛选区留空间
  stage.onResize((w, h) => {
    const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
    const hHalf = Math.atan(Math.tan(vHalf) * (w / h));
    const dist = (R / Math.sin(Math.min(vHalf, hHalf))) * (w < 768 ? 1.34 : 1.14);
    dots.material.uniforms.uSize.value = 26 * Math.max(0.75, Math.min(1.4, h / 460));
    dirVec.copy(camera.position).normalize();
    camera.position.copy(dirVec.multiplyScalar(dist));
    measureReserved();
  });

  const projected = new THREE.Vector3();
  const camDir = new THREE.Vector3();
  stage.onTick((dt, elapsed) => {
    if (fly) {
      fly.t = Math.min(1, fly.t + dt / (reducedMotion ? 0.01 : 1.2));
      slerp(fly.from, fly.to, easeInOut(fly.t), dirVec);
      camera.position.copy(dirVec.multiplyScalar(camera.position.length()));
      if (fly.t >= 1) fly = null;
    } else if (!reducedMotion && performance.now() - state.lastInteract > 3500) {
      camera.position.applyAxisAngle(Y_AXIS, dt * 0.05); // 闲置时慢慢自转
    }

    layoutLabels();
    for (const m of state.markers) {
      const scale = 1 + 0.12 * Math.sin(elapsed * 2.2 + m.position.x);
      m.halo.scale.setScalar(scale);
    }

    for (const a of state.arcs) {
      const p = (elapsed * 0.22 + a.phase) % 1;
      const idx = p * (a.points.length - 1);
      const i0 = Math.floor(idx);
      const i1 = Math.min(a.points.length - 1, i0 + 1);
      a.dot.position.lerpVectors(a.points[i0], a.points[i1], idx - i0);
    }
  });

  // 区分点击与拖拽：位移小于 5px 才算点击
  const canvas = $('tv-canvas');
  let down = null;
  canvas.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY };
    state.lastInteract = performance.now();
    fly = null;
  });
  canvas.addEventListener('pointermove', () => {
    state.lastInteract = performance.now();
  });
  canvas.addEventListener('pointerup', (e) => {
    state.lastInteract = performance.now();
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    down = null;
    if (moved > 5) return;
    const hit = stage.pick(e.clientX, e.clientY, state.markers.map((m) => m.dot));
    if (!hit) return;
    const marker = hit.object.userData.marker;
    setTrip(marker.home ? '' : marker.trip);
  });

  updateHighlight();
  stage.start();
  // 样式表晚于脚本就绪时，标题区尺寸会量不准，加载完再量一次
  window.addEventListener('load', measureReserved);
}

// ---------- 照片墙 ----------

const observer = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      mountPhoto(entry.target);
    }
  },
  { rootMargin: '600px 0px' },
);

function findTrip(id) {
  return state.photos ? state.photos.trips.find((t) => t.id === id) : null;
}

function findMeta(id) {
  return meta.trips.find((t) => t.id === id) || null;
}

function mountPhoto(fig) {
  const trip = findTrip(fig.dataset.trip);
  const photo = trip && trip.photos[Number(fig.dataset.index)];
  if (!photo) return;
  const img = new Image();
  img.alt = photo.t || '';
  img.decoding = 'async';
  img.addEventListener('load', () => fig.classList.add('is-loaded'), { once: true });
  img.addEventListener('error', () => fig.classList.add('is-error'), { once: true });
  img.src = photo.url + THUMB;
  fig.appendChild(img);
}

// 每段只展示前 10 张，其余收进这块「更多」入口，点击跳到相册站对应的相册
function moreTile(trip) {
  const rest = trip.count - trip.photos.length;
  if (rest <= 0) return null;
  const info = findMeta(trip.id);
  const link = document.createElement('a');
  link.className = 'tv-more';
  link.href = info ? info.albumUrl : meta.source;
  link.target = '_blank';
  link.rel = 'noopener';
  link.setAttribute('aria-label', `在相册里看${trip.title}的全部 ${trip.count} 张照片`);
  const num = document.createElement('span');
  num.className = 'tv-more-num';
  num.textContent = `+${rest}`;
  const text = document.createElement('span');
  text.className = 'tv-more-text';
  text.textContent = `去相册看全部 ${trip.count} 张 →`;
  link.append(num, text);
  return link;
}

function renderGrids() {
  for (const trip of state.photos.trips) {
    const grid = document.querySelector(`.tv-grid[data-trip="${trip.id}"]`);
    if (!grid) continue;
    grid.textContent = '';
    trip.photos.forEach((photo, index) => {
      const fig = document.createElement('figure');
      fig.className = 'tv-item';
      fig.dataset.trip = trip.id;
      fig.dataset.index = String(index);
      fig.setAttribute('role', 'button');
      fig.setAttribute('tabindex', '0');
      fig.setAttribute('aria-label', photo.t ? `${photo.t}，点击看大图` : '照片，点击看大图');
      observer.observe(fig);
      grid.appendChild(fig);
    });
    const more = moreTile(trip);
    if (more) grid.appendChild(more);
  }
}

async function loadPhotos() {
  const grid = document.querySelector('.tv-grid');
  // 带内容哈希请求：photos.json 没有 Cache-Control，浏览器和 CDN 都会长期缓存。
  // 不带版本号就会出现「HTML 是新版、photos.json 还是旧版」—— 新区块有标题但照片墙空白。
  const url = meta.photosVersion
    ? `/js/travel/photos.json?v=${meta.photosVersion}`
    : '/js/travel/photos.json';
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.photos = await res.json();
    renderGrids();
  } catch (err) {
    console.warn('照片数据加载失败', err);
    if (grid) {
      grid.innerHTML = '<p class="tv-noscript">照片数据加载失败，可直接前往相册查看。</p>';
    }
  }
}

// ---------- 筛选 ----------

function setTrip(id, { flyToPlace = true } = {}) {
  state.trip = id;
  const trip = meta.trips.find((t) => t.id === id) || null;
  // 没有相册的旅行（count 0）只在地图上高亮，照片墙保持全部显示，否则会筛成空白
  const hasAlbum = !!trip && trip.count > 0;
  document.querySelectorAll('.tv-chip').forEach((chip) => {
    chip.setAttribute('aria-pressed', String(chip.dataset.trip === id));
  });
  document.querySelectorAll('.tv-trip').forEach((el) => {
    el.hidden = hasAlbum && el.dataset.trip !== id;
  });
  const hint = $('tv-hint');
  if (hint && !$('tv-stage').classList.contains('is-fallback')) {
    hint.textContent = !hasAlbum && trip ? `${trip.title}暂时还没有照片，照片墙先看其他旅行` : HINT;
  }
  if (flyToPlace) {
    const place = trip ? trip.places[0] : meta.home;
    if (place) flyTo(place.lat, place.lng);
  }
  updateHighlight();
}

// ---------- 灯箱 ----------

const lb = {
  root: $('tv-lightbox'),
  img: $('tv-lb-img'),
  count: $('tv-lb-count'),
  title: $('tv-lb-title'),
  desc: $('tv-lb-desc'),
  meta: $('tv-lb-meta'),
  link: $('tv-lb-link'),
  lastFocus: null,
  token: 0, // 每次换图递增，用来丢弃过期的加载结果
};

function shutter(v) {
  if (!v) return '';
  return v >= 1 ? `${v}s` : `1/${Math.round(1 / v)}s`;
}

function cameraName(p) {
  if (!p.model) return '';
  return p.make && !p.model.toLowerCase().startsWith(p.make.toLowerCase())
    ? `${p.make} ${p.model}`
    : p.model;
}

// 大图有 100 多 KB，点开到显示之间有空白：先转圈，图片解码完成再淡入
function setLightboxImage(src, alt) {
  const token = ++lb.token;
  lb.root.classList.add('is-loading');
  lb.root.classList.remove('is-ready', 'is-error');
  lb.img.alt = alt;
  lb.img.src = src;
  const finish = (ok) => {
    if (token !== lb.token) return; // 已经切到别的照片了
    lb.root.classList.remove('is-loading');
    lb.root.classList.add(ok ? 'is-ready' : 'is-error');
    if (ok) prefetchNeighbors();
  };
  if (typeof lb.img.decode === 'function') {
    lb.img.decode().then(() => finish(true), () => finish(false));
  } else {
    lb.img.addEventListener('load', () => finish(true), { once: true });
    lb.img.addEventListener('error', () => finish(false), { once: true });
  }
}

// 当前图出来之后顺手预取前后两张，左右切换就不用等
function prefetchNeighbors() {
  const trip = state.lb && findTrip(state.lb.trip);
  if (!trip || trip.photos.length < 2) return;
  const n = trip.photos.length;
  for (const delta of [1, -1]) {
    const photo = trip.photos[(state.lb.index + delta + n) % n];
    const img = new Image();
    img.src = photo.url + LARGE;
  }
}

function renderLightbox() {
  const { trip: tripId, index } = state.lb;
  const trip = findTrip(tripId);
  const photo = trip.photos[index];
  setLightboxImage(photo.url + LARGE, photo.t || '');
  lb.count.textContent = `${trip.title} · ${index + 1} / ${trip.photos.length}`;
  lb.title.textContent = photo.t || '';
  lb.desc.textContent = photo.c || '';
  lb.desc.hidden = !photo.c;
  const parts = [
    cameraName(photo),
    photo.lens,
    photo.fl ? `${Math.round(photo.fl)}mm` : '',
    photo.fn ? `ƒ/${photo.fn}` : '',
    shutter(photo.sh),
    photo.iso ? `ISO ${photo.iso}` : '',
    photo.at ? photo.at.slice(0, 10).replace(/-/g, '.') : '',
  ].filter(Boolean);
  lb.meta.textContent = parts.join(' · ');
  lb.link.href = PHOTO_PAGE + photo.id;
}

function openLightbox(tripId, index) {
  state.lb = { trip: tripId, index };
  renderLightbox();
  lb.lastFocus = document.activeElement;
  lb.root.hidden = false;
  document.body.classList.add('tv-lock');
  $('tv-lb-close').focus();
}

function closeLightbox() {
  if (lb.root.hidden) return;
  lb.root.hidden = true;
  lb.token++; // 让还在路上的加载结果作废
  lb.root.classList.remove('is-loading', 'is-ready', 'is-error');
  lb.img.removeAttribute('src');
  document.body.classList.remove('tv-lock');
  if (lb.lastFocus) lb.lastFocus.focus();
}

function stepLightbox(delta) {
  if (!state.lb) return;
  const trip = findTrip(state.lb.trip);
  const n = trip.photos.length;
  state.lb.index = (state.lb.index + delta + n) % n;
  renderLightbox();
}

function initLightbox() {
  document.addEventListener('click', (e) => {
    const fig = e.target.closest('.tv-item');
    if (fig) openLightbox(fig.dataset.trip, Number(fig.dataset.index));
  });
  document.addEventListener('keydown', (e) => {
    if (e.target.classList && e.target.classList.contains('tv-item') && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      openLightbox(e.target.dataset.trip, Number(e.target.dataset.index));
      return;
    }
    if (lb.root.hidden) return;
    if (e.key === 'Escape') closeLightbox();
    else if (e.key === 'ArrowLeft') stepLightbox(-1);
    else if (e.key === 'ArrowRight') stepLightbox(1);
  });
  $('tv-lb-close').addEventListener('click', closeLightbox);
  $('tv-lb-prev').addEventListener('click', () => stepLightbox(-1));
  $('tv-lb-next').addEventListener('click', () => stepLightbox(1));
  // 点背景空白处关闭
  lb.root.addEventListener('click', (e) => {
    if (e.target === lb.root) closeLightbox();
  });
}

// ---------- 启动 ----------

document.querySelectorAll('.tv-chip').forEach((chip) => {
  chip.addEventListener('click', () => setTrip(chip.dataset.trip));
});

initLightbox();
initStage();
loadPhotos();

window.__travel = { state, meta, get stage() { return stage; }, setTrip };
