/*
 * Name:         main.ts
 * Description:  StyleView scan viewer. Standalone Three.js page served at /viewer/.
 *               The app hosts it in a WebView (iOS/Android) or an iframe (web) so
 *               the scan and tattoo decals behave the same on every platform.
 *               Query: ?model=<same-origin path to a .usdz>
 *               Protocol: ViewerCommand / ViewerEvent, mirrored in
 *               styleview/src/services/viewerProtocol.ts.
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue. Block summaries kept on each section.
 * Preconditions:  three is bundled to viewer.js. The model URL is same-origin.
 * Postconditions: Posts "ready", then loads the model and applies tattoo commands.
 * Errors:       A bad model URL or a failed USDZ load emits modelError.
 *               A bad command emits error and does not throw out of the page.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import { USDZLoader } from 'three/examples/jsm/loaders/USDZLoader.js';

export type DecalInfo = { decalId: string; tattooId: string; size: number; rotation: number; opacity: number };

type ViewerCommand =
  | { type: 'addTattoo'; id: string; dataUrl: string }
  | { type: 'armTattoo'; id: string | null }
  | { type: 'selectDecal'; decalId: string | null }
  | { type: 'updateDecal'; decalId: string; size?: number; rotation?: number; opacity?: number }
  | { type: 'removeDecal'; decalId: string }
  | { type: 'clearDecals' };

type ViewerEvent =
  | { type: 'ready' }
  | { type: 'modelLoaded' }
  | { type: 'modelError'; message: string }
  | { type: 'decalPlaced'; decal: DecalInfo }
  | { type: 'decalSelected'; decal: DecalInfo | null }
  | { type: 'decalRemoved'; decalId: string }
  | { type: 'error'; message: string };

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage(msg: string): void };
    __styleviewReceive?: (json: string) => void;
  }
}

const DEFAULT_SIZE = 0.1; // metres (Object Capture output is in metres)
const MIN_SIZE = 0.02;
const MAX_SIZE = 0.5;
const TAP_MAX_MOVE = 8; // px
const TAP_MAX_MS = 450;

// ---------- messaging ----------
/** Send one event to the React Native WebView, or to the parent iframe. */
function emit(ev: ViewerEvent) {
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(ev));
  else if (window.parent !== window) window.parent.postMessage({ source: 'styleview-viewer', ...ev }, '*');
}

const statusEl = document.getElementById('status')!;
/** Overlay text. An empty string hides the status layer. */
function setStatus(text: string, isError = false) {
  statusEl.textContent = text;
  statusEl.classList.toggle('error', isError);
  statusEl.style.display = text ? 'flex' : 'none';
}

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#12141a');
scene.add(new THREE.AmbientLight(0xffffff, 0.65));
const sun = new THREE.DirectionalLight(0xffffff, 1.1);
sun.position.set(3, 5, 2);
scene.add(sun);
const fill = new THREE.DirectionalLight(0xffffff, 0.4);
fill.position.set(-3, 2, -2);
scene.add(fill);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.01, 100);
camera.position.set(0, 0.5, 2.2);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.target.set(0, 0.4, 0);

let needsRender = true;
controls.addEventListener('change', () => (needsRender = true));
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  needsRender = true;
});
renderer.setAnimationLoop(() => {
  controls.update();
  if (needsRender) {
    renderer.render(scene, camera);
    needsRender = false;
  }
});

// ---------- model ----------
const modelMeshes: THREE.Mesh[] = [];

/** Same-origin model path from ?model=. Cross-origin URLs are refused. */
function resolveModelUrl(): string | null {
  const raw = new URLSearchParams(location.search).get('model');
  if (!raw) return null;
  const url = new URL(raw, location.href);
  // Only load scans from this backend.
  return url.origin === location.origin ? url.href : null;
}

