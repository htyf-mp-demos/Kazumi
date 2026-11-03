// Native renderer/timing adapter only; actual-frame acceptance is separate.
const React = require('react');
const { View, Text } = require('react-native');
module.exports = {
  __esModule: true,
  default: { View, Text },
  useSharedValue: value => React.useRef({ value }).current,
  useDerivedValue: sample => {
    const current = React.useRef(sample);
    current.current = sample;
    const ref = React.useRef(null);
    if (!ref.current)
      ref.current = {
        get value() {
          return current.current();
        },
      };
    return ref.current;
  },
  useAnimatedStyle: sample => ({ sample }),
  withTiming: jest.fn((to, config, done) => {
    done?.(true);
    return to;
  }),
  runOnUI: callback => callback,
  cancelAnimation: jest.fn(),
  Easing: { linear: t => t },
  ReduceMotion: { Never: 'never' },
};
