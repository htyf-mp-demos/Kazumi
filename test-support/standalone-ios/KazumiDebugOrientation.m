#import <UIKit/UIKit.h>
#import <React/RCTBridgeModule.h>
#import <React/RCTLog.h>

// Local simulator harness only. The HTYF application keeps its SDK bridge.
@interface KazumiDebugOrientation : NSObject <RCTBridgeModule>
@end

@implementation KazumiDebugOrientation
RCT_EXPORT_MODULE();

+ (BOOL)requiresMainQueueSetup { return YES; }
- (dispatch_queue_t)methodQueue { return dispatch_get_main_queue(); }

- (void)requestMask:(UIInterfaceOrientationMask)mask
            resolve:(RCTPromiseResolveBlock)resolve
             reject:(RCTPromiseRejectBlock)reject {
  UIWindowScene *scene = nil;
  for (UIScene *candidate in UIApplication.sharedApplication.connectedScenes) {
    if ([candidate isKindOfClass:UIWindowScene.class] &&
        candidate.activationState == UISceneActivationStateForegroundActive) {
      scene = (UIWindowScene *)candidate;
      break;
    }
  }
  if (!scene) {
    reject(@"no_foreground_scene", @"No foreground scene for orientation", nil);
    return;
  }
  if (@available(iOS 16.0, *)) {
    UIWindowSceneGeometryPreferencesIOS *preferences =
      [[UIWindowSceneGeometryPreferencesIOS alloc] initWithInterfaceOrientations:mask];
    [scene requestGeometryUpdateWithPreferences:preferences errorHandler:^(NSError *error) {
      RCTLogWarn(@"Kazumi local orientation request failed: %@", error.localizedDescription);
    }];
    resolve(nil);
  } else {
    reject(@"unsupported_ios", @"Orientation bridge requires iOS 16", nil);
  }
}

RCT_EXPORT_METHOD(lockToLandscapeLeft:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  // Keep the bridge name stable; Flutter permits either landscape orientation.
  [self requestMask:UIInterfaceOrientationMaskLandscape resolve:resolve reject:reject];
}

RCT_EXPORT_METHOD(unlockAllOrientations:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject) {
  [self requestMask:UIInterfaceOrientationMaskAllButUpsideDown resolve:resolve reject:reject];
}
@end
