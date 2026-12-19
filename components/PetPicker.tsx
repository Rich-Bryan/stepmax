import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { petIds, pets, type PetId } from '../lib/pets';
import { PetSprite } from './PetSprite';

type Props = {
  onConfirm: (id: PetId) => Promise<void>;
  onSignOut: () => void;
};

export function PetPicker({ onConfirm, onSignOut }: Props) {
  const [choice, setChoice] = useState<PetId | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    if (!choice || saving) return;
    setSaving(true);
    setError('');
    try {
      await onConfirm(choice);
    } catch {
      setError('Couldn’t confirm your buddy. Check your connection and try again.');
      setSaving(false);
    }
  }

  return (
    <SafeAreaView style={s.screen}>
      <ScrollView contentContainerStyle={s.page}>
        <Text style={s.brand}>STEPMAXING</Text>
        <Text accessibilityRole="header" style={s.heading}>Choose your walking buddy</Text>
        <Text style={s.copy}>You get one pet for this account. You can change their name anytime, but your pet choice is permanent.</Text>
        <View style={s.grid} accessibilityRole="radiogroup">
          {petIds.map(id => {
            const selected = id === choice;
            const pet = pets[id];
            return (
              <Pressable
                key={id}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: saving }}
                accessibilityLabel={`${pet.name} the ${pet.species}`}
                disabled={saving}
                onPress={() => setChoice(id)}
                style={[s.card, selected && s.selected]}>
                {selected && <Text style={s.check}>✓</Text>}
                <PetSprite id={id} size={100} />
                <Text style={s.name}>{pet.name}</Text>
                <Text style={s.copy}>{pet.species}</Text>
              </Pressable>
            );
          })}
        </View>
        {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        <Pressable
          accessibilityRole="button"
          disabled={!choice || saving}
          onPress={confirm}
          style={[s.confirm, (!choice || saving) && s.disabled]}>
          <Text style={s.confirmText}>
            {saving ? 'Saving…' : choice ? `Adopt ${pets[choice].name}` : 'Choose a pet'}
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onSignOut} disabled={saving} style={s.signOut}>
          <Text style={s.copy}>Sign out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#10140F' },
  page: { flexGrow: 1, justifyContent: 'center', padding: 22, gap: 12, width: '100%', maxWidth: 480, alignSelf: 'center' },
  brand: { color: '#C8F36B', fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  heading: { fontSize: 30, fontWeight: '800', color: '#F4F6EF' },
  copy: { color: '#B8C4B2', fontSize: 14, lineHeight: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginVertical: 8 },
  card: { flexBasis: '45%', flexGrow: 1, alignItems: 'center', paddingVertical: 18, gap: 4,
    backgroundColor: '#1D261C', borderWidth: 2, borderColor: '#333E30', borderRadius: 20 },
  selected: { backgroundColor: '#304228', borderColor: '#C8F36B' },
  check: { position: 'absolute', top: 6, right: 10, color: '#C8F36B', fontWeight: '800' },
  name: { color: '#F4F6EF', fontSize: 18, fontWeight: '800', marginTop: 8 },
  confirm: { alignItems: 'center', backgroundColor: '#C8F36B', padding: 16, borderRadius: 14 },
  confirmText: { fontSize: 16, color: '#18200F', fontWeight: '800' },
  disabled: { opacity: 0.55 },
  error: { color: '#FF8B7B', fontSize: 14 },
  signOut: { alignItems: 'center', padding: 12 },
});
