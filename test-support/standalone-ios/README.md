# Standalone iOS debug orientation

`KazumiDebugOrientation.m` is an optional bridge for the isolated local iOS
simulator harness. It is not part of the HTYF native template; the app uses the
HTYF SDK when this module is absent. The bridge asks the foreground iOS 16+
scene for landscape on entry and all supported orientations on exit. UIKit may
reject a geometry request asynchronously, so a successful bridge call alone is
not evidence that the screen rotated.

The current isolated project is `/private/tmp/kazumi-standalone-ios-a0k8hlw9`.
Its `Info.plist` must allow both portrait and landscape. To restore this file in
that project, copy it to `ios/apps/KazumiDebugOrientation.m`, add it to the
`apps` target's Sources build phase, and build the simulator app with Xcode.
No source file in the Flutter project or HTYF `ios/` template is changed.
