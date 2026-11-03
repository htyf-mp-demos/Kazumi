// Execute the pinned real Modal/Portal JS. Only native view/registry/RAF are adapters.
const fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
const React = require('react'), Native = require('react-native');
let portals = new Map(), revision = 0, listeners = new Set(), latestNative;
const forceClose = jest.fn(), snap = jest.fn();
function notify() { revision++; for (const listener of listeners) listener(); }
const portalHook = () => ({ addPortal(name, child) { portals.set(name, child); notify(); }, removePortal(name) { portals.delete(name); notify(); } });
function sourceModule(file, imports) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports, __DEV__: false, requestAnimationFrame: callback => globalThis.requestAnimationFrame(callback), require(name) { if (Object.hasOwn(imports, name)) return imports[name]; if (name === 'react') return React; throw new Error('Unexpected native-boundary import: ' + name); } }, { filename: file });
  return module.exports;
}
const portal = sourceModule('node_modules/@gorhom/portal/src/components/portal/Portal.tsx', { 'nanoid/non-secure': { nanoid: () => 'probe-portal' }, '../../hooks/usePortal': { usePortal: portalHook } });
const constants = sourceModule('node_modules/@gorhom/bottom-sheet/src/components/bottomSheetModal/constants.ts', {});
const registry = { hostName: 'probe', containerLayoutState: {}, mountSheet() {}, unmountSheet() {}, willUnmountSheet() {} };
const NativeSheet = React.forwardRef((props, ref) => { latestNative = props; React.useImperativeHandle(ref, () => ({ forceClose, snapToIndex: snap, snapToPosition: snap, expand: snap, collapse: snap, close: forceClose })); return React.createElement(Native.View, { testID: 'actual-modal-native-boundary' }, props.children); });
const Modal = sourceModule('node_modules/@gorhom/bottom-sheet/src/components/bottomSheetModal/BottomSheetModal.tsx', { '@gorhom/portal': { Portal: portal.Portal, usePortal: portalHook }, '../../hooks': { useBottomSheetModalInternal: () => registry }, '../../utilities': { print() {} }, '../../utilities/id': { id: () => 'probe-modal' }, '../bottomSheet': { __esModule: true, default: NativeSheet }, './constants': constants }).default;
function Host() { React.useSyncExternalStore(callback => { listeners.add(callback); return () => listeners.delete(callback); }, () => revision); return React.createElement(React.Fragment, null, ...portals.values()); }
module.exports = {
  bindings: { BottomSheetModal: Modal, BottomSheetBackdrop: () => null }, Host, forceClose,
  getNative: () => latestNative, getPortalCount: () => portals.size,
  reset() { portals = new Map(); latestNative = undefined; forceClose.mockClear(); snap.mockClear(); notify(); },
};
