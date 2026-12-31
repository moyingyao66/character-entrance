#!/usr/bin/env node
// 角色出场：建工程、检查、自查图、导出。只用 Node 自带模块；渲染由当前文件夹里的 engine/（Remotion）完成。
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = process.cwd(), ENGINE = path.join(ROOT, 'engine'), WIN = process.platform === 'win32';
const die = (m) => { console.error('✗ ' + m); process.exit(1); };
const say = (m) => console.log(m);
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { die(`${path.relative(ROOT, p)} 读不了：${e.message}`); } };

/* ---------- 调用 Remotion ---------- */
const CLI = path.join(ENGINE, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
const remotion = (args, opt = {}) => {
  if (!fs.existsSync(CLI)) die('还没装渲染引擎。先在工作文件夹里运行：node <skill>/scripts/entrance.mjs init');
  return spawnSync(process.execPath, [CLI, ...args], { cwd: ENGINE, stdio: 'inherit', maxBuffer: 1 << 29, ...opt });
};
const browser = () => (process.env.ENTRANCE_BROWSER ? [`--browser-executable=${process.env.ENTRANCE_BROWSER}`, '--chrome-mode=chrome-for-testing'] : []);

/* ---------- 图片：读 PNG 的尺寸和透明度 ---------- */
function readPng(file, pixels = false) {
  const b = Buffer.isBuffer(file) ? file : fs.readFileSync(file);
  if (b.readUInt32BE(0) !== 0x89504e47) return { bad: '不是 PNG' };
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), depth = b[24], type = b[25], lace = b[28];
  if (type !== 6 && type !== 4 && type !== 3) return { w, h, opaque: true };
  if (type !== 6 || depth !== 8 || lace) return { w, h, unread: true };
  const parts = [];
  for (let o = 8; o < b.length;) { const n = b.readUInt32BE(o); if (b.toString('latin1', o + 4, o + 8) === 'IDAT') parts.push(b.subarray(o + 8, o + 8 + n)); o += n + 12; }
  const raw = zlib.inflateSync(Buffer.concat(parts)), stride = w * 4, px = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride;
    for (let i = 0; i < stride; i++) {
      const A = i >= 4 ? px[dst + i - 4] : 0, B = y ? px[dst + i - stride] : 0, C = i >= 4 && y ? px[dst + i - stride - 4] : 0;
      let add = 0;
      if (ft === 1) add = A; else if (ft === 2) add = B; else if (ft === 3) add = (A + B) >> 1;
      else if (ft === 4) { const p = A + B - C, a = Math.abs(p - A), bb = Math.abs(p - B), c = Math.abs(p - C); add = a <= bb && a <= c ? A : bb <= c ? B : C; }
      px[dst + i] = (raw[src + i] + add) & 255;
    }
  }
  if (pixels) return { w, h, px };
  let bottom = -1, clear = 0, left = w, right = -1, leftY = 0, rightY = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (px[y * stride + x * 4 + 3] > 40) { bottom = y; if (x < left) { left = x; leftY = y; } if (x > right) { right = x; rightY = y; } } else clear++; }
  return { w, h, left: left / w, right: (right + 1) / w, leftUp: 1 - leftY / h, rightUp: 1 - rightY / h, opaque: clear < w * h * 0.02, bottomGap: (h - 1 - bottom) / h };
}

function writePng(file, w, h, px) {
  const chunk = (t, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, d.length + 8)), d.length + 8); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 6;
  const raw = Buffer.alloc(h * (w * 4 + 1)); for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; px.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/* ---------- 字幕 ---------- */
