import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const COMPANION_ROOT = 'D:\\Victor\\apps\\desktop-companion';
const RENDER_DIR = path.join(COMPANION_ROOT, 'tools', 'glb_render');
const OUT_ANIM_DIR = path.join(COMPANION_ROOT, 'pet_bundle', 'animations');
const GLB_PATH = 'D:\\Victor\\apps\\web\\public\\retargeted_animations.glb';
const THREE_DIR = 'D:\\Victor\\node_modules\\three';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

// Authentic GLB clip mapping for all 8 AI states + 11 Showcase actions
const STATE_SPECS = [
  // Core AI communication states
  { state: 'idle',          clip: 'Idle_A',           frames: 16, loop: true,  yaw: 8,  rim: 0x28d6ff },
  { state: 'listening',     clip: 'Idle_Listening',   frames: 16, loop: true,  yaw: 0,  rim: 0x00f0ff },
  { state: 'thinking',      clip: 'Meditate',         frames: 16, loop: true,  yaw: 6,  rim: 0xa855f7 },
  { state: 'speaking',      clip: 'Idle_Talking',     frames: 16, loop: true,  yaw: 4,  rim: 0x10e1a5 },
  { state: 'notification',  clip: 'Greeting',         frames: 16, loop: false, yaw: 0,  rim: 0xfbbf24 },
  { state: 'success',       clip: 'Victory',          frames: 16, loop: false, yaw: 0,  rim: 0x10d782 },
  { state: 'error',         clip: 'Dizzy',            frames: 16, loop: false, yaw: 0,  rim: 0xf43f5e },
  { state: 'offline',       clip: 'Sleeping',         frames: 12, loop: true,  yaw: 18, rim: 0x64748b },
  { state: 'running-right', clip: 'Walk',             frames: 16, loop: true,  yaw: 52, rim: 0x28d6ff },

  // Dedicated Phase 3.7 Showcase actions
  { state: 'sleeping',      clip: 'Sleeping',         frames: 12, loop: true,  yaw: 18, rim: 0x64748b },
  { state: 'wake-up',       clip: 'LayToIdle',        frames: 16, loop: false, yaw: 14, rim: 0x38bdf8 },
  { state: 'walking',       clip: 'Walk',             frames: 16, loop: true,  yaw: 48, rim: 0x28d6ff },
  { state: 'running',       clip: 'Jog',              frames: 16, loop: true,  yaw: 48, rim: 0x22d3ee },
  { state: 'working',       clip: 'Fixing_Kneeling',  frames: 18, loop: true,  yaw: 24, rim: 0xf59e0b },
  { state: 'sitting',       clip: 'Sitting_Idle',     frames: 16, loop: true,  yaw: 20, rim: 0x60a5fa },
  { state: 'looking',       clip: 'Confused',         frames: 16, loop: true,  yaw: 0,  rim: 0xc084fc },
  { state: 'waving',        clip: 'Help_One_Arm',     frames: 16, loop: false, yaw: 0,  rim: 0x34d399 },
  { state: 'dancing',       clip: 'Dance_Charleston', frames: 18, loop: true,  yaw: 0,  rim: 0xf472b6 },
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let filePath = null;
      if (urlPath === '/' || urlPath === '/renderer.html') {
        filePath = path.join(RENDER_DIR, 'renderer.html');
      } else if (urlPath === '/models/retargeted_animations.glb') {
        filePath = GLB_PATH;
      } else if (urlPath.startsWith('/three/')) {
        const rel = urlPath.slice('/three/'.length).replace(/\.\./g, '');
        filePath = path.join(THREE_DIR, rel);
      }
      if (!filePath || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function waitForJson(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 1;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(String(evt.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  async send(method, params = {}) {
    await this.ready;
    const id = this.id++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || 'JS eval error');
    }
    return res.result?.value;
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function main() {
  const { server, port } = await startServer();
  const cdpPort = 9222 + Math.floor(Math.random() * 500);
  const profileDir = path.join(RENDER_DIR, '.chrome-profile');
  fs.mkdirSync(profileDir, { recursive: true });

  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--window-size=400,400',
    `http://127.0.0.1:${port}/renderer.html`,
  ], { stdio: 'ignore' });

  let cdp = null;
  try {
    const targets = await waitForJson(`http://127.0.0.1:${cdpPort}/json/list`, 15000);
    const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (!page) throw new Error('No debuggable Chrome page found');

    cdp = new CdpClient(page.webSocketDebuggerUrl);
    await cdp.send('Runtime.enable');

    // Wait for GLB to finish loading inside Three.js
    const start = Date.now();
    let status = null;
    while (Date.now() - start < 45000) {
      status = await cdp.eval('window.__victorRender ? window.__victorRender.status() : null');
      if (status?.error) throw new Error('GLB load failed: ' + status.error);
      if (status?.ready) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!status?.ready) throw new Error('Timed out waiting for GLB load');
    console.log(`GLB loaded in headless Chrome! Clips available: ${status.clipCount}`);

    // Clean old generated frames
    fs.rmSync(OUT_ANIM_DIR, { recursive: true, force: true });
    fs.mkdirSync(OUT_ANIM_DIR, { recursive: true });

    const manifestStates = {};
    for (const spec of STATE_SPECS) {
      const stateDir = path.join(OUT_ANIM_DIR, spec.state);
      fs.mkdirSync(stateDir, { recursive: true });
      const durationSec = await cdp.eval(`window.__victorRender.getClipDuration(${JSON.stringify(spec.clip)})`);
      const frameMs = durationSec > 0
        ? Math.max(45, Math.min(220, Math.round((durationSec * 1000) / spec.frames)))
        : 100;
      const files = [];
      const durationsMs = [];
      for (let i = 0; i < spec.frames; i++) {
        const t = i / spec.frames;
        const dataUrl = await cdp.eval(
          `window.__victorRender.renderFrame(${JSON.stringify(spec.clip)}, ${t}, ${spec.yaw}, ${spec.rim}, 0.90)`
        );
        if (!dataUrl || !dataUrl.startsWith('data:image/webp;base64,')) {
          throw new Error(`Failed to render WebP for ${spec.state} frame ${i + 1}`);
        }
        const buf = Buffer.from(dataUrl.slice('data:image/webp;base64,'.length), 'base64');
        const fname = `${String(i + 1).padStart(3, '0')}.webp`;
        fs.writeFileSync(path.join(stateDir, fname), buf);
        files.push(`animations/${spec.state}/${fname}`);
        durationsMs.push(frameMs);
      }
      manifestStates[spec.state] = {
        files,
        durationsMs,
        loop: spec.loop,
        sourceClip: spec.clip,
        sourceClipDurationSec: Number(durationSec.toFixed(3)),
      };
      console.log(`Rendered ${spec.state} <- GLB clip '${spec.clip}' (${spec.frames} WebP frames, ${durationSec.toFixed(2)}s @ ${frameMs}ms/frame)`);
    }

    manifestStates['running-left'] = {
      files: [],
      durationsMs: manifestStates['running-right'].durationsMs,
      loop: true,
      mirrorOf: 'running-right',
      sourceClip: 'Walk (mirrored)',
    };

    const manifest = {
      id: 'victor-noctis',
      displayName: 'Victor Noctis',
      description: 'Authentic 3D-rendered Victor Noctis wolf companion (rendered from retargeted_animations.glb)',
      frameWidth: 256,
      frameHeight: 320,
      scale: 0.78,
      screenMargin: 24,
      clickThreshold: 7,
      ambientIntervalMs: 28000,
      clickActions: ['notification', 'listening', 'thinking'],
      ambientActions: ['listening', 'thinking', 'notification'],
      states: manifestStates,
    };
    fs.writeFileSync(
      path.join(COMPANION_ROOT, 'pet_bundle', 'desktop_pet.json'),
      JSON.stringify(manifest, null, 2) + '\n',
      'utf8'
    );
    console.log('Wrote updated pet_bundle/desktop_pet.json');
  } finally {
    if (cdp) cdp.close();
    chrome.kill('SIGKILL');
    server.close();
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
