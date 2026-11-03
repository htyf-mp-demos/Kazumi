import SDK from '@htyf-mp/js-sdk';
import { Platform } from 'react-native';
import { log } from '@/services/logger';
const reported = new Set<string>();
function report(channel: string) {
  if (!reported.has(channel)) {
    reported.add(channel);
    log(`Tooltip feedback pending host channel: ${channel}`, 'warning');
  }
}
/** Source longpress uses Android's standard vibration, or iOS heavy impact
 * plus system click. The public host exposes only the heavy-impact half.
 * Keep the missing channels explicit; do not substitute an arbitrary pattern. */
export function sourceTooltipFeedback(kind: 'tap' | 'longPress') {
  if (Platform.OS === 'ios' && kind === 'longPress') {
    if (SDK.client?.triggerHaptic) SDK.triggerHaptic('impactHeavy');
    else report('iOS heavy-impact channel');
  }
  const missing =
    Platform.OS === 'android'
      ? kind === 'tap'
        ? 'Android system click'
        : 'Android standard longpress vibration'
      : Platform.OS === 'ios' && kind === 'longPress'
        ? 'iOS system click'
        : null;
  if (missing) report(missing);
}
