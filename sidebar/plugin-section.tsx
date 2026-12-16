import { useContext, useEffect, useState } from "react";
import type { DragEndEvent } from "@dnd-kit/core";
import { arrayMove } from "@dnd-kit/sortable";
import {
  UrlLink,
  experimental_Icon as Icon,
  type PluginSidebarThread,
  useSdk,
} from "@get-bb/plugin-sdk/app";
import { toast } from "sonner";
import { z } from "zod";
import {
  SECTION_REORDER_METHOD,
  type Section,
  type SectionGroup,
  type SectionLink,
} from "../sections";
import {
  BadgeList,
  ChevronIcon,
  CollapseAllIcon,
  SortableList,
  SortableListItem,
  StatusDot,
} from "./primitives";
import {
  SectionThreadContext,
  loadGroupOrder,
  saveGroupOrder,
  toggleSetItem,
  usePathname,
} from "./state";
import { ThreadBlock } from "./thread-rows";

function SectionLinkRow({
  link,
  nested = false,
  onNavigate,
  pathname,
}: {
  link: Omit<SectionLink, "children">;
  nested?: boolean;
  onNavigate: () => void;
  pathname: string;
}) {
  const active = pathname === link.path;
  const rowTone = active
    ? "bg-accent text-accent-foreground"
    : nested
      ? "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
      : "hover:bg-accent/60";

  const linkBaseClass =
    "mx-2 flex min-w-0 items-center gap-2 rounded-lg text-sm outline-none " +
    "transition-colors focus-visible:ring-2 focus-visible:ring-ring";
  const linkPadding = nested ? "mt-0.5 py-1.5 pl-7 pr-2.5" : "px-2.5 py-2";

  return (
    <UrlLink
      href={new URL(link.path, window.location.origin).href}
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
      className={`${linkBaseClass} ${linkPadding} ${rowTone}`}
    >
      {link.icon ? (
        <Icon
          name={link.icon as never}
          className={`size-3.5 shrink-0 ${nested ? "" : "text-muted-foreground"}`}
        />
      ) : null}
      <span
        className={`min-w-0 flex-1 truncate ${nested ? "" : "font-medium"}`}
      >
        {link.label}
      </span>
      <StatusDot status={link.status} />
      {link.badges.length ? (
        <BadgeList
          badges={link.badges}
          className="flex shrink-0 items-center gap-1"
        />
      ) : null}
    </UrlLink>
  );
}

/**
 * A group's own row (an Envoy): its kind, label and badges, linking to its
 * page, with a toggle for the threads under it.
 */
function GroupRow({
  group,
  count,
  collapsed,
  hasActive,
  onNavigate,
  onToggle,
  pathname,
}: {
  group: SectionGroup;
  count: number;
  collapsed: boolean;
  hasActive: boolean;
  onNavigate: () => void;
  onToggle: () => void;
  pathname: string;
}) {
  const active = pathname === group.path;
  const titleBadges = group.badges.filter(
    (badge) => badge.placement === "title",
  );
  const metaBadges = group.badges.filter(
    (badge) => badge.placement !== "title",
  );

  const threadKind = (group.threadKind ?? "thread").toLocaleLowerCase();
  const unit = count === 1 ? threadKind : `${threadKind}s`;
  const countLabel = count ? `${count} ${unit}` : `No ${threadKind}s yet`;

  const linkClass =
    "flex min-w-0 flex-1 flex-col gap-0.5 rounded-lg px-2.5 py-2 text-sm " +
    "outline-none focus-visible:ring-2 focus-visible:ring-ring";
  const toggleClass =
    "mr-1 flex size-6 shrink-0 items-center justify-center rounded-md " +
    "text-muted-foreground outline-none hover:bg-accent hover:text-foreground " +
    "focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div
      className={`group/envoy relative mx-2 flex min-w-0 items-center rounded-lg transition-colors ${
        active ? "bg-accent text-accent-foreground" : "hover:bg-accent/60"
      }`}
    >
      <UrlLink
        href={new URL(group.path, window.location.origin).href}
        aria-current={active ? "page" : undefined}
        onClick={onNavigate}
        className={linkClass}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {group.icon ? (
            <Icon
              name={group.icon as never}
              className="size-3.5 shrink-0 text-muted-foreground"
            />
          ) : null}
          <span className="min-w-0 truncate font-medium">{group.label}</span>
          <StatusDot status={group.status} />
          {titleBadges.length ? (
            <BadgeList
              badges={titleBadges}
              className="flex shrink-0 items-center gap-1"
            />
          ) : null}
        </span>
        <span className="flex min-w-0 items-center gap-1 text-[11px] leading-4 text-muted-foreground/70">
          {group.kind ? <span className="shrink-0">{group.kind}</span> : null}
          <span className="truncate">
            {group.kind ? "· " : ""}
            {countLabel}
          </span>
          {metaBadges.length ? (
            <BadgeList
              badges={metaBadges}
              className="flex min-w-0 items-center gap-1"
            />
          ) : null}
        </span>
      </UrlLink>
      {count ? (
        <button
          aria-expanded={!collapsed}
          aria-label={`${collapsed ? "Show" : "Hide"} ${group.label}'s ${threadKind}s`}
          className={toggleClass}
          onClick={onToggle}
          type="button"
        >
          <ChevronIcon collapsed={collapsed} />
          {collapsed && hasActive ? (
            <span
              aria-hidden="true"
              className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-primary"
            />
          ) : null}
        </button>
      ) : null}
    </div>
  );
}

