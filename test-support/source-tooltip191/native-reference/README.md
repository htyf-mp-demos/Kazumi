# Pinned native measurement math probe (no native execution acceptance)

This disposable probe feeds all 31 source-tooltip191 fixture matrices into the complete byte-exact pinned RN Transform::applyWithCenter, operator*(Transform,Vector), and Transform::operator*(Transform). Rect::boundingRect is also extracted byte-exact. provenance.json records sources, method lines and SHA256 values. The probe includes the installed platform-specific Float.h directly: iOS uses CGFloat (8 bytes on this arm64 host); Android uses float (4 bytes). The Android binary is a host arithmetic simulation, not an Android build or runtime.

Point, Size, Rect, Vector, Transform declarations are explicit minimum ports. All transform operation lists are empty and Transform equality compares matrices. This makes the identity shortcut mathematically faithful for these fixtures while excluding general RN operation parsing/decomposition.

The matrix preparation and tree traversal are explicit ports of the relevant behavior, not the complete LayoutableShadowNode or BaseViewProps. Fixture matrices use top-left coordinates. We model RN transformOrigin=(0,0,0): BaseViewProps computes translate offsets -width/2,-height/2 and conjugates M as T(-center)*M*T(center). We use the complete native matrix multiplication method to prepare that matrix. LayoutableShadowNode then calls applyWithCenter using the node frame center (24,24 for the 48x48 child; 201,400 for the 402x800 overlay). Child points traverse the child then overlay, with projected z/w discarded after every ancestor exactly as the relative-layout Rect path does; root corners traverse overlay only. Fixture translations are represented in the matrices; frame origins are zero. Identity wrappers do not alter the result. The measured zero-size point has width=height=0. Nonzero rectangle measurements use the same per-ancestor method and supply the historical AABB baseline.

There is no JS/Hermes/JSI execution, UIManager tree construction, host view mount, Yoga rounding, viewport offset, scrolling, clipping, keyboard, gesture, or device acceptance. The probe establishes a mismatch in pinned native arithmetic; it does not establish the full real native measurement behavior.

Reproduce from any working directory:

    sh /private/tmp/tooltip191-native-review/reproduce.sh

The script regenerates C++ from the pinned checkout and compiles using /usr/bin/clang++ -std=c++20 -O0, once per platform Float header. Compiler version is in compiler.txt. The existing TypeScript compiler transpiles the actual current source-tooltip.ts utility for comparison; compare.cjs records the current-utility output and historical AABB output against the immutable Dart oracle. No production files are written.

For iOS arithmetic, all 18 affine cases match within 1e-6 (maximum error 1.14e-13); the historical AABB approach mismatches 12 of those 18. Both selected singular cases produce null. Of 10 projective cases, three with affine child matrices happen to yield matching local positions because the shared overlay metric cancels; all seven child-perspective cases mismatch, up to 4.2615 points. Identity--perspective gives native center [128.224,205.824], native bubble [100.224,229.824], versus Flutter center [125.78125,201.5625], bubble [97.78125,225.5625]. The former simpler no-divide [128.8,206.4] illustration did not include RN center compensation and is superseded.

For Android Float32 arithmetic, affine maximum error is about 4.28e-5 logical points; this exceeds the ideal-double 1e-6 oracle threshold but all 18 are within 1e-4. This numerical precision difference must not be confused with projective errors of several points. Comparisons retain both thresholds. Native acceptance remains false for both platforms.

The noncoplanar fixture happens to match the source local target in this native-metric model because RN metric traversal drops the child depth. That coincidence does not recover the actual projected paint point and must NEVER count toward 4D, native, or UI parity. The original ideal-projected noncoplanar Dart counterexample remains open and unchanged.
