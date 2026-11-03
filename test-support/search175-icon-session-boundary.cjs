// Search session/date/filter tests retain real input and callback behavior.
// Only the newly separate native icon ink/paint owner is a boundary here.
// search175-icon.test.tsx exercises the actual SourceIconButton separately.
const React = require('react');
const {Pressable, View} = require('react-native');
exports.SourceIconButton = function SearchSessionIconBoundary({label, onPress, disabled, selected, adornment}) {
  return React.createElement(Pressable, {
    accessibilityRole: 'button', accessibilityLabel: label,
    accessibilityState: {disabled, selected}, disabled, onPress,
    style: {width: 48, height: 48},
  }, React.createElement(View, null, adornment));
};