const sec = (s) => { const m = s.trim().match(/(?:(\d+):)?(\d+):(\d+)[,.](\d+)/); return m ? +(m[1] ?? 0) * 3600 + +m[2] * 60 + +m[3] + +`0.${m[4]}` : NaN; };
const stamp = (t) => { const ms = Math.round(t * 1000), p = (n, k = 2) => String(n).padStart(k, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
function readSrt(file) {
  return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r/g, '').split(/\n\s*\n/).map((blk) => {
    const L = blk.trim().split('\n'), i = L.findIndex((x) => x.includes('-->'));
    if (i < 0) return null;
    const [a, b] = L[i].split('-->').map(sec);
    return { a, b, text: L.slice(i + 1).join(' ').trim() };
  }).filter((c) => c && c.text && Number.isFinite(c.a) && Number.isFinite(c.b));
}
/** 找到某个词念出来的时间：在它那一条字幕里按字数比例估算 */
function findWord(cues, word, after) {
  for (const c of cues) {
    for (let i = c.text.indexOf(word); i >= 0; i = c.text.indexOf(word, i + 1)) {
      const t = c.a + ((c.b - c.a) * i) / c.text.length;
      if (t >= after - 0.05) return t;
    }
  }
  return null;
}

/* ---------- 声音 ---------- */
function wav(file, samples, rate = 24000) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32000), 44 + i * 2));
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, b);
}
function makeSfx(dir) {
  const R = 24000, make = (d, fn) => Array.from({ length: Math.round(d * R) }, (_, i) => fn(i / R));
  let ph = 0;
  wav(path.join(dir, 'pop.wav'), make(0.12, (t) => { ph += (2 * Math.PI * (300 + 700 * (t / 0.12))) / R; return Math.sin(ph) * Math.exp(-t * 28) * Math.min(1, t * 400) * 0.8; }), R);
  let lp = 0, seed = 7;
  wav(path.join(dir, 'whoosh.wav'), make(0.55, (t) => { seed = (seed * 16807) % 2147483647; const n = (seed / 2147483647) * 2 - 1, e = Math.sin((Math.PI * t) / 0.55) ** 2; lp += (n - lp) * (0.04 + 0.22 * e); return lp * e * 0.9; }), R);
}
/** 解码成 16k 单声道，返回采样 */
function pcm(file) {
  const tmp = path.join(path.dirname(file), '_auto', 'voice.pcm.wav');
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  const r = remotion(['ffmpeg', '-y', '-i', file, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', tmp], { stdio: 'pipe' });
  if (r.status !== 0 || !fs.existsSync(tmp)) die(`音频读不了：${file}\n${String(r.stderr).slice(-400)}`);
  const b = fs.readFileSync(tmp); fs.rmSync(tmp);
  let o = 12; while (b.toString('latin1', o, o + 4) !== 'data') o += 8 + b.readUInt32LE(o + 4);
  return new Int16Array(b.buffer.slice(b.byteOffset + o + 8, b.byteOffset + b.length - ((b.length - o - 8) % 2)));
}
function mouthLevels(samples, fps, frames) {
  const n = 16000 / fps, rms = Array.from({ length: frames }, (_, f) => { let s = 0, k = 0; for (let i = Math.floor(f * n); i < Math.min(samples.length, (f + 1) * n); i++, k++) s += samples[i] ** 2; return k ? Math.sqrt(s / k) : 0; });
  const loud = [...rms].filter((x) => x > 0).sort((a, b) => a - b), top = loud[Math.floor(loud.length * 0.9)] || 1;
  // 说话时音量一直偏高，光看音量嘴会合不上：再跟前后约 0.2 秒的平均比，低谷就闭嘴
  const out = rms.map((v, f) => { const w = rms.slice(Math.max(0, f - 3), f + 4), avg = w.reduce((a, b) => a + b, 0) / w.length; return v > top * 0.18 && v >= avg * 0.92 ? 1 : 0; });
  for (let i = 1; i < out.length - 1; i++) if (out[i - 1] === out[i + 1]) out[i] = out[i - 1]; // 去掉只闪一帧的
  return out;
}

/* ---------- 读 scene.json，换算成帧 ---------- */
const isImage = (s) => /\.(png|jpe?g|webp|gif|svg)$/i.test(s);
function build(dir, { quiet = false } = {}) {
  const errs = [], warns = [], info = [], E = (m) => errs.push(m), W = (m) => warns.push(m);
  const sc = readJson(path.join(dir, 'scene.json')), has = (f) => f && fs.existsSync(path.join(dir, f));
  const need = (f, who) => { if (!has(f)) E(`${who}：找不到文件 ${f}`); return has(f); };
  const [W0, H0] = sc.size ?? [1920, 1080], fps = sc.fps ?? 30, F = (t) => Math.round(t * fps), tall = H0 > W0;
  const cues = sc.srt && need(sc.srt, '字幕') ? readSrt(path.join(dir, sc.srt)) : [];
  if (sc.srt && has(sc.srt) && !cues.length) E(`字幕 ${sc.srt} 里没有读到内容`);
  if (sc.font) need(sc.font, '字体');
  const perLine = Math.floor((W0 * 0.9) / Math.min(H0 * 0.052, W0 * 0.052)), long = cues.filter((c) => [...c.text].length > perLine);
  if (sc.subtitles !== false && long.length) W(`${long.length} 条字幕超过 ${perLine} 个字会折成两行，容易压到角色。拆短，比如「${long[0].text}」`);
  let samples = null;
  if (sc.audio && need(sc.audio, '配音')) samples = pcm(path.join(dir, sc.audio));
  const total = sc.duration ?? (samples ? samples.length / 16000 + 0.3 : cues.length ? cues.at(-1).b + 0.5 : null);
  if (!total) { E('不知道成片多长：给 audio、srt 或 duration 其中一个'); }
  const when = (v, after, who) => {
    if (typeof v === 'number') return v;
    if (typeof v !== 'string') { E(`${who}：缺少时间，写秒数，或写字幕里的一个词`); return after; }
    const t = findWord(cues, v, after);
    if (t === null) { E(`${who}：从 ${after.toFixed(2)} 秒往后，字幕里找不到「${v}」`); return after; }
    return t;
  };

  // 角色
  const poses = {}, cdir = sc.character ?? 'character';
  let ch = { poses: {} };
  if ((sc.shots ?? []).some((s) => s.actors?.length)) {
    if (need(path.posix.join(cdir, 'character.json'), '角色')) ch = readJson(path.join(dir, cdir, 'character.json'));
  }
  // 角色带走画面时用哪个姿势：写了 leavePose 用它，没写就依次找同名姿势、point
  const haulPose = (s) => (['pull', 'push'].includes(s.leave) ? s.leavePose ?? [s.leave, 'point'].find((n) => ch.poses?.[n]) : undefined);
  const used = new Set((sc.shots ?? []).flatMap((s) => [haulPose(s)].filter(Boolean).concat( (s.actors ?? []).flatMap((a) => (a.poses ?? []).map((p) => p.pose)))));
  for (const [name, d] of Object.entries(ch.poses ?? {})) {
    if (!used.has(name)) continue;
    const at = (f) => path.posix.join(cdir, f), who = `姿势 ${name}`;
    if (!need(at(d.src), who)) continue;
    const g = readPng(path.join(dir, at(d.src)));
    if (g.bad) { E(`${who}：${d.src} ${g.bad}，姿势图要用透明底 PNG`); continue; }
    if (g.opaque) E(`${who}：${d.src} 不是透明底。先抠图，画出来的棋盘格不算透明`);
    if (g.unread) W(`${who}：${d.src} 的 PNG 格式没法自动检查透明底，自己看一眼`);
    if (d.body === 'full' && g.bottomGap > 0.02) W(`${who}：脚底下空了 ${(g.bottomGap * 100).toFixed(0)}%，站着会像浮起来。把下面裁掉`);
    if (!['full', 'half'].includes(d.body)) E(`${who}：character.json 里要写 body: "full"（全身）或 "half"（半身）`);
    if (Math.min(g.w, g.h) < 500) W(`${who}：图只有 ${g.w}×${g.h}，放大会糊`);
    for (const k of ['open', 'blink']) if (d[k] && need(at(d[k]), `${who} 的 ${k}`)) { const o = readPng(path.join(dir, at(d[k]))); if (o.w !== g.w || o.h !== g.h) E(`${who}：${d[k]} 和 ${d.src} 尺寸不一样`); }
    poses[name] = { src: at(d.src), open: d.open && has(at(d.open)) ? at(d.open) : undefined, blink: d.blink && has(at(d.blink)) ? at(d.blink) : undefined, body: d.body, w: g.w, h: g.h, left: g.left ?? 0, right: g.right ?? 1, leftUp: g.leftUp ?? 0.5, rightUp: g.rightUp ?? 0.5 };
  }

  // 镜头
  const list = sc.shots ?? []; if (!list.length) E('shots 是空的');
  const starts = []; list.forEach((s, i) => starts.push(i === 0 ? 0 : when(s.start, starts[i - 1] ?? 0, `镜头 ${s.id ?? i + 1} 的 start`)));
  const HAUL = { pull: 0.7, push: 0.9 }; let busy = 0; // busy：上一镜的角色还在画面里带路，到这一秒才走完
  let onStage = 0; const ids = new Set();
  const shots = list.map((s, i) => {
    const id = s.id ?? `S${String(i + 1).padStart(2, '0')}`, start = starts[i], end = starts[i + 1] ?? total ?? start + 1, who = `镜头 ${id}`;
    if (ids.has(id)) E(`${who}：编号重复`); ids.add(id);
    if (end <= start) E(`${who}：结束时间不晚于开始时间`);
    if (s.world) need(s.world, `${who} 的 world`);
    let source;
    if (s.source) {
      const box = s.source.box ?? [0, 0, 100, 100], image = isImage(s.source.src ?? ''), prev = list[i - 1]?.source;
      if (!s.source.src) E(`${who}：source 缺 src`); else need(s.source.src, `${who} 的 source`);
      // 没写 from 且和上一镜是同一段原片：接着放，不跳
      const from = s.source.from ?? (prev && prev.src === s.source.src ? (prev._from ?? 0) + start - starts[i - 1] : 0);
      s.source._from = from;
      if (!image && has(s.source.src)) {
        const r = remotion(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(dir, s.source.src)], { stdio: 'pipe' });
        const d = parseFloat(String(r.stdout));
        if (d && from + (end - start) > d + 0.05) W(`${who}：原片只有 ${d.toFixed(1)} 秒，从 ${from.toFixed(1)} 秒开始放不满这一镜，后面会停在最后一帧`);
      }
      if (s.reveal && Math.abs(box[2] - box[3]) > 1.5) W(`${who}：box 的宽高百分比不一样，拉远的第一帧会露边或被裁掉。改成一样的数，比如 [48, 10, 44, 44]`);
      source = { src: s.source.src, from, image, box, radius: s.source.radius ?? 0 };
    }
    if (s.reveal && !s.source) E(`${who}：reveal 要配合 source 用`);
    if (s.reveal && !s.world) W(`${who}：有 reveal 但没有 world 背景图，拉远后四周是纯色`);
    if (s.leave && !['cut', 'turn', 'pull', 'push'].includes(s.leave)) E(`${who}：leave 只能是 cut、turn、pull 或 push`);
    const last = i === list.length - 1, haul = ['pull', 'push'].includes(s.leave) && !last;
    if (s.leave && s.leave !== 'cut' && last) W(`${who}：最后一镜后面没有画面，${s.leave} 不会生效。去掉 leave，或让角色用 out 离场`);
    const reveal = s.reveal ? Math.min(s.reveal === true ? 1.2 : s.reveal, end - start) : 0;
    const cards = (s.cards ?? []).map((c, k) => {
      const w = `${who} 第 ${k + 1} 张字卡`, at = c.at === undefined ? start : when(c.at, start, w);
      if (c.src) need(c.src, w); else if (!c.text) E(`${w}：要有 text 或 src`);
      if ((c.size ?? 0) > 15) E(`${w}：size ${c.size} 太大。单位是画面高度的百分比，不是像素，一般写 4–7`);
      return { ...c, size: c.size ?? (tall ? 3.4 : 5), at: F(at), out: F(c.out === undefined ? end : when(c.out, at, w)), x: c.x ?? 50, y: c.y ?? 50 };
    });
    const actors = (s.actors ?? []).map((a, k) => {
      const w = `${who} 的角色${k ? k + 1 : ''}`, at = when(a.at ?? start, start, `${w} at`), out = a.out === undefined ? end : when(a.out, at, `${w} out`);
      const enter = a.enter ?? 'popup', foot = a.foot ?? (enter === 'stand' ? (tall ? 82 : 88) : tall ? 104 : 106), height = a.height ?? (enter === 'stand' ? (tall ? 34 : 72) : tall ? 48 : 88);
      if (!['stand', 'popup'].includes(enter)) E(`${w}：enter 只能是 stand 或 popup`);
      if (a.exit && !['fold', 'drop', 'none'].includes(a.exit)) E(`${w}：exit 只能是 fold、drop 或 none`);
      if (at < start - 0.01 || out > end + 0.01) W(`${w}：出场或离场时间超出了这一镜`);
      const keys = []; let last = at;
      (a.poses ?? []).forEach((p, n) => { last = n === 0 ? at : when(p.at, last, `${w} 换姿势 ${p.pose}`); keys.push({ at: F(last), pose: p.pose, flip: !!p.flip }); });
      if (!keys.length) E(`${w}：poses 至少写一个姿势`);
      for (const p of keys) {
        const d = poses[p.pose];
        if (!ch.poses?.[p.pose]) E(`${w}：character.json 里没有姿势 ${p.pose}`);
        else if (d) {
          if (enter === 'stand' && d.body === 'half') E(`${w}：${p.pose} 是半身图，不能用 stand。改用 popup，或换全身图`);
          if (enter === 'popup' && d.body === 'full' && foot < 100) W(`${w}：popup 适合半身图，${p.pose} 是全身图`);
        }
        if (p.flip && ch.asymmetric) E(`${w}：角色左右不对称，${p.pose} 不能翻转。另画一张，或者站到另一侧`);
      }
      const g = keys.map((p) => poses[p.pose]).filter(Boolean);
      if (g.some((d) => d.w !== g[0].w || d.h !== g[0].h)) E(`${w}：一次出场里的姿势图尺寸不一样，换姿势时会忽大忽小`);
      if (enter === 'popup' && foot < 104) E(`${w}：popup 的 foot 要 ≥ 104，否则弹起时会露出图片底边`);
      keys.forEach((p, n) => { if (n && p.at - keys[n - 1].at < 0.45 * fps) W(`${w}：${keys[n - 1].pose} 只停了 ${((p.at - keys[n - 1].at) / fps).toFixed(2)} 秒就换姿势，看不清`); });
      const len = out - at; onStage += len;
      if (len < 1.2) W(`${w}：只出现 ${len.toFixed(1)} 秒，太短`);
      if (len > 7) W(`${w}：一次待了 ${len.toFixed(1)} 秒，超过 3–6 秒。确认是不是讲完就走`);
      if (reveal && at < start + reveal - 0.35) W(`${w}：镜头还在大幅拉远就出场了。建议不早于 ${(start + reveal - 0.2).toFixed(2)} 秒`);
      const soon = [...cards.map((c) => c.at), ...keys.slice(1).map((p) => p.at)].some((x) => x >= F(at) - 1 && x <= F(at + 2));
      if (at < busy - 0.01) E(`${w}：上一镜的角色还在带走画面，这时出场会同时看到两个人。改到 ${busy.toFixed(2)} 秒以后`);
      if (!soon) W(`${w}：站稳后 2 秒内没有换姿势，也没有新东西出现，看着像站着念稿`);
      info.push(`${id} 角色 ${at.toFixed(2)}–${out.toFixed(2)} 秒，${keys.map((p) => `${p.pose}@${(p.at / fps).toFixed(2)}`).join(' → ')}`);
      return { enter, exit: a.exit ?? (a.out === undefined ? 'none' : enter === 'stand' ? 'fold' : 'drop'), at: F(at), out: F(out), x: a.x ?? 25, foot, height, poses: keys, sticker: a.sticker ?? true };
    });
    busy = 0;
    if (haul) {
      const a = actors.at(-1), pose = haulPose(s), d = poses[pose], hand = s.leaveHand === 'left' ? -1 : 1, verb = s.leave === 'pull' ? '拉开' : '推走';
      if (!a) E(`${who}：leave: "${s.leave}" 要有角色来${verb}画面，这一镜没有 actors`);
      else if (!pose || !d) E(`${who}：角色${verb}画面要一张伸手的姿势图。画一张命名为 ${s.leave}，或在 leavePose 里写用哪个姿势`);
      else {
        const src = s.actors.at(-1), first = poses[a.poses[0]?.pose];
        if (src.out !== undefined) E(`${who}：角色要留到最后${verb}画面，去掉这个角色的 out`);
        if (s.leaveHand && !['left', 'right'].includes(s.leaveHand)) E(`${who}：leaveHand 只能是 left 或 right`);
        if (first && (first.w !== d.w || first.h !== d.h)) E(`${who}：${pose} 和 ${a.poses[0].pose} 尺寸不一样，换姿势时会忽大忽小`);
        if (a.enter === 'stand' && d.body === 'half') E(`${who}：角色是全身立着的，${verb}画面也要用全身图，${pose} 是半身图。画一张全身伸手的图，写在 leavePose 里`);
        const grab = F(end) - Math.round(0.46 * fps), prev = a.poses.at(-1);
        if (grab - prev.at < 0.5 * fps) W(`${who}：角色刚摆好 ${prev.pose} 就要去${verb}画面，太赶。这一镜至少再留 ${(0.5 - (grab - prev.at) / fps).toFixed(1)} 秒`);
        if (reveal && end - 0.46 < start + reveal) E(`${who}：镜头还在拉远，角色就要去${verb}画面了。这一镜要更长`);
        if (prev.pose !== pose) a.poses.push({ at: grab, pose, flip: false });
        a.carry = { type: s.leave, at: F(end), hand, reach: hand > 0 ? d.right - 0.5 : 0.5 - d.left, back: hand > 0 ? 0.5 - d.left : d.right - 0.5, up: hand > 0 ? d.rightUp : d.leftUp };
        a.exit = 'none'; busy = end + HAUL[s.leave];
        const nextEnd = starts[i + 2] ?? total ?? busy; if (nextEnd < busy + 0.3) W(`${who}：下一镜太短，画面刚${verb}就没了`);
        info.push(`${id} 结尾由角色${verb}画面，${(end - 0.46).toFixed(2)} 秒开始跑过去，${busy.toFixed(2)} 秒走完`);
      }
    }
    return { id, start: F(start), end: F(end), world: s.world, background: s.background ?? '#EDE7DB', source, reveal: F(reveal), cards, actors, leave: last ? 'cut' : s.leave ?? 'cut' };
  });
  const frames = Math.max(1, F(total ?? 1));
  if (total) info.push(`全片 ${total.toFixed(1)} 秒，角色共 ${onStage.toFixed(1)} 秒（${Math.round((onStage / total) * 100)}%）`);
  if (!quiet || errs.length) {
    info.forEach((m) => say('· ' + m)); warns.forEach((m) => say('! ' + m)); errs.forEach((m) => say('✗ ' + m));
    say(errs.length ? `\n${errs.length} 处要改，改完再渲染。` : warns.length ? `\n可以渲染。${warns.length} 处提醒，逐条看一下。` : '\n检查通过。');
  }
  if (errs.length) process.exit(1);
  return { width: W0, height: H0, fps, frames, audio: sc.audio, labels: sc.labels ?? true, subtitles: sc.subtitles ?? true, sfx: sc.sfx ?? true, font: sc.font, poses, mouth: samples ? mouthLevels(samples, fps, frames) : [], cues: cues.map((c) => ({ from: F(c.a), to: F(c.b), text: c.text })), shots, sheet: [0] };
}

/* ---------- 命令 ---------- */
const video = (name) => {
  if (!name) die('要写视频文件夹名，比如：check demo');
  const d = [path.resolve(ROOT, name), path.join(ROOT, 'videos', name)].find((p) => fs.existsSync(path.join(p, 'scene.json')));
  return d ?? die(`找不到 videos/${name}/scene.json`);
};
const newer = (dir, base, ext) => { fs.mkdirSync(dir, { recursive: true }); for (let i = 1; ; i++) { const f = path.join(dir, `${base}_v${i}${ext}`); if (!fs.existsSync(f)) return f; } };
function run(dir, props, cmd, comp, out, extra = []) {
  makeSfx(path.join(dir, '_auto'));
  const pf = path.join(dir, '_auto', 'props.json'); fs.writeFileSync(pf, JSON.stringify(props));
  const r = remotion([cmd, 'src/index.ts', comp, out, `--props=${pf}`, `--public-dir=${dir}`, '--log=error', ...browser(), ...extra]);
  if (r.status !== 0 || !fs.existsSync(out)) die('渲染失败，看上面的报错。\n  如果你是 AI 助手，并且在沙箱里运行：渲染要启动本机浏览器和本地端口，沙箱通常会拦，报错里常见 ErrorEvent。请按你的工具的正常流程，申请在沙箱外运行这一条');
  say(`✓ ${path.relative(ROOT, out)}`);
}
const flag = (n) => { const i = process.argv.indexOf('--' + n); return i < 0 ? undefined : process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : process.argv[i + 1]; };

const cmds = {
  init() {
    if (+process.versions.node.split('.')[0] < 18) die(`Node 版本是 ${process.version}，要 18 或更新。到 nodejs.org 下载安装`);
    fs.cpSync(path.join(SKILL, 'assets', 'engine'), ENGINE, { recursive: true, filter: (p) => !p.includes('node_modules') });
    say('安装渲染引擎，第一次要下载几百 MB，等它跑完……');
    const r = spawnSync(WIN ? 'npm.cmd' : 'npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: ENGINE, stdio: 'inherit', shell: WIN });
    if (r.status !== 0) die('npm install 没成功。国内网络可以先运行：npm config set registry https://registry.npmmirror.com，再重试。\n  报 403 或连不上，并且你是在沙箱里运行的 AI 助手：请按正常流程申请联网或在沙箱外运行这一条');
    if (!process.env.ENTRANCE_BROWSER && remotion(['browser', 'ensure', '--log=error']).status !== 0) die('渲染用的浏览器没下载成功。可以把环境变量 ENTRANCE_BROWSER 设成本机 Chrome 的路径，再重试');
    say('✓ 引擎装好了。下一步：new demo --demo，或 new <视频名>');
  },
  new(name) {
    if (!name) die('要写视频名，用英文或拼音，比如：new my-first');
    const d = path.join(ROOT, 'videos', name);
    if (fs.existsSync(d)) die(`videos/${name} 已经有了，换个名字`);
    const demo = path.join(SKILL, 'assets', 'demo');
    if (flag('demo')) { fs.cpSync(demo, d, { recursive: true }); say(`✓ 示例在 videos/${name}。下一步：draft ${name}，再 check、sheet、render`); return; }
    fs.mkdirSync(path.join(d, 'character'), { recursive: true });
    fs.writeFileSync(path.join(d, 'script.txt'), '');
    fs.writeFileSync(path.join(d, 'scene.json'), JSON.stringify({ size: [1920, 1080], fps: 30, audio: 'voice.wav', srt: 'voice.srt', character: 'character', shots: [] }, null, 2));
    fs.writeFileSync(path.join(d, 'character', 'character.json'), JSON.stringify({ name: '', asymmetric: false, poses: {} }, null, 2));
    say(`✓ 建好 videos/${name}。把素材放进去，写 script.txt、character/character.json 和 scene.json`);
  },
  /** 没有配音时：按字数估时间，生成草稿字幕和“嘟嘟”占位音 */
  draft(name) {
    const d = [path.resolve(ROOT, name ?? ''), path.join(ROOT, 'videos', name ?? '')].find((p) => fs.existsSync(path.join(p, 'script.txt'))) ?? die('找不到 script.txt（一行一句）');
    for (const f of ['voice.srt', 'voice.wav']) if (fs.existsSync(path.join(d, f)) && !flag('force')) die(`${f} 已经有了。确定要用占位版本盖掉，加 --force`);
    const lines = fs.readFileSync(path.join(d, 'script.txt'), 'utf8').replace(/\r/g, '').split('\n').map((x) => x.trim()).filter(Boolean);
    if (!lines.length) die('script.txt 是空的，一行写一句');
    const R = 24000, out = [], srt = []; let t = 0.15;
    lines.forEach((L, n) => {
      const units = L.match(/[a-zA-Z0-9.]+|[^\s]/g) ?? [], a = t;
      for (const u of units) {
        if (/^[，。、！？；：,.!?;:“”"《》「」（）()—…]$/.test(u)) { t += /[，、,“”"《》「」（）()]/.test(u) ? 0.1 : 0.2; continue; }
        const len = /^[a-zA-Z0-9.]+$/.test(u) ? Math.min(0.6, 0.1 + u.length * 0.055) : 0.18, hz = 250 + ((u.codePointAt(0) * 37) % 9) * 16;
        const s0 = Math.round(t * R), m = Math.round(len * 0.72 * R);
        for (let i = 0; i < m; i++) out[s0 + i] = (Math.sin((2 * Math.PI * hz * i) / R) + 0.35 * Math.sin((4 * Math.PI * hz * i) / R)) * 0.28 * Math.sin((Math.PI * i) / m);
        t += len;
      }
      srt.push(`${n + 1}\n${stamp(a)} --> ${stamp(t)}\n${L}\n`); t += 0.15;
    });
    const total = Math.round((t + 0.3) * R);
    wav(path.join(d, 'voice.wav'), Array.from({ length: total }, (_, i) => out[i] ?? 0), R);
    fs.writeFileSync(path.join(d, 'voice.srt'), srt.join('\n'));
    say(`✓ 占位配音 ${t.toFixed(1)} 秒。时间是按字数估的，换成真配音和真字幕后要重新检查`);
  },
  /** 纯色底抠成透明底：cutout 原图 输出.png [--feet] */
  cutout(input) {
    const output = process.argv[4];
    if (!input || !output || output.startsWith('--')) die('用法：cutout 原图.jpg 输出.png [--feet]');
    if (!/\.png$/i.test(output)) die('输出要用 .png');
    const inp = path.resolve(ROOT, input), outp = path.resolve(ROOT, output);
    if (!fs.existsSync(inp)) die(`找不到 ${input}`);
    if (fs.existsSync(outp) && !flag('force')) die(`${output} 已经有了。确定要盖掉，加 --force`);
    const dec = remotion(['ffmpeg', '-v', 'error', '-i', inp, '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-pix_fmt', 'rgba', '-'], { stdio: 'pipe' });
    if (dec.status !== 0 || !dec.stdout?.length) die(`图片读不了：${input}\n${String(dec.stderr).slice(-300)}`);
    const img = readPng(dec.stdout, true), w = img.w; let h = img.h, px = img.px;
    if (!px) die(`图片读不了：${input}`);
    // 底色取左右上角的中位数，两边差太多就不是纯色底
    const pick = (x0) => [0, 1, 2].map((c) => { const v = []; for (let y = 2; y < 14; y++) for (let x = x0; x < x0 + 12; x++) v.push(px[(y * w + x) * 4 + c]); return v.sort((a, b) => a - b)[v.length >> 1]; });
    const L = pick(2), R = pick(w - 14), gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    if (gap(L, R) > 45) die('左上角和右上角颜色不一样，不像纯色底。换一张纯色底的图');
    const bg = L.map((v, c) => (v + R[c]) / 2), LO = 55, HI = 165;
    if (Math.max(...bg) - Math.min(...bg) < 90) say('! 底色偏灰或偏白，角色身上相近的颜色也会被抠掉，仔细看结果。建议用品红或纯绿底重画');
    let bottom = 0;
    for (let i = 0; i < px.length; i += 4) {
      const a = Math.max(0, Math.min(1, (gap([px[i], px[i + 1], px[i + 2]], bg) - LO) / (HI - LO)));
      if (a > 0 && a < 1) for (let c = 0; c < 3; c++) px[i + c] = Math.max(0, Math.min(255, Math.round((px[i + c] - (1 - a) * bg[c]) / a))); // 去掉混进边缘的底色
      px[i + 3] = Math.round(a * 255);
      if (a > 0.5) bottom = Math.floor(i / 4 / w);
    }
    // 边缘 5 像素内去掉底色的染色：底色里偏亮的通道，不许比偏暗的通道更亮。只动边缘，衣服上本来的颜色不受影响
    const mid = (Math.max(...bg) + Math.min(...bg)) / 2, hi = [0, 1, 2].filter((c) => bg[c] > mid), lo = [0, 1, 2].filter((c) => bg[c] <= mid);
    let edge = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) edge[i] = px[i * 4 + 3] < 250 ? 1 : 0;
    for (let k = 0; k < 5; k++) { const n = edge.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (edge[i]) { if (x) n[i - 1] = 1; if (x < w - 1) n[i + 1] = 1; if (y) n[i - w] = 1; if (y < h - 1) n[i + w] = 1; } } edge = n; }
    if (hi.length && lo.length) for (let i = 0; i < w * h; i++) {
      if (!edge[i] || !px[i * 4 + 3]) continue;
      const spill = Math.min(...hi.map((c) => px[i * 4 + c])) - Math.max(...lo.map((c) => px[i * 4 + c]));
      if (spill > 0) hi.forEach((c) => { px[i * 4 + c] -= spill; });
    }
    if (flag('feet')) { h = Math.min(h, parseInt(flag('feet')) || bottom + 1); px = px.subarray(0, w * h * 4); }
    fs.mkdirSync(path.dirname(outp), { recursive: true }); writePng(outp, w, h, px);
    say(`✓ ${path.relative(ROOT, outp)}  ${w}×${h}。放到深色和浅色底上各看一眼边缘`);
  },
  check(name) { build(video(name)); },
  /** 自查图：自动挑入场、换姿势、离场、拉远的关键帧 */
  sheet(name) {
    const d = video(name), p = build(d, { quiet: true }), at = flag('at'), fs_ = new Set();
    if (typeof at === 'string') at.split(',').forEach((x) => fs_.add(Math.round(parseFloat(x) * p.fps)));
    else p.shots.forEach((s) => {
      fs_.add(s.start);
      if (s.reveal) [0.35, 0.7, 1].forEach((k) => fs_.add(s.start + Math.round(s.reveal * k)));
      s.actors.forEach((a) => {
        [1, 3, 5, 10].forEach((k) => fs_.add(a.at + Math.round((k * p.fps) / 30)));
        a.poses.slice(1).forEach((k) => [-2, 2, 15].forEach((n) => fs_.add(k.at + n)));
        [-5, -2].forEach((n) => fs_.add(a.out + n));
      });
      fs_.add(s.end - 1);
      if (s.leave === 'turn') [4, 7].forEach((n) => fs_.add(s.end + n));
      if (['pull', 'push'].includes(s.leave)) [-12, -7, 4, 9, 14, 19, 24].forEach((n) => fs_.add(s.end + n));
    });
    p.sheet = [...fs_].filter((n) => n >= 0 && n < p.frames).sort((a, b) => a - b).slice(0, 48);
    run(d, p, 'still', 'Sheet', newer(path.join(ROOT, 'out', path.basename(d)), 'sheet', '.png'));
  },
  still(name) {
    const d = video(name), p = build(d, { quiet: true }), t = parseFloat(flag('at'));
    if (!Number.isFinite(t)) die('要写秒数：still <视频名> --at 3.2');
    run(d, p, 'still', 'Film', newer(path.join(ROOT, 'out', path.basename(d)), `still-${t}s`, '.png'), [`--frame=${Math.min(p.frames - 1, Math.round(t * p.fps))}`]);
  },
  render(name) {
    const d = video(name), p = build(d);
    if (flag('final')) p.labels = false;
    const fast = flag('fast') && !flag('final');
    run(d, p, 'render', 'Film', newer(path.join(ROOT, 'out', path.basename(d)), flag('final') ? 'final' : fast ? 'fast' : 'review', '.mp4'), fast ? ['--scale=0.5'] : []);
  },
};
const [cmd, name] = process.argv.slice(2);
if (!Object.hasOwn(cmds, cmd ?? '')) {
  say(`用法（在工作文件夹里运行）：
  init                   装渲染引擎到 ./engine（每个工作文件夹一次）
  new <名字> [--demo]    建 videos/<名字>，--demo 带完整示例
  draft <名字>           没有配音时，按 script.txt 生成占位音和字幕
  cutout <原图> <输出.png> [--feet]  纯色底抠成透明底；--feet 裁掉鞋底下的空白（全身图用）
  check <名字>           检查素材、触发词和出场节奏
  sheet <名字> [--at 1.2,3.4]  关键帧拼图，自查用
  still <名字> --at 3.2  单张大图
  render <名字> [--fast | --final]  导出；默认左上角带镜头号，--fast 半尺寸快看，--final 不带镜头号`);
  process.exit(cmd ? 1 : 0);
}
cmds[cmd](name);
