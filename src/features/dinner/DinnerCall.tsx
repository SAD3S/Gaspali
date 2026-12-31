import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Pepin } from '@/components/brand/Pepin';
import { Button, Card, Text } from '@/components/ui';
import type { useDinnerState } from './useDinner';

/** À l'accueil, quand un choix à deux est en cours : à toi de répondre, ou on attend l'autre. */
export function DinnerCall({ state: { dinner, me, others, slot } }: { state: Pick<ReturnType<typeof useDinnerState>, 'dinner' | 'me' | 'others' | 'slot'> }) {
  if (!dinner) return null;
  const mine = !dinner.answered.has(me);
  const first = others.find((m) => dinner.answered.has(m.userId)) ?? others.find((m) => m.userId === dinner.by);
  const waiting = others.find((m) => !dinner.answered.has(m.userId));
  const text = dinner.stuck
    ? 'Pas d’accord cette fois : d’autres idées ?'
    : mine
      ? `${first?.displayName ?? 'On'} attend ta réponse : trois plats, tu dis ceux qui te vont.`
      : `Tu as répondu. On attend ${waiting?.displayName ?? 'l’autre'}.`;
  return (
    <Card style={{ gap: 12 }}>
      <View style={styles.row}>
        <Pepin size={56} mood={mine ? 'clin' : 'sourire'} />
        <View style={styles.flex}>
          <Text variant="title2">On mange quoi {slot === 'midi' ? 'ce midi' : 'ce soir'} ?</Text>
          <Text variant="body" tone="secondary">{text}</Text>
        </View>
      </View>
      <Button label={mine || dinner.stuck ? 'Répondre' : 'Voir les trois plats'} variant={mine || dinner.stuck ? 'primary' : 'outline'} onPress={() => router.push('/diner')} />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
});
