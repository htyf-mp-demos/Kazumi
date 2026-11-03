// Original installed action constructors; no hand-written action substitute.
module.exports={StackActions:{push:function push(name, params) {
    return {
      type: 'PUSH',
      payload: {
        name,
        params
      }
    };
  },pop:function pop(count = 1) {
    return {
      type: 'POP',
      payload: {
        count
      }
    };
  }},CommonActions:{reset:function reset(state) {
  return {
    type: 'RESET',
    payload: state
  };
}}};