/** Load the USDZ, center it, and frame the camera on its bounding sphere. */
async function loadModel() {
  const url = resolveModelUrl();
  if (!url) {
    setStatus('No scan to show.', true);
    emit({ type: 'modelError', message: 'Missing or invalid model URL' });
    return;
  }
  try {
    const model = await new USDZLoader().loadAsync(url);
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    // Block: move the mesh so orbit controls rotate around its middle.
    model.position.sub(center);
    scene.add(model);
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) modelMeshes.push(o as THREE.Mesh);
    });

    // Block: pull the camera back until the whole bounding sphere fits the view.
    const radius = box.getBoundingSphere(new THREE.Sphere()).radius || 1;
    const dist = (radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.05;
    camera.position.set(0, radius * 0.1, dist);
    camera.near = dist / 100;
    camera.far = dist * 10;
    camera.updateProjectionMatrix();
    controls.target.set(0, 0, 0);
    controls.minDistance = radius * 0.3;
    controls.maxDistance = dist * 3;
    controls.update();
    needsRender = true;
    setStatus('');
    emit({ type: 'modelLoaded' });
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Could not load scan';
    setStatus(`Could not load scan: ${message}`, true);
    emit({ type: 'modelError', message });
  }
}

// ---------- tattoos & decals ----------
type Decal = DecalInfo & {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  target: THREE.Mesh;
  point: THREE.Vector3;
  normal: THREE.Vector3;
};

const textures = new Map<string, THREE.Texture>();
const decals = new Map<string, Decal>();
let armedTattoo: string | null = null;
let selected: Decal | null = null;
let decalSeq = 0;

function info(d: Decal): DecalInfo {
  return { decalId: d.decalId, tattooId: d.tattooId, size: d.size, rotation: d.rotation, opacity: d.opacity };
}

/** Decode a tattoo image and refresh any decal that already uses this id. */
function addTattoo(id: string, dataUrl: string) {
  new THREE.TextureLoader().load(
    dataUrl,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      textures.get(id)?.dispose();
      textures.set(id, tex);
      // Refresh decals already using this tattoo (e.g. re-sent after app restart).
      for (const d of decals.values()) {
        if (d.tattooId === id) {
          d.mesh.material.map = tex;
          d.mesh.material.needsUpdate = true;
          rebuild(d);
        }
      }
    },
    undefined,
    () => emit({ type: 'error', message: `Could not load tattoo image ${id}` }),
  );
}

/** Width / height of the tattoo image. 1 until the texture has loaded. */
function aspectOf(tattooId: string): number {
  const img = textures.get(tattooId)?.image as { width?: number; height?: number } | undefined;
  return img?.width && img?.height ? img.width / img.height : 1;
}

/** (Re)project the decal onto its target mesh from the stored hit point/normal. */
function rebuild(d: Decal) {
  const helper = new THREE.Object3D();
  helper.position.copy(d.point);
  helper.lookAt(d.point.clone().add(d.normal));
  helper.rotateZ(d.rotation);
  const aspect = aspectOf(d.tattooId);
  const w = aspect >= 1 ? d.size : d.size * aspect;
  const h = aspect >= 1 ? d.size / aspect : d.size;
  // Shallow projection depth so the tattoo doesn't bleed onto the far side of thin limbs.
  const geometry = new DecalGeometry(d.target, d.point, helper.rotation, new THREE.Vector3(w, h, d.size * 0.6));
  d.mesh.geometry.dispose();
  d.mesh.geometry = geometry;
  d.mesh.material.opacity = d.opacity;
  needsRender = true;
}

/** Stick a new tattoo on the mesh that the ray hit. */
function placeDecal(tattooId: string, hit: THREE.Intersection) {
  const tex = textures.get(tattooId);
  if (!tex || !hit.face) return;
  const target = hit.object as THREE.Mesh;
  const normal = hit.face.normal.clone().transformDirection(target.matrixWorld);
  const material = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    roughness: 0.85,
    metalness: 0,
  });
  const d: Decal = {
    decalId: `decal-${++decalSeq}`,
    tattooId,
    size: DEFAULT_SIZE,
    rotation: 0,
    opacity: 0.92,
    mesh: new THREE.Mesh(new THREE.BufferGeometry(), material),
    target,
    point: hit.point.clone(),
    normal,
  };
  d.mesh.renderOrder = decals.size + 1;
  scene.add(d.mesh);
  decals.set(d.decalId, d);
  rebuild(d);
  selected = d;
  emit({ type: 'decalPlaced', decal: info(d) });
}

/** Move an existing tattoo to a new hit, keeping its size and rotation. */
function moveDecal(d: Decal, hit: THREE.Intersection) {
  if (!hit.face) return;
  d.target = hit.object as THREE.Mesh;
  d.point.copy(hit.point);
  d.normal.copy(hit.face.normal).transformDirection(d.target.matrixWorld);
  rebuild(d);
  emit({ type: 'decalSelected', decal: info(d) });
}

