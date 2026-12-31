import React from 'react';
import { Composition } from 'remotion';
import { Film, Sheet } from './Film';
import type { FilmProps } from './types';

const empty: FilmProps = { width: 1920, height: 1080, fps: 30, frames: 30, labels: true, subtitles: true, sfx: false, poses: {}, mouth: [], cues: [], shots: [{ id: 'S01', start: 0, end: 30, background: '#222', reveal: 0, cards: [], actors: [], leave: 'cut' }], sheet: [0] };

export const Root: React.FC = () => (
  <>
    <Composition id="Film" component={Film} defaultProps={empty} width={1920} height={1080} fps={30} durationInFrames={30}
      calculateMetadata={({ props: p }) => ({ width: p.width, height: p.height, fps: p.fps, durationInFrames: p.frames })} />
    <Composition id="Sheet" component={Sheet} defaultProps={empty} width={1920} height={1080} fps={30} durationInFrames={30}
      calculateMetadata={({ props: p }) => ({ width: 4 * 488 + 8, height: Math.ceil(p.sheet.length / 4) * (Math.round((480 * p.height) / p.width) + 34) + 8, fps: p.fps, durationInFrames: p.frames })} />
  </>
);
