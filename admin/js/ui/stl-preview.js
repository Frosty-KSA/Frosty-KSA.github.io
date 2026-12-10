// STL helpers for the admin: size/triangle check and a rendered preview image (so visitors see the real part
// before they choose to download the 3D model).
import { fileUrl } from '../state.js';

export const HEAVY_TRIANGLES = 500000;

async function bufferOf(path) {
  const r = await fetch(fileUrl(path));
  if (!r.ok) throw new Error(`Could not read ${path.split('/').pop()} (${r.status}).`);
  return r.arrayBuffer();
}

/** { bytes, triangles } of a (binary, after upload) STL. */
export async function stlInfo(path) {
  const buf = await bufferOf(path);
  const triangles = buf.byteLength >= 84 ? new DataView(buf).getUint32(80, true) : 0;
  return { bytes: buf.byteLength, triangles: 84 + triangles * 50 === buf.byteLength ? triangles : null };
}

function parse(buffer) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('../../../js/site/stl.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => { w.terminate(); e.data.ok ? resolve(e.data) : reject(new Error(e.data.error)); };
    w.onerror = (e) => { w.terminate(); reject(new Error(e.message || 'Could not read the model.')); };
    w.postMessage({ buffer }, [buffer]);
  });
}

/** Render the model from the viewer's starting angle on a transparent background. Resolves a PNG Blob. */
export async function renderPreview(path, { width = 1600, height = 900, accent = '#FF2D78' } = {}) {
  const THREE = await import('../../../lib/three-0.170.0/three.module.min.js');
  const { positions, normals } = await parse(await bufferOf(path));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const hasNormals = normals.some((v) => v !== 0);
  if (hasNormals) geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3)); else geometry.computeVertexNormals();
  geometry.rotateX(-Math.PI / 2); geometry.center(); geometry.computeBoundingSphere();
  const radius = geometry.boundingSphere.radius || 1;

  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(width, height, false); renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const material = new THREE.MeshStandardMaterial({ color: 0xc3c8d0, metalness: 0.2, roughness: 0.5, flatShading: !hasNormals });
  scene.add(new THREE.Mesh(geometry, material));
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 30), new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.35 }));
  scene.add(edges);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x30343c, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(1, 1.4, 1.2); scene.add(key);
  const rim = new THREE.DirectionalLight(new THREE.Color(accent), 1.1); rim.position.set(-1.2, 0.4, -1); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(35, width / height, radius / 100, radius * 100);
  camera.position.set(radius * 2.4, radius * 1.3, radius * 2.9); camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  geometry.dispose(); material.dispose(); edges.geometry.dispose(); edges.material.dispose(); renderer.dispose();
  renderer.forceContextLoss?.();
  if (!blob) throw new Error('The browser could not create the image.');
  return blob;
}
