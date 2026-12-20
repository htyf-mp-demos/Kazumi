import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

const listeners = new Set<() => void>();
let reduced = false;
let stopListening: (() => void) | undefined;

function publish(value: boolean) {
  if (value === reduced) return;
  reduced = value;
  listeners.forEach(listener => listener());
}

function listenToSystem() {
  let live = true;
  let receivedUpdate = false;
  const subscription = AccessibilityInfo.addEventListener(
    'reduceMotionChanged',
    value => {
      receivedUpdate = true;
      if (live) publish(value);
    },
  );
  void AccessibilityInfo.isReduceMotionEnabled().then(value => {
    if (live && !receivedUpdate) publish(value);
  }).catch(() => {
    // The native event subscription can still deliver the setting.
  });
  return () => {
    live = false;
    subscription.remove();
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  stopListening ??= listenToSystem();
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    stopListening?.();
    stopListening = undefined;
    // Changes while no consumer is listening will be read on the next mount.
    reduced = false;
  };
}

const getSnapshot = () => reduced;

export function useReducedMotion() {
  return useSyncExternalStore(subscribe, getSnapshot);
}
