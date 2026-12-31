import { Redirect, useLocalSearchParams } from 'expo-router';

/** Ancienne adresse (rappels déjà programmés) : les alertes sont maintenant dans le Frigo. */
export default function Alertes() {
  const { jour } = useLocalSearchParams<{ jour?: string }>();
  return <Redirect href={{ pathname: '/inventaire', params: jour ? { jour } : {} }} />;
}
