// Explicit native/frame ports; no Hermes, JSI or actual native measurement.
const base = require('./tooltip178-native-mock.cjs');
module.exports = {
  ...base,
  measure: ref => {
    let result = null;
    ref.current?.measure?.((x,y,width,height,pageX,pageY) => {
      result = {x,y,width,height,pageX,pageY};
    });
    return result;
  },
};
