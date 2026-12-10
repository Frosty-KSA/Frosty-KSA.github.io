// Interactive STL viewer (three.js, loaded only when a visitor taps "View 3D").
// Download shows real progress; parsing runs in a Web Worker; rendering only happens while something moves.
import * as THREE from '../../lib/three-0.170.0/three.module.min.js';
import { OrbitControls } from '../../lib/three-0.170.0/OrbitControls.js';

/**
 * Mount a viewer into `host` (an element with dir="ltr"). Returns { setWireframe, reset, dispose }.
 * onProgress(0–100) is called while downloading, onStage('parse') once the file is in. `signal` cancels.
 */
export async function mountStlViewer(host, url, { onProgress = () => {}, onStage = () => {}, signal, size = 0, accent = '#FF2D78' } = {}) {
  const buffer = await download(url, onProgress, signal, size);
  onStage('parse');
  const { positions, normals } = await parseInWorker(buffer, signal);
  if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const hasNormals = normals.some((v) => v !== 0);
  if (hasNormals) geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  else geometry.computeVertexNormals();
  geometry.rotateX(-Math.PI / 2); // CAD files are usually Z-up; three.js is Y-up
  geometry.center();
  geometry.computeBoundingSphere();
  const radius = geometry.boundingSphere.radius || 1;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.append(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  const material = new THREE.MeshStandardMaterial({ color: 0xc3c8d0, metalness: 0.2, roughness: 0.5, flatShading: !hasNormals });
  const mesh = new THREE.Mesh(geometry, material);
  scene.add(mesh);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 30), new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.35 }));
  scene.add(edges);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x30343c, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(1, 1.4, 1.2); scene.add(key);
  const rim = new THREE.DirectionalLight(new THREE.Color(accent), 1.1); rim.position.set(-1.2, 0.4, -1); scene.add(rim);
  const grid = new THREE.GridHelper(radius * 4, 20, accent, 0x555b66);
  grid.material.transparent = true; grid.material.opacity = 0.18;
  geometry.computeBoundingBox(); grid.position.y = geometry.boundingBox.min.y;
  scene.add(grid);

  const camera = new THREE.PerspectiveCamera(35, 1, radius / 100, radius * 100);
  const home = new THREE.Vector3(radius * 2.4, radius * 1.3, radius * 2.9);
  camera.position.copy(home);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minDistance = radius * 0.4; controls.maxDistance = radius * 12;

  let needsRender = true; let raf = 0; let visible = true;
  const resize = () => {
    const w = host.clientWidth; const h = host.clientHeight || w * 0.62;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); needsRender = true; kick();
  };
  const frame = () => {
    raf = 0;
    const moved = controls.update();
    if (moved || needsRender) { renderer.render(scene, camera); needsRender = false; }
    if (moved && visible) kick();
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  controls.addEventListener('change', () => { needsRender = true; kick(); });
  controls.addEventListener('start', kick);
  const ro = new ResizeObserver(resize); ro.observe(host);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) kick(); }); io.observe(host);
  resize();

  return {
    setWireframe(on) { material.wireframe = on; edges.visible = !on; needsRender = true; kick(); },
    reset() { camera.position.copy(home); controls.target.set(0, 0, 0); controls.update(); needsRender = true; kick(); },
    dispose() {
      ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); controls.dispose();
      geometry.dispose(); material.dispose(); edges.geometry.dispose(); edges.material.dispose(); renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

async function download(url, onProgress, signal, size) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  // content-length is the compressed size when the server gzips; the size from content.json is the real one
  const total = (res.headers.get('content-encoding') ? 0 : Number(res.headers.get('content-length'))) || size || 0;
  if (!res.body || !total) { const b = await res.arrayBuffer(); onProgress(100); return b; }
  const reader = res.body.getReader();
  const out = new Uint8Array(total); let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (got + value.length > out.length) { // server lied about length: fall back to growing buffer
      const bigger = new Uint8Array(Math.max(out.length * 2, got + value.length)); bigger.set(out.subarray(0, got)); return finish(bigger, got, value, reader, onProgress);
    }
    out.set(value, got); got += value.length;
    onProgress(Math.min(99, Math.round((got / total) * 100)));
  }
  onProgress(100);
  return out.buffer.slice(0, got);
}

async function finish(buf, got, value, reader, onProgress) {
  const chunks = [buf.subarray(0, got), value];
  for (;;) { const { done, value: v } = await reader.read(); if (done) break; chunks.push(v); }
  onProgress(100);
  return new Blob(chunks).arrayBuffer();
}

function parseInWorker(buffer, signal) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./stl.worker.js', import.meta.url), { type: 'module' });
    signal?.addEventListener('abort', () => { worker.terminate(); reject(new DOMException('Cancelled', 'AbortError')); }, { once: true });
    worker.onmessage = (e) => { worker.terminate(); e.data.ok ? resolve(e.data) : reject(new Error(e.data.error)); };
    worker.onerror = (e) => { worker.terminate(); reject(new Error(e.message || 'Worker failed')); };
    worker.postMessage({ buffer }, [buffer]);
  });
}
