// 这里的时间都已经换算成“成片里的帧号”，由 scripts/entrance.mjs 生成
export type PoseDef = { src: string; open?: string; blink?: string; body: 'full' | 'half'; w: number; h: number };
export type PoseKey = { at: number; pose: string; flip?: boolean };
export type Actor = { enter: 'stand' | 'popup'; exit: 'fold' | 'drop' | 'none'; at: number; out: number; x: number; foot: number; height: number; poses: PoseKey[]; sticker: boolean };
export type Card = { at: number; out: number; x: number; y: number; text?: string; src?: string; w?: number; size?: number; color?: string; background?: string; front?: boolean };
export type Source = { src: string; from: number; image: boolean; box: [number, number, number, number]; radius: number };
export type Shot = { id: string; start: number; end: number; world?: string; background: string; source?: Source; reveal: number; cards: Card[]; actors: Actor[]; leave: 'cut' | 'turn' };
export type Cue = { from: number; to: number; text: string };
export type FilmProps = {
  width: number; height: number; fps: number; frames: number;
  audio?: string; labels: boolean; subtitles: boolean; sfx: boolean; font?: string;
  poses: Record<string, PoseDef>; mouth: number[]; cues: Cue[]; shots: Shot[];
  sheet: number[];
};
