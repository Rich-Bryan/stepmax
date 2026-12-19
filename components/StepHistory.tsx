import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { loadHistory, periodDays, shiftDay, type Counts, type Period } from '../lib/history';
import { DAILY_GOAL, STRETCH_GOAL, dateKey, type GameState } from '../lib/store';

const modes: Period[] = ['Daily', 'Weekly', 'Monthly'];
const shortDate = (day: Date) => day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const lime = '#C8F36B';
const gold = '#FFD17D';
const colorFor = (count: number) => count >= STRETCH_GOAL ? gold : count >= DAILY_GOAL ? lime : '#8BAFA5';

export function StepHistory({ userId, state }: { userId: string; state: GameState }) {
  const [period, setPeriod] = useState<Period>('Weekly');
  const [anchor, setAnchor] = useState(() => shiftDay(new Date(), 0));
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{
    counts: Counts; offline: boolean; range: string; todayReadAt?: string;
  }>();
  const today = dateKey();
  const days = useMemo(() => periodDays(anchor, period), [anchor, period]);
  const start = days[0];
  const end = days[days.length - 1];
  const current = dateKey(end) >= today;
  const range = userId + period + dateKey(start);

  useEffect(() => {
    let live = true;
    loadHistory(userId, days).then(data => {
      if (live) setResult({ ...data, range });
    });
    return () => { live = false; };
  }, [userId, days, range, retry]);

  function navigate(direction: number) {
    const day = direction < 0 ? shiftDay(start, -1) : shiftDay(end, 1);
    setAnchor(dateKey(day) > today ? shiftDay(new Date(), 0) : day);
  }

  function inspect(day: Date) {
    setAnchor(day);
    setPeriod('Daily');
  }

  const counts = { ...result?.counts };
  const newerReading = state.stepReadAt && (!result?.todayReadAt ||
    Date.parse(state.stepReadAt) > Date.parse(result.todayReadAt));
  if (state.lastStepDate === today && (newerReading || (counts[today] === undefined && state.steps > 0))) {
    counts[today] = state.steps;
  }
  const elapsed = days.filter(day => dateKey(day) <= today);
  const logged = elapsed.map(day => counts[dateKey(day)]).filter((n): n is number => n !== undefined);
  const total = logged.reduce((sum, n) => n + sum, 0);
  const average = logged.length ? Math.round(total / logged.length) : 0;
  const peak = Math.max(STRETCH_GOAL, ...logged);
  const title = period === 'Monthly'
    ? start.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : period === 'Weekly'
      ? `${shortDate(start)} – ${shortDate(end)}, ${end.getFullYear()}`
      : start.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

  return (
    <View style={s.page}>
      <View style={s.row}>
        <Text style={s.heading}>Step history</Text>
        {!current && <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setAnchor(shiftDay(new Date(), 0))}>
          <Text style={s.link}>Today</Text>
        </Pressable>}
      </View>
      <View style={s.segment}>
        {modes.map(mode => <Pressable key={mode} accessibilityRole="tab"
          accessibilityState={{ selected: mode === period }} onPress={() => setPeriod(mode)}
          style={[s.mode, mode === period && s.active]}>
          <Text style={[s.label, mode === period && { color: '#172015' }]}>{mode}</Text>
        </Pressable>)}
      </View>
      <View style={s.row}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous period" style={s.arrow} onPress={() => navigate(-1)}>
          <Text style={s.heading}>‹</Text>
        </Pressable>
        <Text style={[s.label, { flex: 1, textAlign: 'center' }]}>{title}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next period" disabled={current}
          style={[s.arrow, current && { opacity: .25 }]} onPress={() => navigate(1)}>
          <Text style={s.heading}>›</Text>
        </Pressable>
      </View>
      {result?.range !== range ? <ActivityIndicator color={lime} /> : <>
        {result.offline && <Pressable accessibilityRole="button" onPress={() => { setResult(undefined); setRetry(n => n + 1); }}>
          <Text style={s.link}>Cloud history unavailable. Tap to retry.</Text>
        </Pressable>}
        <View style={s.card}>
          <Text style={s.muted}>TOTAL STEPS</Text>
          <Text style={s.total}>{logged.length ? total.toLocaleString() : '—'}</Text>
          {!logged.length && <Text style={s.muted}>No steps recorded for this period. Sync steps on Home to save today’s walk.</Text>}
          {period === 'Daily' && logged.length > 0 && [DAILY_GOAL, STRETCH_GOAL].map(goal => (
            <View key={goal} style={{ gap: 8 }}>
              <View style={s.row}>
                <Text style={s.label}>{goal === DAILY_GOAL ? 'Daily' : 'Stretch'} · {goal.toLocaleString()}</Text>
                <Text style={s.muted}>{total >= goal ? 'Reached' : `${(goal - total).toLocaleString()} short`}</Text>
              </View>
              <View style={s.track}><View style={{ height: 8, backgroundColor: colorFor(goal), width: `${Math.min(100, total / goal * 100)}%` }} /></View>
            </View>
          ))}
          {period !== 'Daily' && <>
            <Text style={s.muted}>{logged.length} of {elapsed.length} days recorded</Text>
            {!!logged.length && <View style={s.row}>
              <View><Text style={s.label}>{average.toLocaleString()}</Text><Text style={s.muted}>Daily avg.</Text></View>
              <View><Text style={s.label}>{logged.filter(n => n >= DAILY_GOAL).length}</Text><Text style={s.muted}>6k days</Text></View>
              <View><Text style={s.label}>{logged.filter(n => n >= STRETCH_GOAL).length}</Text><Text style={s.muted}>10k days</Text></View>
            </View>}
          </>}
        </View>
        {period !== 'Daily' && <View style={s.card}>
          <Text style={s.label}>{period === 'Weekly' ? 'Steps by day' : 'Activity calendar'}</Text>
          <View style={s.grid}>
            {weekdays.map((letter, index) => <Text key={index} style={[s.cell, s.muted]}>{letter}</Text>)}
            {Array.from({ length: (start.getDay() + 6) % 7 }, (_, i) => <View key={i} style={s.cell} />)}
            {days.map(day => {
              const key = dateKey(day);
              const count = counts[key];
              const future = key > today;
              const color = count === undefined ? '#394037' : colorFor(count);
              return <Pressable key={key} accessibilityRole="button" disabled={future}
                accessibilityLabel={shortDate(day) + (count === undefined ? ', no record' : ', ' + count + ' steps')}
                onPress={() => inspect(day)} style={[s.cell, future && { opacity: .25 }]}>
                {period === 'Weekly' && <View style={s.column}>
                  <View style={{ backgroundColor: color, height: count ? Math.max(3, count / peak * 106) : 0, borderRadius: 5 }} />
                </View>}
                <View style={[s.day, { backgroundColor: color }, key === today && s.today]}>
                  <Text style={[s.dayText, count === undefined && { color: '#CED7C8' }]}>{day.getDate()}</Text>
                </View>
              </Pressable>;
            })}
          </View>
          <View style={s.row}>
            <Text style={s.muted}>No record</Text>
            <Text style={{ color: colorFor(0) }}>Under 6k</Text>
            <Text style={{ color: lime }}>6k+</Text>
            <Text style={{ color: gold }}>10k+</Text>
          </View>
        </View>}
        {period !== 'Daily' && !!logged.length && <View style={s.card}>
          {elapsed.slice().reverse().map(day => {
            const key = dateKey(day);
            const count = counts[key];
            return <Pressable accessibilityRole="button" key={key} onPress={() => inspect(day)} style={[s.row, { minHeight: 42 }]}>
              <Text style={s.label}>{key === today ? 'Today' : shortDate(day)}</Text>
              <Text style={count === undefined ? s.muted : [s.label, { color: colorFor(count) }]}>
                {count === undefined ? 'No record' : count.toLocaleString() + ' steps'}  ›
              </Text>
            </Pressable>;
          })}
        </View>}
      </>}
    </View>
  );
}

