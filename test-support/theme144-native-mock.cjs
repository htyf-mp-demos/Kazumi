// Explicit manual-frame + queued-JS boundary, never native JSI/performance proof.
const base = require('./catalog-action139-native-mock.cjs');
const state = {defer: false, queue: []};
module.exports = {...base, __state: state, runOnJS:callback=>(...args)=>{
 if(state.defer)state.queue.push(()=>callback(...args));else callback(...args);
},__flush:(reverse=false)=>{const q=state.queue.splice(0);if(reverse)q.reverse();q.forEach(f=>f());}};
