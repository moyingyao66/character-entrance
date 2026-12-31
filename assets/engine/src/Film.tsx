import React from 'react';
import { AbsoluteFill, Audio, Freeze, Img, OffthreadVideo, Sequence, delayRender, continueRender, staticFile, useCurrentFrame } from 'remotion';
import { ActorView, Canvas, HAUL, StickerFilter, useCanvas, pop, ramp, seamAt, smooth } from './entrance';
import type { Card, FilmProps, Shot, Source } from './types';

const FONT = 'UserFont, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Source Han Sans SC", sans-serif';
const TURN_PAGE = 0.4; // 整个画面翻走的秒数

const SourceView: React.FC<{ s: Source; start: number }> = ({ s, start }) => {
  const { fps } = useCanvas();
  const st: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover', display: 'block' };
  const [x, y, w, h] = s.box;
  return (
    <div style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, overflow: 'hidden', borderRadius: s.radius, background: '#111' }}>
      {s.image ? <Img src={staticFile(s.src)} style={st} />
        : <Sequence from={start} layout="none"><OffthreadVideo muted src={staticFile(s.src)} startFrom={Math.round(s.from * fps)} style={st} /></Sequence>}
    </div>
  );
};

const CardView: React.FC<{ c: Card }> = ({ c }) => {
  const f = useCurrentFrame(), { fps, height: H } = useCanvas();
  if (f < c.at || f >= c.out) return null;
  const p = pop((f - c.at) / fps);
  const st: React.CSSProperties = { position: 'absolute', left: `${c.x}%`, top: `${c.y}%`, transform: `translate(-50%,-50%) scale(${0.6 + 0.4 * p})`, opacity: ramp(f, c.at, c.at + 3) };
  if (c.src) return <Img src={staticFile(c.src)} style={{ ...st, width: `${c.w ?? 20}%` }} />;
  return <div style={{ ...st, padding: '.32em .7em .36em', borderRadius: '.3em', whiteSpace: 'pre', textAlign: 'center', lineHeight: 1.3, fontWeight: 800, fontFamily: FONT, fontSize: ((c.size ?? 5) / 100) * H, color: c.color ?? '#212A35', background: c.background ?? '#fff', boxShadow: '0 10px 26px rgba(0,0,0,.22)' }}>{c.text}</div>;
};

const ShotView: React.FC<{ shot: Shot; film: FilmProps; carried?: boolean }> = ({ shot, film, carried }) => {
  const f = useCurrentFrame(), { width: W, height: H } = useCanvas();
  // 拉远：开始时原片正好铺满画面，结束时看到整个世界。按“看到的范围”插值，镜头不会甩
  let cam: string | undefined;
  if (shot.reveal > 0 && shot.source) {
    const [x, y, w, h] = shot.source.box, view0 = Math.min(w, h) / 100;
    const t = ramp(f, shot.start, shot.start + shot.reveal, smooth);
    const view = Math.exp(Math.log(view0) * (1 - t)), k = (view - view0) / (1 - view0 || 1);
    const cx = x + w / 2 + (50 - x - w / 2) * k, cy = y + h / 2 + (50 - y - h / 2) * k;
    cam = `scale(${1 / view}) translate(${((50 - cx) / 100) * W}px, ${((50 - cy) / 100) * H}px)`;
  }
  return (
    <AbsoluteFill style={{ background: shot.background, overflow: 'hidden' }}>
      <AbsoluteFill style={{ transform: cam, transformOrigin: '50% 50%' }}>
        {shot.world && <Img src={staticFile(shot.world)} style={{ position: 'absolute', width: '100%', height: '100%', objectFit: 'cover' }} />}
        {shot.source && <SourceView s={shot.source} start={shot.start} />}
        {shot.cards.filter((c) => !c.front).map((c, i) => <CardView key={i} c={c} />)}
        {shot.actors.filter((a) => !(carried && a.carry)).map((a, i) => <ActorView key={i} actor={a} film={film} stickerId="sticker" />)}
        {shot.cards.filter((c) => c.front).map((c, i) => <CardView key={i} c={c} />)}
      </AbsoluteFill>
      {film.labels && <div style={{ position: 'absolute', left: W * 0.012, top: H * 0.018, padding: '2px 10px', borderRadius: 6, background: 'rgba(0,0,0,.45)', color: 'rgba(255,255,255,.85)', fontFamily: FONT, fontSize: H * 0.02 }}>{shot.id}</div>}
    </AbsoluteFill>
  );
};

const Subtitle: React.FC<{ film: FilmProps }> = ({ film }) => {
  const f = useCurrentFrame(), { height: H } = useCanvas();
  const cue = film.cues.find((c) => f >= c.from && f < c.to);
  if (!cue) return null;
  return <div style={{ position: 'absolute', left: '5%', right: '5%', bottom: '4.5%', textAlign: 'center', fontFamily: FONT, fontWeight: 800, fontSize: Math.min(H * 0.052, film.width * 0.052), lineHeight: 1.25, color: '#fff', WebkitTextStroke: `${H * 0.009}px rgba(20,22,28,.9)`, paintOrder: 'stroke fill' } as React.CSSProperties}>{cue.text}</div>;
};

