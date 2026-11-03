// Explicit JS renderer/frame boundary, not native worklet/JSI execution.
const base = require('./rule-card138-native-mock.cjs');
module.exports = {
  ...base,
  // Interface-only combinators for newly nested Source loading indicators;
  // no real animation clock/native frame behavior is simulated here.
  withSequence: (...values) => values[0],
  withRepeat: value => value,
  default: {...base.default,createAnimatedComponent:component=>component},
  useAnimatedProps:sampleProps=>({sampleProps}),
  runOnJS:callback=>callback,
};
