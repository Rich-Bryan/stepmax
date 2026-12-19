import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { pets, type PetId, type PetProgress } from '../lib/pets';
import type { GameState } from '../lib/store';
import { PetSprite } from './PetSprite';
import { levelFor, milestones } from '../lib/levels';

const spriteSize = 100;
const green = '#C8F36B';
const ink = '#172015';

function Meadow() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={s.sun} />
      {[8, 48].map(left => (
        <View key={left} style={[s.cloud, { left: `${left}%`, top: left === 8 ? 44 : 24 }]}>
          <View style={s.cloudTop} />
        </View>
      ))}
      {[0, 1, 2].map(i => <View key={i} style={[s.hill, {
        left: `${i * 35 - 14}%`, bottom: i === 1 ? 43 : 63,
        backgroundColor: i === 1 ? '#63AD89' : '#86C69B',
      }]} />)}
      <View style={s.grass} />
      {[5, 17, 31, 54, 72, 89, 96].map((left, i) => (
        <View key={left} style={[s.flower, { left: `${left}%`, bottom: 10 + i * 19 % 47 }]}>
          <View style={{ width: 6, height: 6, backgroundColor: i % 2 ? '#FFF5B7' : '#FCB5A4' }} />
        </View>
      ))}
    </View>
  );
}

function MoonlitGrove() {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#302B62' }]}>
      <View style={[s.sun, { backgroundColor: '#FFF3BF' }]} />
      <View style={[s.sun, { right: '11%', top: 17, backgroundColor: '#302B62' }]} />
      {Array.from({ length: 18 }, (_, i) => (
        <Text key={i} style={{ position: 'absolute', left: `${(i * 37 + 4) % 96}%`, top: 5 + i * 29 % 105,
          fontSize: i % 3 ? 9 : 16, color: '#FFEDBE' }}>✦</Text>
      ))}
      {[0, 1, 2, 3, 4, 5, 6].map(i => (
        <View key={i} style={{
          position: 'absolute', bottom: 52, left: `${i * 17 - 9}%`, width: 0, height: 0,
          borderLeftWidth: 42, borderRightWidth: 42, borderBottomWidth: 55 + i * 41 % 66,
          borderColor: 'transparent', borderBottomColor: i % 2 ? '#195259' : '#12394A',
        }} />
      ))}
      <View style={[s.grass, { backgroundColor: '#397578', borderColor: '#66AB9C' }]} />
      {[7, 24, 38, 61, 79, 92].map((left, i) => (
        <View key={left} style={{ position: 'absolute', left: `${left}%`, bottom: 9 + (i * 19) % 51,
          width: 5, height: 5, backgroundColor: '#E3FA83' }} />
      ))}
    </View>
  );
}

type Action = 'idle' | 'fetch' | 'pet' | 'flip' | 'dance';
type PlaygroundProps = {
  id: PetId;
  name: string;
  level: number;
  moonlit: boolean;
  aurora: boolean;
  onCatch: () => void;
};

