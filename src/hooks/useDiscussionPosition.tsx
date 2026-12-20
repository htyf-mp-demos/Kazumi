import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  FlatList,
  View,
  type LayoutRectangle,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import type { CellRendererProps } from '@react-native/virtualized-lists';
import type { JsonObject } from '@/services/content-api';

export type DiscussionPosition = {
  anchor?: { index: number; fraction: number };
};

// The portrait page and landscape panel own separate native lists. A fraction
// within the top comment survives line wrapping at the new panel width.
export function useDiscussionPosition(position: DiscussionPosition) {
  const list = useRef<FlatList<JsonObject>>(null);
  const session = useMemo(() => {
    const anchor = position.anchor;
    const frames = new Map<number, LayoutRectangle>();
    let active = false;
    let dragging = false;
    let lastOffset = -1;
    let contentReady = false;
    function restore() {
      if (!active || dragging || !anchor || !list.current) return;
      const frame = frames.get(anchor.index);
      if (!frame || frame.height <= 0) return;
      const offset = frame.y + anchor.fraction * frame.height;
      if (Math.abs(offset - lastOffset) < 0.5) return;
      lastOffset = offset;
      list.current.scrollToOffset({ offset, animated: false });
    }
    function Cell({
      children,
      style,
      index,
      onLayout,
      onFocusCapture,
    }: CellRendererProps<JsonObject>) {
      useLayoutEffect(
        () => () => {
          frames.delete(index);
        },
        [index],
      );
      // Forward VirtualizedList's focus handler just like its default cell.
      const cellProps = { style, onFocusCapture };
      return (
        <View
          {...cellProps}
          onLayout={event => {
            onLayout?.(event);
            frames.set(index, event.nativeEvent.layout);
            if (anchor?.index === index) restore();
          }}
        >
          {children}
        </View>
      );
    }
    return {
      activate() {
        active = true;
        return () => {
          active = false;
        };
      },
      props: {
        ref: list,
        CellRendererComponent: Cell,
        initialScrollIndex: anchor?.index,
        onScrollToIndexFailed: restore,
        onContentSizeChange() {
          // FlatList scrolls to the row start once its first content size is
          // known. Reapply the within-row offset after that native command.
          if (!contentReady) {
            contentReady = true;
            lastOffset = -1;
          }
          restore();
        },
        scrollEventThrottle: 32,
        onScrollBeginDrag() {
          dragging = true;
        },
        onScroll({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) {
          if (!active || !dragging) return;
          const y = nativeEvent.contentOffset.y;
          if (y <= 0 || y < (frames.get(0)?.y ?? 0)) {
            position.anchor = undefined;
            return;
          }
          for (const [index, frame] of frames) {
            if (y >= frame.y && y < frame.y + frame.height) {
              position.anchor = {
                index,
                fraction: (y - frame.y) / frame.height,
              };
              return;
            }
          }
        },
      },
    };
  }, [position]);
  useLayoutEffect(() => session.activate(), [session]);
  return session.props;
}
