import { useEffect, useRef, useState } from "react";
import type { DragEndEvent } from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import { type PluginSidebarThread, useRpc } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "../server";
import { SortableList, SortableListItem } from "./primitives";
import { toggleSetItem } from "./state";
import { ThreadBlock } from "./thread-rows";

export function PinnedThreadsSection({
  activeThreadId,
  allThreads,
  expandAll,
  onNavigate,
  pinnedThreads,
  projectNames,
}: {
  activeThreadId: string | null;
  allThreads: readonly PluginSidebarThread[];
  expandAll: boolean;
  onNavigate: () => void;
  pinnedThreads: readonly PluginSidebarThread[];
  projectNames: ReadonlyMap<string, string>;
}) {
  const rpc = useRpc<typeof rpcContract>();
  const [expandedParents, setExpandedParents] = useState<Set<string>>(
    () => new Set(),
  );
  const [orderedRootIds, setOrderedRootIds] = useState<string[]>([]);
  const orderRequestId = useRef(0);

  const pinnedIds = new Set(pinnedThreads.map((thread) => thread.id));
  const roots = pinnedThreads.filter(
    (thread) => !thread.parentThreadId || !pinnedIds.has(thread.parentThreadId),
  );
  const rootsById = new Map(roots.map((thread) => [thread.id, thread]));
  const rootMembershipKey = [...rootsById.keys()].sort().join("\u0000");

  const retainedIds = orderedRootIds.filter((id) => rootsById.has(id));
  const retainedIdSet = new Set(retainedIds);
  const newIds = roots
    .map((thread) => thread.id)
    .filter((id) => !retainedIdSet.has(id));
  const renderedRootIds = [...newIds, ...retainedIds];
  const orderedRoots = renderedRootIds.map((id) => rootsById.get(id)!);

  useEffect(() => {
    let current = true;
    const requestId = ++orderRequestId.current;
    setOrderedRootIds(renderedRootIds);
    void rpc.call("pinnedThreadOrder", {}).then(({ threadIds }) => {
      if (!current || requestId !== orderRequestId.current) return;
      const orderedIds = threadIds.filter((id) => rootsById.has(id));
      const orderedIdSet = new Set(orderedIds);
      const missingIds = roots
        .map((thread) => thread.id)
        .filter((id) => !orderedIdSet.has(id));
      setOrderedRootIds([...missingIds, ...orderedIds]);
    });
    return () => {
      current = false;
    };
  }, [rootMembershipKey, rpc]);

  const reorder = async (event: DragEndEvent) => {
    const activeId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : null;
    if (!overId || activeId === overId) return;

    const oldIndex = orderedRoots.findIndex((thread) => thread.id === activeId);
    const newIndex = orderedRoots.findIndex((thread) => thread.id === overId);
    if (oldIndex === -1 || newIndex === -1) return;

    const nextRoots = arrayMove(orderedRoots, oldIndex, newIndex);
    const movedIndex = nextRoots.findIndex((thread) => thread.id === activeId);
    const nextIds = nextRoots.map((thread) => thread.id);
    setOrderedRootIds(nextIds);
    const requestId = ++orderRequestId.current;

    try {
      const result = await rpc.call("reorderPinnedThread", {
        threadId: activeId,
        previousThreadId: nextRoots[movedIndex - 1]?.id ?? null,
        nextThreadId: nextRoots[movedIndex + 1]?.id ?? null,
      });
      if (requestId === orderRequestId.current) {
        setOrderedRootIds(result.threadIds.filter((id) => rootsById.has(id)));
      }
    } catch {
      try {
        const result = await rpc.call("pinnedThreadOrder", {});
        if (requestId === orderRequestId.current) {
          setOrderedRootIds(result.threadIds.filter((id) => rootsById.has(id)));
        }
      } catch {
        // Keep the optimistic order until the next pinned membership refresh.
      }
    }
  };

  return (
    <section>
      <div className="mx-2 px-2.5 py-1 text-xs font-medium text-muted-foreground">
        Pinned
      </div>
      <SortableList
        items={orderedRoots.map((thread) => thread.id)}
        onDragEnd={(event) => void reorder(event)}
      >
        <div className="space-y-0.5">
          {orderedRoots.map((thread) => (
            <SortableListItem
              disabled={orderedRoots.length < 2}
              id={thread.id}
              key={thread.id}
            >
              <ThreadBlock
                activeThreadId={activeThreadId}
                children={allThreads.filter(
                  (candidate) => candidate.parentThreadId === thread.id,
                )}
                expanded={expandAll || expandedParents.has(thread.id)}
                limitChildren={!expandAll}
                onNavigate={onNavigate}
                onToggleChildren={() =>
                  setExpandedParents((current) =>
                    toggleSetItem(current, thread.id),
                  )
                }
                projectName={
                  projectNames.get(thread.projectId) ?? "Unknown project"
                }
                thread={thread}
              />
            </SortableListItem>
          ))}
        </div>
      </SortableList>
    </section>
  );
}
