import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { StyleSheet, View } from 'react-native';
import Video, { type VideoRef } from 'react-native-video';
import {
  sourceExternalVideo,
  type SourceExternalVideoOwner,
  type SourceExternalVideoRequest,
} from '@/services/source-external-video';
import { log } from '@/services/logger';
/** The host stays in this mini-app's tree; only the registered media module
 * presents Apple's actual system player. No RN Modal/foreign overlay is used.
 * TODO(htyf-native): RNVideo creates its player asynchronously; we must wait
 * for onLoad before presenting. Source presents before asset readiness,so its
 * pre-ready/error UI,original presentation style and root teardown still need
 * equivalence work/acceptance. See docs/htyf-migration-gaps.md. */
export function SourceExternalVideoHost({
  owner = sourceExternalVideo,
}: {
  owner?: SourceExternalVideoOwner;
}) {
  const request = useSyncExternalStore(owner.subscribe, owner.getSnapshot);
  useEffect(() => owner.attach(), [owner]);
  return request ? (
    <ExternalVideo key={request.id} owner={owner} request={request} />
  ) : null;
}
function ExternalVideo({
  owner,
  request,
}: {
  owner: SourceExternalVideoOwner;
  request: SourceExternalVideoRequest;
}) {
  const video = useRef<VideoRef>(null),
    alive = useRef(false),
    phase = useRef<'loading' | 'presenting' | 'presented' | 'closing'>(
      'loading',
    ),
    [paused, setPaused] = useState(true);
  const current = () => alive.current && owner.current(request.id);
  useLayoutEffect(() => {
    alive.current = true;
    const native = video.current;
    return () => {
      alive.current = false;
      if (phase.current !== 'loading') {
        try {
          void Promise.resolve(native?.dismissFullscreenPlayer()).catch(error =>
            log(`ExternalPlayer: dismiss ${String(error)}`, 'error'),
          );
        } catch (error) {
          log(`ExternalPlayer: dismiss ${String(error)}`, 'error');
        }
      }
    };
  }, []);
  return (
    <View
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.anchor}
    >
      <Video
        ref={video}
        source={{ uri: request.uri, headers: { Referer: request.referer } }}
        style={styles.media}
        resizeMode="contain"
        controls={false}
        paused={paused}
        rate={1}
        volume={1}
        muted={false}
        playInBackground
        playWhenInactive
        ignoreSilentSwitch="inherit"
        mixWithOthers="inherit"
        fullscreenAutorotate
        showNotificationControls
        onLoad={() => {
          if (!current() || phase.current !== 'loading') return;
          phase.current = 'presenting';
          try {
            const player = video.current;
            if (!player) throw new Error('Native external player not mounted');
            void Promise.resolve(player.presentFullscreenPlayer()).catch(
              error => {
                if (current())
                  owner.failed(request.id, new Error(String(error)));
              },
            );
          } catch (error) {
            if (current()) owner.failed(request.id, new Error(String(error)));
          }
        }}
        onFullscreenPlayerWillPresent={() => {
          if (current() && phase.current === 'presenting')
            owner.willPresent(request.id);
        }}
        onFullscreenPlayerDidPresent={() => {
          if (current() && phase.current === 'presenting') {
            phase.current = 'presented';
            setPaused(false);
          }
        }}
        onFullscreenPlayerWillDismiss={() => {
          if (current()) phase.current = 'closing';
        }}
        onFullscreenPlayerDidDismiss={() => {
          if (current()) owner.close(request.id);
        }}
        onError={event => {
          if (!current()) return;
          log(`ExternalPlayer: native ${JSON.stringify(event.error)}`, 'error');
          owner.failed(
            request.id,
            new Error(
              event.error?.localizedDescription ??
                event.error?.errorString ??
                'Native external video failed',
            ),
          );
        }}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 1,
    height: 1,
    overflow: 'hidden',
    opacity: 0,
  },
  media: { width: 1, height: 1 },
});
