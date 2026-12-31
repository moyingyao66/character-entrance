/** 角色出场的动作组件。不依赖本 skill 的其他部分，可以单独拿到自己的 Remotion 工程里用。 */
import React from 'react';
import { Easing, Img, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Actor, Carry, FilmProps, PoseDef } from './types';

/** 画布尺寸。平时就是成片尺寸；拼自查图时由外面指定 */
export const Canvas = React.createContext<{ width: number; height: number } | null>(null);
export const useCanvas = () => {
  const v = useVideoConfig(), c = React.useContext(Canvas);
  return { fps: v.fps, width: c?.width ?? v.width, height: c?.height ?? v.height };
};

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;
export const ramp = (f: number, a: number, b: number, easing: (n: number) => number = (n) => n) => (b <= a ? (f >= b ? 1 : 0) : interpolate(f, [a, b], [0, 1], { ...clamp, easing }));
export const smooth = Easing.bezier(0.3, 0, 0.1, 1);

/** 弹起曲线：约 0.17 秒冲到 1.09，约 0.33 秒站稳。t 是入场后的秒数 */
export const pop = (t: number) => {
  const p = t / 0.433;
  return p <= 0 ? 0 : p >= 1.6 ? 1 : 1 - Math.exp(-5.2 * p) * Math.cos(2 * Math.PI * 0.95 * p);
};

const EXIT = 0.27; // 退场秒数
const TURN = 0.15; // 转到侧面的秒数，转回来再用同样长

/* 角色带着画面走：先跑到画面边上抓住（RUN），停一下（GRIP），再带着整个画面走（HAUL） */
const RUN = 0.36, GRIP = 0.1;
export const HAUL = { pull: 0.7, push: 0.9 };
/** 画面边缘现在在哪（画面宽度的百分比，手在右边时的坐标；手在左边就左右对称）。w 是角色图宽度占画面宽度的百分比 */
export const seamAt = (c: Carry, w: number, f: number, fps: number) => {
  const p = ramp(f, c.at, c.at + Math.round(HAUL[c.type] * fps), c.type === 'pull' ? Easing.bezier(0.5, 0, 0.75, 0.9) : Easing.bezier(0.45, 0, 0.7, 0.9));
  // 拉：抓着右边缘往左走，走到头时人也出画。推：顶着左边缘往右走，多走一个身位，人才出画
  return c.type === 'pull' ? 100 * (1 - p) : (100 + (c.reach + c.back) * w) * p;
};
/** 角色中线的横坐标、离地高度和前倾角度 */
const carryMove = (c: Carry, x: number, w: number, tall: number, f: number, fps: number) => {
  const mirror = (v: number) => (c.hand > 0 ? v : 100 - v), start = c.at - Math.round((RUN + GRIP) * fps), grip = c.at - Math.round(GRIP * fps);
  const run = ramp(f, start, grip, Easing.inOut(Easing.quad)), hold = seamAt(c, w, f, fps) - (c.reach - 0.03) * w;
  const haul = ramp(f, grip, c.at + Math.round(0.12 * fps));
  // 拉的时候身子往后仰，推的时候往前压。仰和压会把手带离画面边缘，这里补回来
  const lean = (c.type === 'push' ? 8 : -9) * haul, fix = Math.sin((lean * Math.PI) / 180) * c.up * tall;
  const at = mirror(x) + (hold - mirror(x)) * run - fix;
  const step = f < grip ? Math.abs(Math.sin(run * Math.PI * 2)) : Math.abs(Math.sin(((f - c.at) / fps) * Math.PI * 4.2)) * (f >= c.at ? 0.8 : 0);
  return { x: mirror(at), hop: step, lean: c.hand * lean };
};

/** 白色描边，像剪下来的贴纸。每个画面放一次 */
export const StickerFilter: React.FC<{ id: string; radius: number }> = ({ id, radius }) => (
  <svg width="0" height="0" style={{ position: 'absolute' }}>
    <filter id={id} x="-8%" y="-8%" width="116%" height="116%">
      <feMorphology in="SourceAlpha" operator="dilate" radius={radius} result="fat" />
      <feGaussianBlur in="fat" stdDeviation="1" result="soft" />
      <feComponentTransfer in="soft" result="edge"><feFuncA type="linear" slope="5" intercept="-2" /></feComponentTransfer>
      <feFlood floodColor="#fff" />
      <feComposite in2="edge" operator="in" result="outline" />
      <feMerge><feMergeNode in="outline" /><feMergeNode in="SourceGraphic" /></feMerge>
    </filter>
  </svg>
);