function Playground({ id, name, level, moonlit, aurora, onCatch }: PlaygroundProps) {
  const [width, setWidth] = useState(0);
  const [action, setAction] = useState<Action>('idle');
  const [target, setTarget] = useState(0);
  const progress = useRef(new Animated.Value(0)).current;
  const bounce = useRef(new Animated.Value(0)).current;
  const wander = useRef(new Animated.Value(0)).current;
  const [startX, setStartX] = useState(0);
  const playing = useRef(false);
  const reach = Math.max(0, (width - spriteSize) / 2 - 5);

  useEffect(() => {
    const idle = Animated.loop(Animated.sequence([
      Animated.timing(bounce, { toValue: -4, duration: 780, useNativeDriver: false }),
      Animated.timing(bounce, { toValue: 0, duration: 780, useNativeDriver: false }),
    ]));
    idle.start();
    return () => {
      idle.stop();
      progress.stopAnimation();
    };
  }, [bounce, progress]);

  useEffect(() => {
    if (action !== 'idle' || !reach) return;
    const stroll = (toValue: number) => Animated.timing(wander, {
      toValue, duration: 1550, easing: Easing.inOut(Easing.sin), useNativeDriver: false,
    });
    const walk = Animated.loop(Animated.sequence([
      Animated.delay(1700), stroll(reach * .55),
      Animated.delay(1300), stroll(-reach * .55),
      Animated.delay(1200), stroll(0),
    ]), { iterations: -1, resetBeforeIteration: false });
    walk.start();
    return () => walk.stop();
  }, [action, reach, wander]);

  function play(kind: Exclude<Action, 'idle'>, distance = 0) {
    if (playing.current || !reach) return;
    playing.current = true;
    wander.stopAnimation(position => setStartX(position));
    setTarget(Math.max(-reach, Math.min(reach, distance)));
    setAction(kind);
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1, duration: kind === 'fetch' ? 1850 : kind === 'dance' ? 1650 : 900,
      easing: Easing.linear, useNativeDriver: false,
    }).start(({ finished }) => {
      playing.current = false;
      if (!finished) return;
      setAction('idle');
      if (kind === 'fetch') onCatch();
    });
  }

  const fetch = action === 'fetch';
  const running = progress.interpolate({
    inputRange: [0, .12, .5, .61, 1], outputRange: [startX, startX, target, target, startX],
  });
  const position = fetch ? running : action === 'pet' ? startX : wander;
  const facing = target < startX ? -1 : 1;
  const turn = progress.interpolate({
    inputRange: [0, .53, .58, .96, 1], outputRange: [facing, facing, -facing, -facing, 1],
  });
  const hop = progress.interpolate({
    inputRange: [0, .12, .22, .31, .41, .5, .61, .72, .81, .91, 1],
    outputRange: [0, 0, -13, 0, -18, 0, 0, -14, 0, -10, 0],
  });
  const jump = progress.interpolate({
    inputRange: [0, .25, .45, .63, .8, 1], outputRange: [0, -32, 0, -17, 0, 0],
  });
  const ballX = progress.interpolate({
    inputRange: [0, .33, .52, .61, 1],
    outputRange: [startX, target + facing * 22, target + facing * 22, target - facing * 22, startX - facing * 22],
  });
  const ballY = progress.interpolate({
    inputRange: [0, .15, .33, .4, .47, .55, .72, .81, .91, 1],
    outputRange: [-34, -115, 0, -22, 0, -28, -42, -28, -38, -28],
  });
  const busy = action !== 'idle';
  const spin = progress.interpolate({
    inputRange: [0, .15, .85, 1], outputRange: ['0deg', '0deg', '-360deg', '-360deg'],
  });
  const sway = progress.interpolate({
    inputRange: [0, .1, .3, .5, .7, .9, 1],
    outputRange: ['0deg', '-22deg', '22deg', '-22deg', '22deg', '-22deg', '0deg'],
  });
  const flipHeight = progress.interpolate({ inputRange: [0, .3, .5, .7, 1], outputRange: [0, -52, -70, -52, 0] });
  const lift = { idle: bounce, fetch: hop, pet: jump, dance: hop, flip: flipHeight };
  return (
    <View style={{ gap: 12 }}>
      <View style={s.park} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
        {moonlit ? <MoonlitGrove /> : <Meadow />}
        <Pressable
          accessible={false}
          style={StyleSheet.absoluteFill}
          onPress={e => {
            const dx = e.nativeEvent.locationX - width / 2;
            play('fetch', Math.abs(dx) < 50 ? (dx < 0 ? -reach : reach) : dx);
          }}
        />
        <Animated.View pointerEvents="none" style={[s.shadow, { transform: [{ translateX: position }] }]} />
        <Animated.View style={[s.pet, { transform: [
          { translateX: position },
          { translateY: lift[action] },
          { rotate: action === 'flip' ? spin : action === 'dance' ? sway : '0deg' },
          { scaleX: fetch ? turn : 1 },
        ] }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Pet ${name}`} disabled={busy} onPress={() => play('pet')}>
            <PetSprite id={id} size={spriteSize} level={level} aurora={aurora} />
          </Pressable>
        </Animated.View>
        {fetch && <Animated.View pointerEvents="none" style={[s.ball, {
          transform: [{ translateX: ballX }, { translateY: ballY }],
        }]}><View style={s.shine} /></Animated.View>}
        {action === 'pet' && <Animated.Text pointerEvents="none" style={[s.heart, {
          opacity: progress.interpolate({ inputRange: [0, .2, .65, 1], outputRange: [0, 1, 1, 0] }),
          transform: [{ translateX: startX }, { translateY: Animated.multiply(progress, -56) }],
        }]}>♥</Animated.Text>}
      </View>
      <View style={s.row}>
        <Pressable accessibilityRole="button" style={s.button} disabled={busy} onPress={() => play('pet')}>
          <Text numberOfLines={1} style={s.light}>Pet {name}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={[s.button, { backgroundColor: green }]} disabled={busy}
          onPress={() => play('fetch', Math.random() < .5 ? -reach : reach)}>
          <Text style={s.dark}>{fetch ? 'Fetching…' : 'Throw ball'}</Text>
        </Pressable>
      </View>
      {level >= 15 && <View style={s.row}>
        <Pressable accessibilityRole="button" style={s.button} disabled={busy} onPress={() => play('flip')}>
          <Text style={s.light}>Backflip</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={s.button} disabled={busy} onPress={() => play('dance')}>
          <Text style={s.light}>Dance</Text>
        </Pressable>
      </View>}
    </View>
  );
}

export function PetPark({ state, setState, stage }: {
  state: GameState;
  setState: Dispatch<SetStateAction<GameState>>;
  stage: string;
}) {
  const id = state.activePet;
  const level = levelFor(state.xp);
  const moonlit = level >= 10 && state.moonlit !== false;
  const aurora = level >= 30 && state.aurora !== false;
  const progress = state.companions[id];
  const defaultName = pets[id].name;
  const name = progress?.name?.trim() || defaultName;
  const [draft, setDraft] = useState(name);

  function editName(value: string) {
    setDraft(value);
    const trimmed = value.trim();
    if (trimmed && trimmed !== name) {
      updatePet(pet => ({ ...pet, name: trimmed }));
    }
  }

  function updatePet(update: (pet: PetProgress) => PetProgress) {
    setState(previous => ({
      ...previous,
      companions: { ...previous.companions, [id]: update(previous.companions[id] ?? {}) },
    }));
  }
  return (
    <View style={{ gap: 14 }}>
      <View>
        <Text style={s.label}>PET PARK</Text>
        <Text style={s.title}>{name}</Text>
        <Text style={s.hint}>{pets[id].species} · {stage} · {progress?.catches ?? 0} catches</Text>
      </View>
      <Playground id={id} name={name} level={level} moonlit={moonlit} aurora={aurora}
        onCatch={() => updatePet(pet => ({ ...pet, catches: (pet.catches ?? 0) + 1 }))} />
      <Text style={s.hint}>Tap {name} for a cuddle or tap the ground to aim a throw.</Text>
      {level >= 10 && <Pressable accessibilityRole="button" style={s.option}
        onPress={() => setState(previous => ({ ...previous, moonlit: !moonlit }))}>
        <Text style={s.light}>{moonlit ? 'Visit Sunny Meadow' : 'Visit Moonlit Grove'}</Text>
      </Pressable>}
      {level >= 30 && <Pressable accessibilityRole="button" style={s.option}
        onPress={() => setState(previous => ({ ...previous, aurora: !aurora }))}>
        <Text style={s.light}>{aurora ? 'Wear original coat' : 'Wear Aurora coat'}</Text>
      </Pressable>}
      <Text style={s.label}>BUDDY NAME</Text>
      <TextInput
        accessibilityLabel="Buddy name"
        maxLength={18}
        style={s.input}
        placeholder={defaultName}
        placeholderTextColor="#A2AA9A"
        value={draft}
        selectTextOnFocus
        returnKeyType="done"
        onChangeText={editName}
        onBlur={() => editName(draft.trim() || defaultName)}
      />
      <Text style={s.label}>PET REWARDS · LEVEL {level}</Text>
      {milestones.map(item => (
        <View key={item.level} style={s.row}>
          <Text style={[s.light, { width: 54, color: level >= item.level ? green : '#B8C4B2' }]}>
            {level >= item.level ? '✓' : 'Lv'} {item.level}
          </Text>
          <Text style={[s.light, { flex: 1 }]}>{item.title}</Text>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  park: { height: 220, borderRadius: 22, overflow: 'hidden', backgroundColor: '#ABE4EF', alignItems: 'center' },
  sun: { position: 'absolute', top: 25, right: '14%', width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFEB91' },
  cloud: { position: 'absolute', width: 58, height: 12, backgroundColor: '#EDFFFF' },
  cloudTop: { left: 12, top: -9, width: 30, height: 10, backgroundColor: '#EDFFFF' },
  hill: { position: 'absolute', width: '60%', height: 74, borderTopLeftRadius: 100, borderTopRightRadius: 100 },
  grass: { position: 'absolute', bottom: 0, width: '100%', height: 72, backgroundColor: '#9ACE65', borderTopWidth: 7, borderColor: '#C9E87E' },
  flower: { position: 'absolute', height: 11, width: 3, backgroundColor: '#5B9849' },
  shadow: { position: 'absolute', bottom: 32, width: 74, height: 12, borderRadius: 20, backgroundColor: '#669B53' },
  pet: { position: 'absolute', bottom: 38 },
  ball: { position: 'absolute', bottom: 38, width: 21, height: 21, borderRadius: 11, borderWidth: 2, borderColor: '#6A2F47', backgroundColor: '#FA5366' },
  shine: { margin: 3, width: 6, height: 4, backgroundColor: '#FFCEC6' },
  heart: { position: 'absolute', bottom: 120, color: '#E83963', fontSize: 34 },
  row: { flexDirection: 'row', gap: 8 },
  option: { alignItems: 'center', padding: 14, borderRadius: 14, backgroundColor: '#303B2B' },
  button: { flex: 1, alignItems: 'center', padding: 14, borderRadius: 14, backgroundColor: '#303B2B' },
  light: { color: '#F4F6EF', fontSize: 13, fontWeight: '700' },
  dark: { color: ink, fontSize: 13, fontWeight: '800' },
  label: { fontSize: 11, fontWeight: '800', letterSpacing: 1.5, color: green, marginTop: 6 },
  title: { fontSize: 28, fontWeight: '800', color: '#F4F6EF', marginVertical: 5 },
  hint: { fontSize: 13, lineHeight: 19, color: '#B8C4B2' },
  input: { padding: 14, borderRadius: 14, backgroundColor: '#222B1F', color: '#F4F6EF', fontSize: 16 },
});
