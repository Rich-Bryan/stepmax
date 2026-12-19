import { useEffect, useRef } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { levelBonus, milestones } from '../lib/levels';
import type { GameState } from '../lib/store';
import { PetSprite } from './PetSprite';

export function LevelUp({ state, dismiss }: { state: GameState; dismiss: () => void }) {
  const rise = useRef(new Animated.Value(0)).current;
  const level = state.rewardedLevel;
  const gained = level - state.celebratedLevel;
  const rewards = milestones.filter(item => item.level > state.celebratedLevel && item.level <= level);
  useEffect(() => {
    rise.setValue(0);
    const animation = Animated.spring(rise, { toValue: 1, friction: 5, useNativeDriver: false });
    animation.start();
    return () => animation.stop();
  }, [level, rise]);

  return (
    <Modal transparent visible animationType="fade" onRequestClose={dismiss}>
      <ScrollView style={s.overlay} contentContainerStyle={s.center}>
        <Animated.View style={[s.card, { transform: [{ scale: rise.interpolate({
          inputRange: [0, 1], outputRange: [.65, 1],
        }) }] }]}>
          <Text style={s.label}>LEVEL UP</Text>
          <Text accessibilityRole="header" style={s.title}>Level {level}</Text>
          <View style={s.badge}>
            {Array.from({ length: 10 }, (_, i) => {
              const angle = i * Math.PI / 5;
              return <Animated.Text key={i} style={[s.spark, {
                color: ['#FAD572', '#A2F8EE', '#FD9789'][i % 3],
                transform: [
                  { translateX: Animated.multiply(rise, 95 * Math.cos(angle)) },
                  { translateY: Animated.multiply(rise, 74 * Math.sin(angle)) },
                ],
              }]}>✦</Animated.Text>;
            })}
            <PetSprite id={state.activePet} size={120} level={level} aurora={state.aurora} />
          </View>
          <Text style={s.coins}>+{gained * levelBonus} bonus coins</Text>
          {rewards.map(item => <Text key={item.level} style={s.unlock}>{item.title} unlocked</Text>)}
          <Pressable accessibilityRole="button" style={s.button} onPress={dismiss}>
            <Text style={s.buttonText}>Continue</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { backgroundColor: 'rgba(5,10,5,0.8)' },
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 360, padding: 24, gap: 10, alignItems: 'center',
    backgroundColor: '#202B1D', borderWidth: 1, borderColor: '#54703E', borderRadius: 28 },
  label: { color: '#C8F36B', fontWeight: '800', letterSpacing: 2, fontSize: 12 },
  title: { color: '#FFFDEF', fontWeight: '900', fontSize: 34 },
  badge: { alignItems: 'center', justifyContent: 'center', height: 170, width: 210 },
  spark: { position: 'absolute', fontSize: 18 },
  coins: { color: '#FAD572', fontSize: 20, fontWeight: '800' },
  unlock: { color: '#FFFDEF', fontSize: 14, textAlign: 'center' },
  button: { marginTop: 12, backgroundColor: '#C8F36B', padding: 15, borderRadius: 14, width: '100%' },
  buttonText: { color: '#172015', textAlign: 'center', fontWeight: '800' },
});
