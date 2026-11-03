import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  FlatList,
  Pressable,
  StatusBar,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import jssdk from '@htyf-mp/js-sdk';
import { CachedImage } from '@/components/CachedImage';
import { AppIcon } from '@/components/AppIcon';
import { FlutterText } from '@/components/FlutterText';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import { StateIconBadge } from '@/components/StateIconBadge';
import { getCapsuleHeaderLayout } from '@/components/ScreenHeader';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import {
  clampPhotoPosition,
  nextPhotoScale,
  photoBounds,
  photoFling,
  photoCanPanHorizontally,
  updatePhotoGesture,
  type PhotoFrame,
  type PhotoScaleState,
  type PhotoSize,
} from '@/utils/photo-view';
import type { RootStackParamList } from '@/navigation/types';
import { colors, materialPalette, useThemeColors } from '@/theme/colors';

/** Source image gallery keeps one independent PhotoView controller per page. */
export function ImagePreviewScreen() {
  useThemeColors();
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>(),
    { params } = useRoute<RouteProp<RootStackParamList, 'ImagePreview'>>(),
    dimensions = useWindowDimensions(),
    safe = useSafeAreaInsets(),
    pager = useRef<FlatList<string>>(null),
    controllers = useRef(new Map<number, PhotoMemory>());
  const imageUrls = params.imageUrls,
    initial = Math.max(
      0,
      Math.min(imageUrls.length - 1, Math.trunc(params.initialIndex ?? 0)),
    ),
    [index, setIndex] = useState(initial),
    currentIndex = useRef(initial),
    [view, setView] = useState<PhotoSize>({
      width: dimensions.width,
      height: dimensions.height,
    }),
    [capsule, setCapsule] = useState(() =>
      jssdk.getMenuButtonBoundingClientRect(),
    );
  useEffect(() => {
    let live = true;
    setCapsule(jssdk.getMenuButtonBoundingClientRect());
    void jssdk
      .getMenuButtonBoundingClientRectAsync()
      .then(rect => {
        if (live) setCapsule(rect);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [dimensions.width, dimensions.height, safe.top]);
  useEffect(() => {
    pager.current?.scrollToOffset({
      offset: currentIndex.current * view.width,
      animated: false,
    });
  }, [view.width]);
  const header = getCapsuleHeaderLayout(
      view.width - safe.right,
      safe.top + 12,
      capsule,
      1,
      48,
    ),
    close = () => navigation.goBack();
  return (
    <View
      style={{ flex: 1, backgroundColor: '#000' }}
      onLayout={event => {
        const { width, height } = event.nativeEvent.layout;
        if (width > 0 && height > 0)
          setView(old =>
            old.width === width && old.height === height
              ? old
              : { width, height },
          );
      }}
    >
      <StatusBar barStyle="light-content" />
      {imageUrls.length > 1 ? (
        <FlatList
          ref={pager}
          data={imageUrls}
          extraData={index}
          horizontal
          pagingEnabled
          directionalLockEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={initial}
          initialNumToRender={1}
          windowSize={3}
          maxToRenderPerBatch={3}
          getItemLayout={(_, page) => ({
            length: view.width,
            offset: page * view.width,
            index: page,
          })}
          keyExtractor={(uri, page) => `${page}-${uri}`}
          scrollEventThrottle={16}
          onScroll={event => {
            const page = Math.max(
              0,
              Math.min(
                imageUrls.length - 1,
                Math.round(event.nativeEvent.contentOffset.x / view.width),
              ),
            );
            if (page !== currentIndex.current) {
              currentIndex.current = page;
              setIndex(page);
            }
          }}
          renderItem={({ item: uri, index: page }) => {
            if (!controllers.current.has(page))
              controllers.current.set(page, {});
            return (
              <PhotoPage
                uri={uri}
                view={view}
                active={index === page}
                multiple
                onClose={close}
                memory={controllers.current.get(page)!}
              />
            );
          }}
          style={{ flex: 1 }}
        />
      ) : imageUrls.length ? (
        <PhotoPage
          uri={imageUrls[0]}
          view={view}
          active
          multiple={false}
          memory={
            controllers.current.get(0) ??
            (() => {
              const memory = {};
              controllers.current.set(0, memory);
              return memory;
            })()
          }
          onClose={close}
        />
      ) : null}
      {imageUrls.length > 1 ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: safe.bottom + 24,
            alignItems: 'center',
          }}
        >
          <View
            style={{
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 16,
              backgroundColor: '#00000080',
            }}
          >
            <FlutterText variant="bodyMedium" style={{ color: '#fff' }}>
              {index + 1} / {imageUrls.length}
            </FlutterText>
          </View>
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="关闭"
        onPress={close}
        style={({ pressed }) => ({
          position: 'absolute',
          left: Math.max(safe.left + 16, header.collisionRightEdge - 48),
          top: safe.top + 16,
          width: 48,
          height: 48,
          borderRadius: 24,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? '#ffffff1f' : '#00000080',
        })}
      >
        <AppIcon name="closePlain" size={24} color="#fff" />
      </Pressable>
    </View>
  );
}
type PhotoMemory = {
  image?: PhotoSize;
  view?: PhotoSize;
  frame?: PhotoFrame;
  state?: PhotoScaleState;
};
function PhotoPage({
  uri,
  view,
  active,
  multiple,
  onClose,
  memory,
}: {
  memory: PhotoMemory;
  uri: string;
  view: PhotoSize;
  active: boolean;
  multiple: boolean;
  onClose: () => void;
}) {
  const [image, setImage] = useState<PhotoSize | null>(memory.image ?? null),
    [failed, setFailed] = useState(false);
  const motion = useRef(new Animated.Value(0)).current;
  const x = useRef(new Animated.Value(memory.frame?.x ?? 0)).current,
    y = useRef(new Animated.Value(memory.frame?.y ?? 0)).current,
    zoom = useRef(
      new Animated.Value(
        memory.frame && memory.image
          ? memory.frame.scale / photoBounds(view, memory.image).min
          : 1,
      ),
    ).current;
  const frame = useRef<PhotoFrame>(memory.frame ?? { scale: 1, x: 0, y: 0 }),
    scaleState = useRef<PhotoScaleState>(memory.state ?? 'initial'),
    geometry = useRef({ view, image }),
    tap = useRef<ReturnType<typeof setTimeout> | null>(null),
    lastTap = useRef({ time: 0, x: 0, y: 0 }),
    gesture = useRef<ReturnType<typeof gestureStart> | null>(null),
    moved = useRef(false),
    generation = useRef(0),
    reduced = useReducedMotion();
  geometry.current = { view, image };
  const callbacks = useRef({ close: onClose, reduced, multiple });
  callbacks.current = { close: onClose, reduced, multiple };
  useEffect(() => {
    const animationGeneration = generation;
    const a = x.addListener(({ value }) => {
        frame.current.x = value;
      }),
      b = y.addListener(({ value }) => {
        frame.current.y = value;
      }),
      c = zoom.addListener(({ value }) => {
        const g = geometry.current;
        if (g.image)
          frame.current.scale = value * photoBounds(g.view, g.image).min;
      });
    return () => {
      memory.frame = { ...frame.current };
      memory.state = scaleState.current;
      memory.image = geometry.current.image ?? undefined;
      memory.view = geometry.current.view;
      x.removeListener(a);
      y.removeListener(b);
      zoom.removeListener(c);
      motion.stopAnimation();
      x.stopAnimation();
      y.stopAnimation();
      zoom.stopAnimation();
      if (tap.current) clearTimeout(tap.current);
      animationGeneration.current++;
    };
  }, [x, y, zoom, motion, memory]);
  useEffect(() => {
    motion.stopAnimation();
    x.stopAnimation();
    y.stopAnimation();
    zoom.stopAnimation();
    if (image && view.width > 0 && view.height > 0) {
      const restore =
        memory.frame &&
        memory.image?.width === image.width &&
        memory.image?.height === image.height &&
        memory.view?.width === view.width &&
        memory.view?.height === view.height;
      frame.current = restore
        ? { ...memory.frame! }
        : { scale: photoBounds(view, image).min, x: 0, y: 0 };
      scaleState.current = restore ? (memory.state ?? 'initial') : 'initial';
      x.setValue(frame.current.x);
      y.setValue(frame.current.y);
      zoom.setValue(frame.current.scale / photoBounds(view, image).min);
    }
  }, [image, view, x, y, zoom, motion, memory]);
  useEffect(() => {
    if (!active && tap.current) {
      clearTimeout(tap.current);
      tap.current = null;
    }
  }, [active]);
  const moveTo = (next: PhotoFrame) => {
    const g = geometry.current;
    if (!g.image) return;
    frame.current = { ...next };
    x.setValue(next.x);
    y.setValue(next.y);
    zoom.setValue(next.scale / photoBounds(g.view, g.image).min);
  };
  const animateTo = (next: PhotoFrame) => {
    const g = geometry.current;
    if (!g.image) return;
    motion.stopAnimation();
    const request = ++generation.current,
      minimum = photoBounds(g.view, g.image).min,
      start = { ...frame.current },
      simulation = photoFling(callbacks.current.reduced);
    motion.setValue(0);
    const listener = motion.addListener(({ value }) =>
      moveTo({
        x: start.x + (next.x - start.x) * value,
        y: start.y + (next.y - start.y) * value,
        scale: start.scale + (next.scale - start.scale) * value,
      }),
    );
    Animated.timing(motion, {
      toValue: 1,
      ...simulation,
      useNativeDriver: false,
    }).start(({ finished }) => {
      motion.removeListener(listener);
      if (finished && request === generation.current) {
        moveTo(next);
        if (next.scale === minimum && scaleState.current === 'zoomed')
          scaleState.current = 'initial';
      }
    });
  };
  const methods = useRef({ moveTo, animateTo });
  methods.current = { moveTo, animateTo };
  const tapAction = useRef((_event: GestureResponderEvent) => {});
  tapAction.current = event => {
    if (moved.current) return;
    const g = geometry.current;

    const point = touchPoint(event),
      now = Date.now(),
      previous = lastTap.current;
    if (
      tap.current &&
      now - previous.time <= 300 &&
      Math.hypot(point.x - previous.x, point.y - previous.y) <= 100 &&
      g.image
    ) {
      clearTimeout(tap.current);
      tap.current = null;
      lastTap.current.time = 0;
      const next = nextPhotoScale(scaleState.current, g.view, g.image);
      scaleState.current = next.state;
      methods.current.animateTo({ scale: next.scale, x: 0, y: 0 });
    } else {
      lastTap.current = { time: now, x: point.x, y: point.y };
      tap.current = setTimeout(() => {
        tap.current = null;
        callbacks.current.close();
      }, 300);
    }
  };
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponderCapture: (event, state) => {
          const g = geometry.current;
          if (event.nativeEvent.touches.length > 1) return true;
          if (Math.hypot(state.dx, state.dy) <= 18) return false;
          if (
            !callbacks.current.multiple ||
            Math.abs(state.dy) > Math.abs(state.dx)
          )
            return true;
          return (
            !!g.image &&
            photoCanPanHorizontally(frame.current, state.dx, g.view, g.image)
          );
        },
        onPanResponderGrant: event => {
          generation.current++;
          motion.stopAnimation();
          x.stopAnimation();
          y.stopAnimation();
          zoom.stopAnimation();
          gesture.current ??= gestureStart(event, frame.current);
          moved.current = true;
        },
        onPanResponderMove: event => {
          const g = geometry.current;
          if (!g.image || !gesture.current) return;
          const point = touchPoint(event),
            start = gesture.current;
          if (point.count !== start.count) {
            gesture.current = gestureStart(event, frame.current);
            moved.current = true;
            return;
          }
          const dx = point.x - start.x,
            dy = point.y - start.y;
          if (Math.hypot(dx, dy) > 18 || point.count > 1) {
            moved.current = true;
            if (tap.current) {
              clearTimeout(tap.current);
              tap.current = null;
            }
          }
          const ratio =
            point.count > 1 && start.distance > 0
              ? Math.max(0.0001, point.distance / start.distance)
              : 1;
          methods.current.moveTo(
            updatePhotoGesture(
              start.frame,
              ratio,
              { x: dx, y: dy },
              g.view,
              g.image,
            ),
          );
          scaleState.current =
            frame.current.scale === photoBounds(g.view, g.image).min
              ? 'initial'
              : 'zoomed';
        },
        onPanResponderRelease: (event, velocity) => {
          const g = geometry.current;
          if (g.image) {
            const bounds = photoBounds(g.view, g.image),
              current = frame.current,
              scale = Math.min(bounds.max, Math.max(bounds.min, current.scale)),
              ratio = scale / current.scale;
            let next = clampPhotoPosition(
              { scale, x: current.x * ratio, y: current.y * ratio },
              g.view,
              g.image,
            );
            const speed = Math.hypot(velocity.vx, velocity.vy);
            if (
              ratio === 1 &&
              gesture.current?.frame.scale === current.scale &&
              speed >= 0.4
            )
              next = clampPhotoPosition(
                {
                  scale,
                  x: current.x + (velocity.vx / speed) * 100,
                  y: current.y + (velocity.vy / speed) * 100,
                },
                g.view,
                g.image,
              );
            methods.current.animateTo(next);
          }
          gesture.current = null;
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [x, y, zoom, motion],
  );
  const bounds = image ? photoBounds(view, image) : null;
  return (
    <View
      style={{
        width: view.width,
        height: view.height,
        backgroundColor: '#000',
      }}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      {...pan.panHandlers}
      onTouchStart={event => {
        gesture.current = gestureStart(event, frame.current);
        moved.current = false;
      }}
      onTouchMove={event => {
        const start = gesture.current,
          point = touchPoint(event);
        if (
          start &&
          (point.count > 1 ||
            Math.hypot(point.x - start.x, point.y - start.y) > 18)
        ) {
          moved.current = true;
          if (tap.current) {
            clearTimeout(tap.current);
            tap.current = null;
          }
        }
      }}
    >
      <Pressable
        onPress={event => tapAction.current(event)}
        accessible
        accessibilityRole="button"
        accessibilityLabel="关闭图片预览"
        onAccessibilityTap={onClose}
        style={{ flex: 1, overflow: 'hidden' }}
      >
        {!failed ? (
          <Animated.View
            style={{
              position: 'absolute',
              left:
                image && bounds
                  ? (view.width - image.width * bounds.min) / 2
                  : 0,
              top:
                image && bounds
                  ? (view.height - image.height * bounds.min) / 2
                  : 0,
              transform: [
                { translateX: x },
                { translateY: y },
                { scale: zoom },
              ],
            }}
          >
            <CachedImage
              source={{ uri }}
              resizeMode="contain"
              style={{
                width: image && bounds ? image.width * bounds.min : view.width,
                height:
                  image && bounds ? image.height * bounds.min : view.height,
              }}
              onLoad={event => {
                const { width, height } = event.nativeEvent.source;
                if (width > 0 && height > 0)
                  setImage(old =>
                    old?.width === width && old.height === height
                      ? old
                      : { width, height },
                  );
                else setFailed(true);
              }}
              onError={() => setFailed(true)}
            />
          </Animated.View>
        ) : null}
      </Pressable>
      {!image && !failed ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            right: 0,
            bottom: 0,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <FlutterLoadingIndicator />
        </View>
      ) : null}
      {failed ? <ImageError /> : null}
    </View>
  );
}
function touchPoint(event: GestureResponderEvent) {
  const touches = event.nativeEvent.touches.length
      ? event.nativeEvent.touches
      : event.nativeEvent.changedTouches,
    a = touches[0],
    b = touches[1];
  return {
    x: b ? (a.pageX + b.pageX) / 2 : (a?.pageX ?? 0),
    y: b ? (a.pageY + b.pageY) / 2 : (a?.pageY ?? 0),
    count: touches.length,
    distance: a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0,
  };
}
function gestureStart(event: GestureResponderEvent, frame: PhotoFrame) {
  return { ...touchPoint(event), frame: { ...frame } };
}
function ImageError() {
  const palette = materialPalette(colors.primary, true);
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <View style={{ width: '100%', maxWidth: 440, alignItems: 'center' }}>
        <StateIconBadge
          icon="brokenImageOutline"
          size={48}
          iconSize={24}
          background={palette.errorContainer}
          foreground={palette.onErrorContainer}
        />
        <FlutterText
          variant="titleMedium"
          style={{
            color: palette.text,
            fontWeight: '700',
            marginTop: 16,
            textAlign: 'center',
          }}
        >
          图片加载失败
        </FlutterText>
        <FlutterText
          variant="bodyMedium"
          style={{
            color: palette.textSecondary,
            marginTop: 8,
            textAlign: 'center',
          }}
        >
          请检查网络连接，返回后重新打开图片。
        </FlutterText>
      </View>
    </View>
  );
}
