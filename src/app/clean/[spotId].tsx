import { useLocalSearchParams } from 'expo-router';

import { CleanFlow } from '@/screens/clean';

export default function CleanRoute() {
  const { spotId } = useLocalSearchParams<{ spotId: string }>();
  return <CleanFlow spotId={spotId} />;
}
