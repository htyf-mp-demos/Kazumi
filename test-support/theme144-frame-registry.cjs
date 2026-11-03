// Actual Reanimated hook runs; only its native registry boundary is replaced.
const state={registrations:0,unregistrations:0,next:0,callbacks:new Map(),active:new Set()};
class Registry{
 registerFrameCallback(callback){const id=++state.next;state.callbacks.set(id,callback);state.registrations++;return id;}
 unregisterFrameCallback(id){state.callbacks.delete(id);state.active.delete(id);state.unregistrations++;}
 manageStateFrameCallback(id,active){if(active)state.active.add(id);else state.active.delete(id);}
}
module.exports={__esModule:true,default:Registry,state,tick:timestamp=>[...state.active].forEach(id=>state.callbacks.get(id)?.({timestamp})),reset:()=>{state.registrations=0;state.unregistrations=0;}};