/** Remove one tattoo mesh and tell the app it is gone. */
function removeDecal(id: string) {
  const d = decals.get(id);
  if (!d) return;
  scene.remove(d.mesh);
  d.mesh.geometry.dispose();
  d.mesh.material.dispose();
  decals.delete(id);
  if (selected === d) selected = null;
  needsRender = true;
  emit({ type: 'decalRemoved', decalId: id });
}

// Coalesce slider spam: only rebuild once per frame per decal.
const pending = new Set<Decal>();
function scheduleRebuild(d: Decal) {
  if (pending.size === 0) {
    requestAnimationFrame(() => {
      pending.forEach(rebuild);
      pending.clear();
    });
  }
  pending.add(d);
}

/** Apply one command from the app. Unknown fields are ignored by the switch. */
function handle(cmd: ViewerCommand) {
  switch (cmd.type) {
    case 'addTattoo':
      addTattoo(cmd.id, cmd.dataUrl);
      break;
    case 'armTattoo':
      armedTattoo = cmd.id;
      break;
    case 'selectDecal':
      selected = cmd.decalId ? (decals.get(cmd.decalId) ?? null) : null;
      emit({ type: 'decalSelected', decal: selected ? info(selected) : null });
      break;
    case 'updateDecal': {
      const d = decals.get(cmd.decalId);
      if (!d) return;
      if (cmd.size !== undefined) d.size = THREE.MathUtils.clamp(cmd.size, MIN_SIZE, MAX_SIZE);
      if (cmd.rotation !== undefined) d.rotation = cmd.rotation;
      if (cmd.opacity !== undefined) {
        d.opacity = THREE.MathUtils.clamp(cmd.opacity, 0.1, 1);
        d.mesh.material.opacity = d.opacity;
        needsRender = true;
      }
      if (cmd.size !== undefined || cmd.rotation !== undefined) scheduleRebuild(d);
      break;
    }
    case 'removeDecal':
      removeDecal(cmd.decalId);
      break;
    case 'clearDecals':
      [...decals.keys()].forEach(removeDecal);
      break;
  }
}

// ---------- tap handling (tap vs. orbit drag) ----------
const raycaster = new THREE.Raycaster();
let down: { x: number; y: number; t: number } | null = null;

renderer.domElement.addEventListener('pointerdown', (e) => {
  down = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
});
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || !e.isPrimary) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
  const quick = performance.now() - down.t < TAP_MAX_MS;
  down = null;
  if (moved > TAP_MAX_MOVE || !quick) return;
  onTap(e.clientX, e.clientY);
});

/** Raycast the tap. Select a tattoo, deselect, place the armed tattoo, or move the selection. */
function onTap(x: number, y: number) {
  const rect = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);

  // 1. Tapping an existing tattoo selects it.
  const decalHit = raycaster.intersectObjects([...decals.values()].map((d) => d.mesh), false)[0];
  const modelHit = raycaster.intersectObjects(modelMeshes, false)[0];
  if (decalHit && (!modelHit || decalHit.distance <= modelHit.distance + 1e-3)) {
    selected = [...decals.values()].find((d) => d.mesh === decalHit.object) ?? null;
    emit({ type: 'decalSelected', decal: selected ? info(selected) : null });
    return;
  }
  if (!modelHit) {
    // 2. Tapping empty space deselects.
    if (selected) {
      selected = null;
      emit({ type: 'decalSelected', decal: null });
    }
    return;
  }
  // 3. Armed tattoo → place a new one. 4. Otherwise move the selected tattoo here.
  if (armedTattoo && textures.has(armedTattoo)) {
    placeDecal(armedTattoo, modelHit);
    armedTattoo = null;
  } else if (selected) {
    moveDecal(selected, modelHit);
  }
}

// ---------- boot ----------
window.__styleviewReceive = (json: string) => {
  try {
    handle(JSON.parse(json) as ViewerCommand);
  } catch (e) {
    emit({ type: 'error', message: e instanceof Error ? e.message : 'Bad command' });
  }
};
window.addEventListener('message', (e) => {
  if (e.source !== window.parent || window.parent === window) return;
  const data = e.data;
  if (data && typeof data === 'object' && typeof data.type === 'string') handle(data as ViewerCommand);
});

emit({ type: 'ready' });
void loadModel();
