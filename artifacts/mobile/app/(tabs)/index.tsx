import { Redirect } from 'expo-router';
// Redirect to the real entry-point router.
export default function TabIndex() {
  return <Redirect href={'/' as any} />;
}
