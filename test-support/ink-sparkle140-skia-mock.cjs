// Explicit native Skia/JSI renderer boundary. Shader compilation/render evidence
// uses actual CanvasKit and original Metal in separate offscreen probes.
const React=require('react');const {View}=require('react-native');
module.exports={
 Canvas:props=>React.createElement(View,{...props,testID:'sparkle-canvas'}),
 Fill:props=>React.createElement(View,{...props,testID:'sparkle-fill'}),
 Shader:props=>React.createElement(View,{...props,testID:'sparkle-shader'}),
 Skia:{RuntimeEffect:{Make:jest.fn(source=>({source}))}},
};
