import { App } from '@/App';
/** Local UI verification entry. It does not reset settings or rule storage. */
export default function OnboardingPreview() {
  return <App initialRouteName="Onboarding" />;
}