const s = StyleSheet.create({
  page: { gap: 14, width: '100%', maxWidth: 620, alignSelf: 'center' },
  heading: { color: '#F4F6EF', fontSize: 27, fontWeight: '800' },
  link: { color: lime, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  segment: { flexDirection: 'row', padding: 4, backgroundColor: '#222B1F', borderRadius: 16 },
  mode: { flex: 1, paddingVertical: 12, alignItems: 'center', borderRadius: 12 },
  active: { backgroundColor: lime },
  label: { color: '#F4F6EF', fontSize: 14, fontWeight: '700' },
  muted: { color: '#ADB8A6', fontSize: 12, lineHeight: 19 },
  arrow: { backgroundColor: '#222B1F', width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  card: { backgroundColor: '#191F18', borderRadius: 20, padding: 16, gap: 12, borderWidth: 1, borderColor: '#303A2D' },
  total: { fontSize: 36, fontWeight: '900', color: '#F4F6EF' },
  track: { height: 8, borderRadius: 5, overflow: 'hidden', backgroundColor: '#394037' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6 },
  cell: { width: '14.28%', alignItems: 'center', textAlign: 'center', gap: 8 },
  column: { height: 106, width: '54%', justifyContent: 'flex-end', backgroundColor: '#293026', borderRadius: 5 },
  day: { width: '88%', aspectRatio: 1, maxWidth: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  dayText: { color: '#142016', fontWeight: '700', fontSize: 13 },
  today: { borderWidth: 2, borderColor: '#FFFFFF' },
});