const SECTION_HEADER_CLASS =
  "group/section-header mx-2 flex min-w-0 items-center rounded-md px-2.5 py-1 text-xs " +
  "font-medium text-muted-foreground transition-colors hover:bg-accent/50 focus-within:bg-accent/50";
const SECTION_HEADER_BUTTON_CLASS =
  "grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground opacity-0 " +
  "transition-opacity hover:bg-background hover:text-foreground focus:opacity-100 " +
  "focus-visible:ring-2 focus-visible:ring-ring group-hover/section-header:opacity-100 " +
  "group-focus-within/section-header:opacity-100";

/**
 * One section another plugin offers: its links (draggable when the provider
 * accepts a new order), its groups (draggable into a saved order, with grouped
 * threads kept in stable creation order), and standalone claimed threads
 * (latest activity first).
 */
export function PluginSection({
  section,
  activeThreadId,
  onNavigate,
  roots: allRoots,
  childrenByRoot,
  query,
  projectNames,
  expandAll,
}: {
  section: Section;
  activeThreadId: string | null;
  onNavigate: () => void;
  roots: readonly PluginSidebarThread[];
  childrenByRoot: ReadonlyMap<string, PluginSidebarThread[]>;
  query: string;
  projectNames: ReadonlyMap<string, string>;
  expandAll: boolean;
}) {
  const sdk = useSdk();
  const pathname = usePathname();
  const claimed = useContext(SectionThreadContext);

  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(
    () => new Set(),
  );
  const [expandedParents, setExpandedParents] = useState<Set<string>>(
    () => new Set(),
  );
  const [order, setOrder] = useState<string[] | null>(null);
  useEffect(() => setOrder(null), [section.links]);

  // Grouped threads keep stable creation order so activity doesn't reshuffle
  // lanes and >1000-thread chunking stays deterministic.
  const roots = allRoots.filter((thread) => !claimed.get(thread.id)?.group);
  const groupRoots = new Map<string, PluginSidebarThread[]>();
  for (const thread of allRoots) {
    const groupId = claimed.get(thread.id)?.group;
    if (!groupId) continue;
    const list = groupRoots.get(groupId) ?? [];
    list.push(thread);
    groupRoots.set(groupId, list);
  }
  for (const lanes of groupRoots.values()) {
    lanes.sort(
      (first, second) =>
        first.createdAt - second.createdAt ||
        first.id.localeCompare(second.id),
    );
  }

  // Groups keep the order the user dragged them into; new ones go on top.
  const [groupOrder, setGroupOrder] = useState(() => loadGroupOrder(section));
  const rank = new Map(groupOrder.map((id, index) => [id, index]));
  const groups = section.groups
    .filter(
      (group) =>
        !query ||
        groupRoots.has(group.id) ||
        `${group.label} ${group.badges.map((badge) => badge.label).join(" ")}`
          .toLocaleLowerCase()
          .includes(query),
    )
    .map((group, index) => ({ group, index, rank: rank.get(group.id) ?? -1 }))
    .sort((first, second) => first.rank - second.rank || first.index - second.index)
    .map(({ group }) => group);

  const reorderGroups = ({ active, over }: DragEndEvent) => {
    if (over === null || active.id === over.id) return;
    const ids = groups.map((group) => group.id);
    const next = arrayMove(
      ids,
      ids.indexOf(String(active.id)),
      ids.indexOf(String(over.id)),
    );
    setGroupOrder(next);
    saveGroupOrder(section, next);
  };

  const linksById = new Map(section.links.map((link) => [link.id, link]));
  const links =
    order === null
      ? section.links
      : order.flatMap((id) => {
          const link = linksById.get(id);
          return link === undefined ? [] : [link];
        });

  if (!links.length && !roots.length && !groups.length) return null;

  const reorderLinks = async ({ active, over }: DragEndEvent) => {
    if (over === null || active.id === over.id) return;
    const ids = links.map((link) => link.id);
    const next = arrayMove(
      ids,
      ids.indexOf(String(active.id)),
      ids.indexOf(String(over.id)),
    );
    setOrder(next);
    try {
      await sdk.plugins.callRpc({
        pluginId: section.pluginId,
        method: SECTION_REORDER_METHOD,
        input: { sectionId: section.id, ids: next },
        outputSchema: z.object({ ids: z.array(z.string()) }),
      });
    } catch {
      setOrder(null);
      toast.error(`Couldn’t reorder ${section.title.toLocaleLowerCase()}`);
    }
  };

  const renderRoot = (thread: PluginSidebarThread) => (
    <div className="space-y-px" key={thread.id}>
      <ThreadBlock
        activeThreadId={activeThreadId}
        children={childrenByRoot.get(thread.id) ?? []}
        expanded={expandAll || expandedParents.has(thread.id)}
        limitChildren={!expandAll}
        onNavigate={onNavigate}
        onToggleChildren={() =>
          setExpandedParents((current) => toggleSetItem(current, thread.id))
        }
        projectName={projectNames.get(thread.projectId) ?? "Unknown project"}
        thread={thread}
      />
    </div>
  );

  const renderLinkItem = (link: SectionLink) => (
    <SortableListItem
      disabled={!section.reorderable || links.length < 2}
      id={link.id}
      key={link.id}
    >
      <SectionLinkRow
        link={link}
        onNavigate={onNavigate}
        pathname={pathname}
      />
      {link.children.map((child) => (
        <SectionLinkRow
          key={child.id}
          link={child}
          nested
          onNavigate={onNavigate}
          pathname={pathname}
        />
      ))}
    </SortableListItem>
  );

  const renderGroupItem = (group: SectionGroup) => {
    const lanes = groupRoots.get(group.id) ?? [];
    const collapsed = !expandAll && collapsedGroups.has(group.id);
    const hasActive = lanes.some(
      (lane) =>
        lane.id === activeThreadId ||
        (childrenByRoot.get(lane.id) ?? []).some(
          (child) => child.id === activeThreadId,
        ),
    );
    const toggleGroup = () =>
      setCollapsedGroups((current) => toggleSetItem(current, group.id));

    return (
      <SortableListItem
        disabled={Boolean(query) || groups.length < 2}
        id={group.id}
        key={group.id}
      >
        <GroupRow
          group={group}
          count={lanes.length}
          collapsed={collapsed}
          hasActive={hasActive}
          onNavigate={onNavigate}
          onToggle={toggleGroup}
          pathname={pathname}
        />
        {collapsed || !lanes.length ? null : (
          <div className="ml-5 mt-0.5 space-y-0.5 border-l border-border/70">
            {lanes.map(renderRoot)}
          </div>
        )}
      </SortableListItem>
    );
  };

  const collapsibleGroupIds = expandAll
    ? []
    : groups
        .filter((group) => (groupRoots.get(group.id)?.length ?? 0) > 0)
        .map((group) => group.id);
  const allCollapsed = collapsibleGroupIds.every((id) =>
    collapsedGroups.has(id),
  );
  const toggleAllGroups = () =>
    setCollapsedGroups((current) => {
      const next = new Set(current);
      for (const id of collapsibleGroupIds) {
        if (allCollapsed) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  const toggleAllLabel = `${allCollapsed ? "Expand" : "Collapse"} all ${section.title}`;

  return (
    <section aria-label={section.title}>
      {collapsibleGroupIds.length ? (
        <div className={SECTION_HEADER_CLASS}>
          <span className="min-w-0 flex-1 truncate">{section.title}</span>
          <button
            aria-label={toggleAllLabel}
            className={SECTION_HEADER_BUTTON_CLASS}
            onClick={toggleAllGroups}
            title={toggleAllLabel}
            type="button"
          >
            <CollapseAllIcon expand={allCollapsed} />
          </button>
        </div>
      ) : (
        <div className="mx-2 px-2.5 py-1 text-xs font-medium text-muted-foreground">
          {section.title}
        </div>
      )}
      {links.length ? (
        <SortableList
          items={links.map((link) => link.id)}
          onDragEnd={(event) => void reorderLinks(event)}
        >
          <div className="space-y-0.5">{links.map(renderLinkItem)}</div>
        </SortableList>
      ) : null}
      {groups.length ? (
        <SortableList
          items={groups.map((group) => group.id)}
          onDragEnd={reorderGroups}
        >
          <div className={`space-y-0.5 ${links.length ? "mt-0.5" : ""}`}>
            {groups.map(renderGroupItem)}
          </div>
        </SortableList>
      ) : null}
      {roots.length ? (
        <div
          className={`space-y-0.5 ${links.length || groups.length ? "mt-0.5" : ""}`}
        >
          {roots.map(renderRoot)}
        </div>
      ) : null}
    </section>
  );
}
