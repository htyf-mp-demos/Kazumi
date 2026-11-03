// Controlled synchronous measurement/frame ports, not native JSI execution.
// Existing shared mocks stay unchanged for their historical references.
const React = require('react');
const base = require('./catalog-action139-native-mock.cjs');
module.exports = {
  ...base,
  useAnimatedRef: () => {
    const holder = React.useRef(null);
    if (!holder.current) {
      const ref = function (node) {
        if (arguments.length) ref.current = node;
        return ref.current;
      };
      ref.current = null;
      ref.observe = () => () => {};
      holder.current = ref;
    }
    return holder.current;
  },
  measure: ref => {
    let rect = null;
    ref.current?.measureInWindow((pageX, pageY, width, height) => {
      rect = {x:0,y:0,pageX,pageY,width,height};
    });
    return rect;
  },
};