export const Film: React.FC<FilmProps> = (film) => {
  const f = useCurrentFrame(), { fps, height: H } = useCanvas();
  const [wait] = React.useState(() => (film.font ? delayRender('font') : null));
  React.useEffect(() => {
    if (wait === null || !film.font) return;
    new FontFace('UserFont', `url("${staticFile(film.font)}")`).load().then((x) => (document.fonts as unknown as { add: (f: FontFace) => void }).add(x)).finally(() => continueRender(wait));
  }, [wait, film.font]);
  const i = Math.max(0, film.shots.findIndex((s) => f >= s.start && f < s.end));
  const shot = film.shots[i], prev = film.shots[i - 1], n = Math.round(TURN_PAGE * fps);
  const turning = prev?.leave === 'turn' && f < shot.start + n;
  const t = turning ? ramp(f, shot.start, shot.start + n, smooth) : 0;
  // 角色拉开或推走上一镜：上一镜整张跟着手走，这一镜在底下跟着挪一点
  const hauler = prev?.actors.find((a) => a.carry), haul = hauler?.carry;
  const hauling = !!haul && f < shot.start + Math.round(HAUL[haul.type] * fps);
  let slide = 0, under = 0;
  if (hauling && haul && hauler) {
    const def = film.poses[hauler.poses[hauler.poses.length - 1].pose], w = (((hauler.height / 100) * H * def.w) / def.h / film.width) * 100;
    const seam = Math.min(100, seamAt(haul, w, f, fps));
    slide = haul.hand * (haul.type === 'pull' ? seam - 100 : seam);
    under = haul.hand * (haul.type === 'pull' ? seam : seam - 100) * 0.25;
  }
  return (
    <AbsoluteFill style={{ background: '#000' }}>
      <StickerFilter id="sticker" radius={H * 0.006} />
      <AbsoluteFill style={{ transform: under ? `translateX(${under}%)` : undefined }}><ShotView key={shot.id} shot={shot} film={film} /></AbsoluteFill>
      {turning && (
        // 上一镜整张翻走，露出这一镜
        <AbsoluteFill style={{ transformOrigin: '0% 50%', transform: `perspective(${film.width * 1.3}px) rotateY(${-100 * t}deg)`, backfaceVisibility: 'hidden', boxShadow: '0 0 60px rgba(0,0,0,.5)' }}>
          <Freeze frame={shot.start - 1}><ShotView key={prev.id} shot={prev} film={film} /></Freeze>
          <AbsoluteFill style={{ background: `rgba(0,0,0,${0.4 * t})` }} />
        </AbsoluteFill>
      )}
      {hauling && prev && hauler && (
        <>
          <AbsoluteFill style={{ transform: `translateX(${slide}%)`, boxShadow: '0 0 70px rgba(0,0,0,.55)' }}>
            <Freeze frame={shot.start - 1}><ShotView key={prev.id} shot={prev} film={film} carried /></Freeze>
          </AbsoluteFill>
          <ActorView actor={hauler} film={film} stickerId="sticker" />
        </>
      )}
      {film.subtitles && <Subtitle film={film} />}
      {film.audio && <Audio src={staticFile(film.audio)} />}
      {film.sfx && film.shots.flatMap((s) => [
        ...(s.reveal > 0 ? [[s.start, 'whoosh'] as const] : []),
        ...(s.leave !== 'cut' && s.end < film.frames ? [[s.end, 'whoosh'] as const] : []),
        ...s.actors.map((a) => [a.at, 'pop'] as const),
      ]).map(([at, k], j) => <Sequence key={j} from={at} layout="none"><Audio src={staticFile(`_auto/${k}.wav`)} volume={k === 'pop' ? 0.5 : 0.3} /></Sequence>)}
    </AbsoluteFill>
  );
};

/** 自查图：把关键帧拼成一张 */
export const Sheet: React.FC<FilmProps> = (film) => {
  const cw = 480, ch = Math.round((480 * film.height) / film.width);
  return (
    <AbsoluteFill style={{ background: '#1b1d22' }}>
      {film.sheet.map((n, i) => (
        <div key={i} style={{ position: 'absolute', left: (i % 4) * (cw + 8) + 8, top: Math.floor(i / 4) * (ch + 34) + 8, width: cw, height: ch }}>
          <div style={{ width: cw, height: ch, overflow: 'hidden', position: 'relative' }}>
            <div style={{ position: 'absolute', width: film.width, height: film.height, transformOrigin: '0 0', transform: `scale(${cw / film.width})` }}>
              <Canvas.Provider value={{ width: film.width, height: film.height }}><Freeze frame={n}><Film {...film} audio={undefined} sfx={false} /></Freeze></Canvas.Provider>
            </div>
          </div>
          <div style={{ color: '#fff', font: '16px sans-serif', padding: '3px 2px' }}>{(n / film.fps).toFixed(2)}s　#{n}</div>
        </div>
      ))}
    </AbsoluteFill>
  );
};
