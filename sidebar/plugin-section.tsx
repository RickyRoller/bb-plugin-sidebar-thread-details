import { useContext, useEffect, useRef, useState } from "react";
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
  SECTION_SET_HIDDEN_METHOD,
  type Section,
  type SectionGroup,
  type SectionLink,
} from "../sections";
import {
  BadgeList,
  ChevronIcon,
  CollapseAllIcon,
  EyeIcon,
  EyeOffIcon,
  PlusIcon,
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
  onHide,
  onNavigate,
  pathname,
}: {
  link: Omit<SectionLink, "children" | "hidden">;
  nested?: boolean;
  onHide?: () => void;
  onNavigate: () => void;
  pathname: string;
}) {
  const active = pathname === link.path;
  const rowTone = active
    ? "bg-accent text-accent-foreground"
    : nested
      ? "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
      : "hover:bg-accent/60";

  const content = (
    <>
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
      <StatusDot
        status={link.status}
        className={
          onHide
            ? "transition-opacity group-hover/link:opacity-0 group-focus-within/link:opacity-0"
            : undefined
        }
      />
      {link.badges.length ? (
        <BadgeList
          badges={link.badges}
          className="flex shrink-0 items-center gap-1"
        />
      ) : null}
    </>
  );

  if (onHide) {
    return (
      <div
        className={`group/link relative mx-2 flex min-w-0 items-center rounded-lg transition-colors ${rowTone}`}
      >
        <UrlLink
          href={new URL(link.path, window.location.origin).href}
          aria-current={active ? "page" : undefined}
          draggable={false}
          onClick={onNavigate}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-sm outline-none transition-[padding] focus-visible:ring-2 focus-visible:ring-ring group-hover/link:pr-8 group-focus-within/link:pr-8"
        >
          {content}
        </UrlLink>
        <button
          aria-label={`Hide ${link.label}`}
          className="pointer-events-none absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-background hover:text-foreground focus:pointer-events-auto focus:opacity-100 focus-visible:ring-2 focus-visible:ring-ring group-hover/link:pointer-events-auto group-hover/link:opacity-100 group-focus-within/link:pointer-events-auto group-focus-within/link:opacity-100"
          onClick={(event) => {
            event.stopPropagation();
            onHide();
          }}
          onPointerDown={(event) => event.stopPropagation()}
          title={`Hide ${link.label}`}
          type="button"
        >
          <EyeOffIcon />
        </button>
      </div>
    );
  }

  const linkBaseClass =
    "mx-2 flex min-w-0 items-center gap-2 rounded-lg text-sm outline-none " +
    "transition-colors focus-visible:ring-2 focus-visible:ring-ring";
  const linkPadding = nested ? "mt-0.5 py-1.5 pl-7 pr-2.5" : "px-2.5 py-2";

  return (
    <UrlLink
      href={new URL(link.path, window.location.origin).href}
      aria-current={active ? "page" : undefined}
      draggable={false}
      onClick={onNavigate}
      className={`${linkBaseClass} ${linkPadding} ${rowTone}`}
    >
      {content}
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
        draggable={false}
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
  "group/section-header mx-2 flex min-w-0 items-center gap-1 rounded-md px-2.5 py-1 text-xs " +
  "font-medium text-muted-foreground transition-colors hover:bg-accent/50 focus-within:bg-accent/50";
const SECTION_HEADER_BUTTON_CLASS =
  "inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground " +
  "transition-opacity hover:bg-background hover:text-foreground focus:opacity-100 " +
  "focus-visible:ring-2 focus-visible:ring-ring md:opacity-0 " +
  "md:group-hover/section-header:opacity-100 md:group-focus-within/section-header:opacity-100";
const SECTION_HEADER_BUTTON_VISIBLE_CLASS =
  "inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground " +
  "hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

function SectionActionControl({
  action,
  onNavigate,
}: {
  action: Section["actions"][number];
  onNavigate: () => void;
}) {
  const icon =
    !action.icon || action.icon === "Plus" ? (
      <PlusIcon />
    ) : (
      <Icon name={action.icon as never} className="size-3.5" />
    );
  if ("event" in action) {
    return (
      <button
        aria-label={action.label}
        className={SECTION_HEADER_BUTTON_CLASS}
        onClick={() => window.dispatchEvent(new CustomEvent(action.event))}
        title={action.label}
        type="button"
      >
        {icon}
      </button>
    );
  }
  return (
    <UrlLink
      aria-label={action.label}
      className={SECTION_HEADER_BUTTON_CLASS}
      href={new URL(action.path, window.location.origin).href}
      onClick={onNavigate}
      title={action.label}
    >
      {icon}
    </UrlLink>
  );
}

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
  const [hiddenOverride, setHiddenOverride] = useState<Set<string> | null>(
    null,
  );
  const [visibilityOpen, setVisibilityOpen] = useState(false);
  const visibilityRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOrder(null);
    setHiddenOverride(null);
  }, [section.links]);

  useEffect(() => {
    if (!visibilityOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!visibilityRef.current?.contains(event.target as Node)) {
        setVisibilityOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setVisibilityOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [visibilityOpen]);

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

  const hiddenIds = section.hideable
    ? (hiddenOverride ??
      new Set(links.filter((link) => link.hidden).map((link) => link.id)))
    : new Set<string>();
  const visibleLinks = section.hideable
    ? links.filter((link) => !hiddenIds.has(link.id))
    : links;
  const hiddenCount = section.hideable ? links.length - visibleLinks.length : 0;

  if (
    !visibleLinks.length &&
    !roots.length &&
    !groups.length &&
    !(section.hideable && links.length) &&
    !(!query && section.actions.length)
  ) {
    return null;
  }

  const updateHidden = async (next: Set<string>) => {
    setHiddenOverride(next);
    try {
      await sdk.plugins.callRpc({
        pluginId: section.pluginId,
        method: SECTION_SET_HIDDEN_METHOD,
        input: { sectionId: section.id, hiddenIds: [...next] },
        outputSchema: z.object({ hiddenIds: z.array(z.string()) }),
      });
    } catch {
      setHiddenOverride(null);
      toast.error(
        `Couldn’t update ${section.title.toLocaleLowerCase()} visibility`,
      );
    }
  };

  const toggleHidden = (id: string) =>
    updateHidden(toggleSetItem(hiddenIds, id));

  const showAllLinks = () => updateHidden(new Set());

  const reorderLinks = async ({ active, over }: DragEndEvent) => {
    if (over === null || active.id === over.id) return;
    const visibleIds = visibleLinks.map((link) => link.id);
    const nextVisible = arrayMove(
      visibleIds,
      visibleIds.indexOf(String(active.id)),
      visibleIds.indexOf(String(over.id)),
    );
    let visibleIndex = 0;
    const next = links.map((link) =>
      hiddenIds.has(link.id) ? link.id : nextVisible[visibleIndex++]!,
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
      disabled={!section.reorderable || visibleLinks.length < 2}
      id={link.id}
      key={link.id}
    >
      <SectionLinkRow
        link={link}
        onHide={section.hideable ? () => void toggleHidden(link.id) : undefined}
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
  const showVisibilityControl = section.hideable && links.length > 0;
  const hasHeaderControls =
    collapsibleGroupIds.length > 0 ||
    showVisibilityControl ||
    section.actions.length > 0;
  const visibilityLabel = `Manage ${section.title.toLocaleLowerCase()} visibility`;

  return (
    <section aria-label={section.title}>
      {hasHeaderControls ? (
        <div className="relative" ref={visibilityRef}>
          <div className={SECTION_HEADER_CLASS}>
            <span className="min-w-0 flex-1 truncate">{section.title}</span>
            <div className="flex shrink-0 items-center gap-0.5">
              {showVisibilityControl ? (
                <button
                  aria-expanded={visibilityOpen}
                  aria-haspopup="menu"
                  aria-label={visibilityLabel}
                  className={`${
                    visibilityOpen
                      ? SECTION_HEADER_BUTTON_VISIBLE_CLASS
                      : SECTION_HEADER_BUTTON_CLASS
                  }${hiddenCount > 0 ? " gap-1 px-1.5" : ""}`}
                  onClick={() => setVisibilityOpen((open) => !open)}
                  title={
                    hiddenCount > 0
                      ? `${hiddenCount} hidden — ${visibilityLabel.toLocaleLowerCase()}`
                      : visibilityLabel
                  }
                  type="button"
                >
                  {hiddenCount > 0 ? <EyeOffIcon /> : <EyeIcon />}
                  {hiddenCount > 0 ? (
                    <span className="text-[10px] tabular-nums">
                      {hiddenCount}
                    </span>
                  ) : null}
                </button>
              ) : null}
              {collapsibleGroupIds.length ? (
                <button
                  aria-label={toggleAllLabel}
                  className={SECTION_HEADER_BUTTON_CLASS}
                  onClick={toggleAllGroups}
                  title={toggleAllLabel}
                  type="button"
                >
                  <CollapseAllIcon expand={allCollapsed} />
                </button>
              ) : null}
              {section.actions.map((action, index) => (
                <SectionActionControl
                  key={`${"event" in action ? action.event : action.path}:${action.label}:${index}`}
                  action={action}
                  onNavigate={onNavigate}
                />
              ))}
            </div>
          </div>
          {visibilityOpen && showVisibilityControl ? (
            <div
              aria-label={`${section.title} visibility`}
              className="absolute right-2 top-full z-30 mt-1 w-56 rounded-md border border-border bg-popover p-1.5 text-popover-foreground shadow-md"
              role="menu"
            >
              <div className="flex items-center justify-between px-2 py-1 text-[11px] font-medium text-muted-foreground">
                <span>Visible {section.title.toLocaleLowerCase()}</span>
                {hiddenCount > 0 ? (
                  <button
                    className="rounded px-1 text-[11px] text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => void showAllLinks()}
                    type="button"
                  >
                    Show all
                  </button>
                ) : null}
              </div>
              <div className="max-h-64 space-y-0.5 overflow-y-auto">
                {links.map((link) => {
                  const hidden = hiddenIds.has(link.id);
                  return (
                    <button
                      aria-checked={!hidden}
                      className={`flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent ${
                        hidden ? "text-muted-foreground" : "text-foreground"
                      }`}
                      key={link.id}
                      onClick={() => void toggleHidden(link.id)}
                      role="menuitemcheckbox"
                      type="button"
                    >
                      <span className="shrink-0 text-muted-foreground">
                        {hidden ? <EyeOffIcon /> : <EyeIcon />}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        {link.label}
                      </span>
                      <StatusDot status={link.status} />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="mx-2 px-2.5 py-1 text-xs font-medium text-muted-foreground">
          {section.title}
        </div>
      )}
      {visibleLinks.length ? (
        <SortableList
          items={visibleLinks.map((link) => link.id)}
          onDragEnd={(event) => void reorderLinks(event)}
        >
          <div className="space-y-0.5">{visibleLinks.map(renderLinkItem)}</div>
        </SortableList>
      ) : null}
      {groups.length ? (
        <SortableList
          items={groups.map((group) => group.id)}
          onDragEnd={reorderGroups}
        >
          <div
            className={`space-y-0.5 ${visibleLinks.length ? "mt-0.5" : ""}`}
          >
            {groups.map(renderGroupItem)}
          </div>
        </SortableList>
      ) : null}
      {roots.length ? (
        <div
          className={`space-y-0.5 ${visibleLinks.length || groups.length ? "mt-0.5" : ""}`}
        >
          {roots.map(renderRoot)}
        </div>
      ) : null}
    </section>
  );
}
