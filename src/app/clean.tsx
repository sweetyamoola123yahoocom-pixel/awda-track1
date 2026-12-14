import { useLocalSearchParams } from 'expo-router';

import { CleanFlow } from '@/screens/clean';

/** /clean — clean anywhere. /clean?zoneId=… — started from a zone card (used by test mode to "pretend inside"). */
export default function CleanRoute() {
  const { zoneId } = useLocalSearchParams<{ zoneId?: string }>();
  return <CleanFlow zoneId={zoneId ?? null} />;
}
