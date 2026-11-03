import { Fragment, useId, useLayoutEffect, type ReactNode } from 'react';
import { create } from 'zustand';
import { SourceTooltipLayer } from '@/components/SourceTooltipLayer';
const useOverlays = create<{ nodes: Map<string, ReactNode> }>(() => ({
  nodes: new Map(),
}));
/** Tree-only portal: dialogs escape a scrolling section without a native Modal. */
export function PageOverlay({ children }: { children: ReactNode }) {
  const id = useId();
  useLayoutEffect(() => {
    useOverlays.setState(state => ({
      nodes: new Map(state.nodes).set(id, children),
    }));
    return () =>
      useOverlays.setState(state => {
        const nodes = new Map(state.nodes);
        nodes.delete(id);
        return { nodes };
      });
  }, [id, children]);
  return null;
}
export function PageOverlayHost() {
  const nodes = useOverlays(state => state.nodes);
  return (
    <>
      {Array.from(nodes, ([id, node]) => (
        <Fragment key={id}>
          <SourceTooltipLayer absolute>{node}</SourceTooltipLayer>
        </Fragment>
      ))}
    </>
  );
}