/** 一张姿势图：底图一直在，张嘴图和眨眼图按需要盖上去 */
const PoseImage: React.FC<{ def: PoseDef; open: boolean; blink: boolean }> = ({ def, open, blink }) => {
  const st: React.CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', maxWidth: 'none' };
  return (
    <>
      <Img src={staticFile(def.src)} style={st} />
      {def.open && <Img src={staticFile(def.open)} style={{ ...st, opacity: open ? 1 : 0 }} />}
      {def.blink && <Img src={staticFile(def.blink)} style={{ ...st, opacity: blink ? 1 : 0 }} />}
    </>
  );
};

export const ActorView: React.FC<{ actor: Actor; film: Pick<FilmProps, 'poses' | 'mouth'>; stickerId: string }> = ({ actor: a, film, stickerId }) => {
  const f = useCurrentFrame(), { fps, width: W, height: H } = useCanvas();
  const end = a.carry ? a.carry.at + Math.round(HAUL[a.carry.type] * fps) : a.out;
  if (f < a.at || f >= end) return null;

  // 当前姿势，以及转身转到哪了：转到 90 度（看不见）那一刻换图，画面上永远只有一个人
  let i = 0;
  a.poses.forEach((k, n) => { if (f >= k.at) i = n; });
  const turn = Math.max(2, Math.round(TURN * fps)), next = a.poses[i + 1];
  const incoming = i > 0 ? -90 * (1 - ramp(f, a.poses[i].at, a.poses[i].at + turn, Easing.out(Easing.quad))) : 0;
  const outgoing = next ? 90 * ramp(f, next.at - turn, next.at, Easing.in(Easing.quad)) : 0;
  const yaw = outgoing || incoming;

  const def = film.poses[a.poses[i].pose];
  const h = (a.height / 100) * H, w = (h * def.w) / def.h;
  const go = a.carry ? carryMove(a.carry, a.x, (w / W) * 100, (h / W) * 100, f, fps) : { x: a.x, hop: 0, lean: 0 };
  const ground = (a.foot / 100) * H - h, left = (go.x / 100) * W - w / 2, top = ground - go.hop * H * (a.enter === 'stand' ? 0.022 : 0.01);

  const p = pop((f - a.at) / fps);
  const q = a.exit === 'none' || a.carry ? 0 : ramp(f, a.out - 1 - Math.round(EXIT * fps), a.out - 1, Easing.in(Easing.quad)); // 0 = 还在，1 = 走完
  const breathe = 1 + 0.006 * Math.sin(((f - a.at) / fps) * 2 * Math.PI * 0.32);
  const blinkAt = (f - a.at) % Math.round(3.3 * fps), blink = blinkAt >= Math.round(2.2 * fps) && blinkAt < Math.round(2.2 * fps) + 4;

  const stand = a.enter === 'stand';
  let move: string;
  if (stand) {
    // 脚底不动，从平躺转到立起
    const up = Math.max(0.02, p);
    move = `perspective(${H * 1.7}px) rotateX(${(1 - Math.min(1, p)) * 70}deg) scaleY(${up * breathe})`;
  } else {
    // 从画面下沿弹上来，冲过头的幅度收小，免得露出图片底边
    const y = p > 1 ? 1 + (p - 1) * 0.4 : p;
    move = `translateY(${(1 - y) * (H - top + 40)}px) rotate(${(1 - Math.min(1, p)) * -7}deg) scaleY(${breathe})`;
  }
  const leave = q <= 0 ? '' : a.exit === 'fold'
    ? `perspective(${H * 1.7}px) rotateX(${-82 * q}deg) scaleY(${Math.max(0.02, 1 - q)})`
    : `translateY(${q * (H - top + 40)}px)`;

  return (
    <>
      {stand && (
        <div style={{ position: 'absolute', left: left + w * 0.12, top: ground + h * 0.965, width: w * 0.76, height: h * 0.07, background: 'radial-gradient(closest-side, rgba(20,14,8,.5), rgba(20,14,8,0))', opacity: Math.min(1, p) * (1 - q) }} />
      )}
      <div style={{ position: 'absolute', left, top, width: w, height: h, transformOrigin: '50% 100%', transform: `rotate(${go.lean}deg) ${leave} ${move}`, filter: stand ? undefined : 'drop-shadow(0 12px 16px rgba(0,0,0,.35))' }}>
        <div style={{ position: 'absolute', inset: 0, transform: `perspective(${H * 1.7}px) rotateY(${yaw}deg)${a.poses[i].flip ? ' scaleX(-1)' : ''}`, filter: a.sticker ? `url(#${stickerId})` : undefined }}>
          {/* 所有姿势图先挂上，换姿势时不会有一帧空白 */}
          {[...new Set(a.poses.map((k) => k.pose))].map((name) => (
            <div key={name} style={{ position: 'absolute', inset: 0, opacity: name === a.poses[i].pose ? 1 : 0 }}>
              <PoseImage def={film.poses[name]} open={(film.mouth[f] ?? 0) > 0} blink={blink} />
            </div>
          ))}
        </div>
      </div>
    </>
  );
};
