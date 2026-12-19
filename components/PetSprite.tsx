import { memo } from 'react';
import { View } from 'react-native';
import { pets, type PetId } from '../lib/pets';

// Each row is one pixel high. All four sprites face right and share a baseline.
const drawings = {
  fox: [
    '....................',
    '.......##.......##..',
    '.......#s#.....#s#..',
    '.......#cp#####pc#..',
    '.......#ccccccccc#..',
    '.###..#ccccccccccc#.',
    '.#ww#.#ccc#cccc#cc#.',
    '#www###ccc#cccc#cc#.',
    '#ccccc#cpwww##wwpc#.',
    '#scccsc#wwwwwwwww#..',
    '.#scccccc#wwwww##...',
    '..##sscccccrrrr#....',
    '....##sccccccww#....',
    '.....#sscc##cc#.....',
    '.....#ss##..#s#.....',
    '.....###....###.....',
  ],
  cat: [
    '....................',
    '....................',
    '.......##.......##..',
    '.......#c#.....#c#..',
    '.......#pp#####pp#..',
    '..##..#ccscscscccc#.',
    '.#cc#.#ccccccccccc#.',
    '.#cs#.#ccc#cccc#cc#.',
    '.#c#..#ccc#cccc#cc#.',
    '.#c####spccwppwcps#.',
    '.#ccccc#ccwwwwwwc#..',
    '..##ssccc#rrrrr##...',
    '....##ccscccww#.....',
    '.....#sccc##cc#.....',
    '.....#ww##..#w#.....',
    '.....###....###.....',
  ],
  dog: [
    '....................',
    '....................',
    '.........######.....',
    '.......##cccwwc##...',
    '......#sscccwwcss#..',
    '.....#ssscccwwcsss#.',
    '.##..#ssc#ccwwc#ss#.',
    '#cc#.#ssc#cwwww#ss#.',
    '#cc###sscpww##wpss#.',
    '.#sccc##wwww##ww##..',
    '..#ccccc##wwppw#....',
    '...##scccs#rrrr#....',
    '....#sccccccww#.....',
    '.....#cccc##cc#.....',
    '.....#ww##..#w#.....',
    '.....###....###.....',
  ],
  bunny: [
    '.......##.....##....',
    '......#cc#...#cc#...',
    '......#cp#...#pc#...',
    '......#cp#...#pc#...',
    '......#cp#####pc#...',
    '.......#cccccccc#...',
    '......#cccccccccc#..',
    '......#cc#cccc#cc#..',
    '...####cc#cccc#cc#..',
    '..#ww#ccpccppccpcc#.',
    '..#wwc#cccccccccc#..',
    '...##ccs##rrrrr##...',
    '....#ccsccccww#.....',
    '....#scccc##cc#.....',
    '.....#cc##..#c#.....',
    '.....###....###.....',
  ],
};

type SpriteProps = { id: PetId; size: number; level?: number; aurora?: boolean };

export const PetSprite = memo(function PetSprite({ id, size, level = 1, aurora = true }: SpriteProps) {
  const rare = level >= 30 && aurora;
  const palette: Record<string, string> = {
    '#': '#322237', c: rare ? '#72FBE6' : pets[id].coat, s: rare ? '#8968EF' : pets[id].shade,
    p: '#FF93A0', w: '#FFF9DF', r: level >= 2 ? '#EF475F' : pets[id].shade,
    g: '#FFCE44', l: '#BEEF66', d: '#44875B', a: '#72D8FF',
  };
  const pixel = size / 20;
  function patch(rows: string[], left: number, top: number) {
    return rows.map((row, y) => [...row].map((color, x) => color === '.' ? null : (
      <View key={x + '-' + y} style={{
        position: 'absolute', left: (left + x) * pixel, top: (top + y) * pixel,
        width: pixel, height: pixel, backgroundColor: palette[color],
      }} />
    )));
  }
  return (
    <View pointerEvents="none" style={{ width: size, height: 16 * pixel }}>
      {level >= 20 && patch(['##......', '#w##....', '#www##..', '.#awww##', '##aawww#', '.#waaaw#', '..##aaw#', '....####'], -1, 2)}
      {drawings[id].map((row, y) => row.match(/(.)\1*/g)?.map((run, i, runs) => {
        if (run[0] === '.') return null;
        const x = runs.slice(0, i).join('').length;
        return <View key={y + '-' + x} style={{
          position: 'absolute', top: y * pixel, left: x * pixel,
          height: pixel, width: run.length * pixel, backgroundColor: palette[run[0]],
        }} />;
      }))}
      {level >= 2 && patch(['rrrrrr', '..gg..', '..g...'], 9, 11)}
      {level >= 5 && level < 20 && patch(['....###', '##.#ll#', '#ld#ld#', '.#ddd#.', '...d...'], 9, -2)}
      {level >= 20 && patch(['...g...', 'g.gwg.g', 'ggggggg', '.ggagg.'], 9, -2)}
      {rare && patch(['.w.', 'wgw', '.w.'], 1, 0)}
      {rare && patch(['.w.', 'wgw', '.w.'], 18, 3)}
    </View>
  );
});
