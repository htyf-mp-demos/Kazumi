// Renderer/worklet scheduling boundary. Manual frames do not prove native JSI.
const React = require('react');
const base = require('./image-field-native-mock.cjs');
const frames = new Set();
module.exports = {
  ...base,
  __frames: frames,
  __tick: timestamp => [...frames].forEach(f => f({ timestamp })),
  useFrameCallback: callback => {
    const ref = React.useRef(callback);
    ref.current = callback;
    React.useEffect(() => {
      const frame = value => ref.current(value);
      frames.add(frame);
      return () => frames.delete(frame);
    }, []);
  },
};
