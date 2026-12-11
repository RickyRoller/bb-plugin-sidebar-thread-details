import { useContext, useEffect, useRef, useState } from "react";
import {
  experimental_ThreadActionsMenu as ThreadActionsMenu,
  useBbNavigate,
  experimental_useSidebarThreadSplit,
  type PluginSidebarThread,
  UrlLink,
  useSdk,
} from "@get-bb/plugin-sdk/app";
import { AppearanceContext, SectionThreadContext } from "./state";
import {
  BadgeList,
  BranchIcon,
  ChevronIcon,
  MoreIcon,
  PinIcon,
} from "./primitives";

export function isThreadWorking(thread: PluginSidebarThread) {
  return (
    thread.indicator === "runtime" ||
    thread.indicator === "workflow" ||
    thread.indicator === "background-agent" ||
    thread.indicator === "background-command" ||
    Object.values(thread.activity).some((count) => count > 0)
  );
}

function ThreadIndicator({
  thread,
  workingOnly = false,
}: {
  thread: PluginSidebarThread;
  workingOnly?: boolean;
}) {
  if (thread.indicator === "none") return null;

  const activelyWorking = isThreadWorking(thread);
  const needsAttention =
    thread.indicator === "unread-error" ||
    thread.indicator === "waiting-for-input";
  const succeeded = thread.indicator === "unread-success";

  if (activelyWorking) {
    return (
      <svg
        aria-label={thread.indicatorLabel ?? "Thread is working"}
        className="size-3.5 animate-spin text-primary"
        fill="none"
        role="img"
        viewBox="0 0 16 16"
      >
        <circle
          className="opacity-25"
          cx="8"
          cy="8"
          r="6"
          stroke="currentColor"
          strokeWidth="2"
        />
        <path
          className="opacity-90"
          d="M14 8a6 6 0 0 0-6-6"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="2"
        />
      </svg>
    );
  }

  if (workingOnly) return null;

  const dotColor = needsAttention
    ? "bg-destructive"
    : succeeded
      ? "bg-emerald-500"
      : "bg-primary";

  return (
    <span
      aria-label={thread.indicatorLabel ?? "Thread status"}
      className={`size-1.5 shrink-0 rounded-full ${dotColor}`}
      role="img"
    />
  );
}

export interface ThreadRowProps {
  thread: PluginSidebarThread;
  projectName: string;
  active: boolean;
  nested?: boolean;
  childrenSummary?: {
    count: number;
    workingCount: number;
    expanded: boolean;
    hasActiveChild: boolean;
    onToggle: () => void;
  };
  onNavigate: () => void;
}

export function ThreadRow({
  thread,
  projectName,
  active,
  nested = false,
  childrenSummary,
  onNavigate,
}: ThreadRowProps) {
  const appearance = useContext(AppearanceContext);
  const claimed = useContext(SectionThreadContext).get(thread.id);
  const titleBadges = claimed?.badges.filter(
    (badge) => badge.placement === "title",
  );
  const metaBadges = claimed?.badges.filter(
    (badge) => badge.placement === "meta",
  );
  const sdk = useSdk();
  const navigate = useBbNavigate();
  const { splitProps } = experimental_useSidebarThreadSplit(thread.id);
  const [pinPending, setPinPending] = useState(false);
  const [renamePending, setRenamePending] = useState(false);
  const [renameTitle, setRenameTitle] = useState<string | null>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  const title = thread.title ?? thread.titleFallback ?? "Untitled thread";
  const branchName = thread.environment?.branchName;
  const isChild = thread.parentThreadId !== null;
  const isRenaming = renameTitle !== null;
  const hasVisibleIndicator =
    isThreadWorking(thread) || (!isChild && thread.indicator !== "none");

  useEffect(() => {
    if (!isRenaming) return;
    renameInputRef.current?.focus();
    renameInputRef.current?.select();
  }, [isRenaming]);

  const togglePin = async () => {
    if (pinPending) return;
    setPinPending(true);
    try {
      await sdk.threads[thread.isPinned ? "unpin" : "pin"]({
        threadId: thread.id,
      });
    } finally {
      setPinPending(false);
    }
  };

  const openThread = (split = false) => {
    navigate.toThread(thread.id, split ? { split: true } : undefined);
    onNavigate();
  };

  const commitRename = async () => {
    if (renameTitle === null || renamePending) return;
    const nextTitle = renameTitle.trim();
    if (!nextTitle || nextTitle === title) {
      setRenameTitle(null);
      return;
    }

    setRenamePending(true);
    try {
      await sdk.threads.update({ threadId: thread.id, title: nextTitle });
      setRenameTitle(null);
    } finally {
      setRenamePending(false);
    }
  };

  const workspaceLabel = thread.environment?.isWorktree
    ? "BB worktree"
    : (thread.environment?.name ?? "Workspace");

  const rowClass =
    "block min-w-0 cursor-pointer px-2.5 outline-none transition-[padding] " +
    "focus-visible:ring-2 focus-visible:ring-ring " +
    "group-hover/thread:pr-[4.75rem] group-focus-within/thread:pr-[4.75rem] " +
    `${childrenSummary ? "pb-1 pt-2" : "py-2"} ` +
    `${hasVisibleIndicator ? "pr-8" : "pr-2.5"}`;
  const renameInputClass =
    "h-6 min-w-0 flex-1 rounded border border-border bg-background px-1.5 text-sm " +
    "font-medium outline-none focus:border-ring focus:ring-1 focus:ring-ring disabled:opacity-60";
  const childrenBtnClass =
    "flex w-full min-w-0 items-center gap-1 rounded-b-lg px-2.5 pb-1.5 text-[11px] " +
    "leading-4 text-muted-foreground/70 outline-none hover:text-foreground " +
    "focus-visible:ring-2 focus-visible:ring-ring";
  const indicatorWrapClass =
    "pointer-events-none absolute right-3 top-3 transition-opacity " +
    "group-hover/thread:opacity-0 group-focus-within/thread:opacity-0";
  const hoverActionsClass =
    "pointer-events-none absolute right-1.5 top-1.5 flex items-center gap-0.5 opacity-0 " +
    "transition-opacity group-hover/thread:pointer-events-auto group-hover/thread:opacity-100 " +
    "group-focus-within/thread:pointer-events-auto group-focus-within/thread:opacity-100";
  const iconButtonClass =
    "grid size-7 place-items-center rounded-md text-muted-foreground " +
    "hover:bg-background hover:text-foreground";

  const handleRenameKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      event.currentTarget.blur();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setRenameTitle(null);
    }
  };

  const titleWeight = thread.isUnread && !isChild ? "font-semibold" : "font-medium";
  const metadataTitle = branchName ? `${projectName} - ${branchName}` : projectName;

  const renderContextDetail = () => {
    if (claimed?.group) {
      if (!claimed.detailLinks.length) return null;
      // A link opens its page, not the row, and never starts a drag.
      return (
        <span
          className="flex min-w-0 items-baseline gap-1.5 overflow-hidden"
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
        >
          {claimed.detailLinks.map((link, index) => (
            <UrlLink
              className={
                "shrink-0 text-[10px] leading-4 tabular-nums text-muted-foreground/55 " +
                "hover:text-muted-foreground hover:underline"
              }
              href={link.href}
              key={index}
              title={link.title ?? link.href}
            >
              {link.label}
            </UrlLink>
          ))}
        </span>
      );
    }
    if (claimed) return <span className="truncate">· {workspaceLabel}</span>;
    if (!branchName) return null;
    return (
      <span
        className="flex min-w-0 items-center gap-1"
        style={{ color: appearance.branchColor || undefined }}
      >
        <span aria-hidden="true">-</span>
        <BranchIcon />
        <span className="truncate">{branchName}</span>
      </span>
    );
  };

  return (
    <div
      className={`group/thread relative mr-2 rounded-lg transition-colors ${
        nested ? "" : "ml-2"
      } ${active ? "bg-accent text-accent-foreground" : "hover:bg-accent/60"}`}
      style={nested ? { marginLeft: appearance.threadIndent } : undefined}
    >
      <div
        role="link"
        tabIndex={0}
        {...splitProps}
        aria-current={active ? "page" : undefined}
        className={rowClass}
        data-sidebar-thread-id={thread.id}
        data-sidebar-thread-shortcut-target=""
        onKeyDown={(event) => {
          if (
            event.target === event.currentTarget &&
            (event.key === "Enter" || event.key === " ")
          ) {
            event.preventDefault();
            openThread(event.metaKey || event.ctrlKey);
          }
        }}
        onClick={(event) => {
          event.preventDefault();
          openThread(event.metaKey || event.ctrlKey);
        }}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {renameTitle !== null ? (
            <input
              aria-label="Thread title"
              className={renameInputClass}
              disabled={renamePending}
              onBlur={() => void commitRename()}
              onChange={(event) => setRenameTitle(event.target.value)}
              onClick={(event) => event.stopPropagation()}
              onKeyDown={handleRenameKeyDown}
              onMouseDown={(event) => event.stopPropagation()}
              ref={renameInputRef}
              value={renameTitle}
            />
          ) : (
            <span
              className={`truncate text-sm ${titleWeight}`}
              style={{ color: appearance.threadColor || undefined }}
              title={title}
            >
              {title}
            </span>
          )}
          {titleBadges?.length ? (
            <BadgeList
              badges={titleBadges}
              className="flex shrink-0 items-center gap-1"
            />
          ) : null}
        </span>

        {thread.isPinned || claimed ? (
          <span
            className={
              "mt-0.5 flex min-w-0 items-baseline gap-1 truncate text-[11px] " +
              "leading-4 text-muted-foreground/70"
            }
            title={metadataTitle}
          >
            <span
              className="shrink-0"
              style={{ color: appearance.projectColor || undefined }}
            >
              {projectName}
            </span>
            {renderContextDetail()}
          </span>
        ) : null}
        {metaBadges?.length ? (
          <BadgeList
            badges={metaBadges}
            className="mt-1 flex min-w-0 flex-wrap items-center gap-1"
          />
        ) : null}
      </div>

      {childrenSummary ? (
        <button
          aria-expanded={childrenSummary.expanded}
          className={childrenBtnClass}
          onClick={childrenSummary.onToggle}
          type="button"
        >
          <ChevronIcon collapsed={!childrenSummary.expanded} />
          <span>{childrenSummary.count} children</span>
          {childrenSummary.workingCount ? (
            <>
              <span aria-hidden="true">·</span>
              <svg
                aria-hidden="true"
                className="size-3 shrink-0 animate-spin text-primary"
                fill="none"
                viewBox="0 0 16 16"
              >
                <circle
                  className="opacity-25"
                  cx="8"
                  cy="8"
                  r="6"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <path
                  d="M14 8a6 6 0 0 0-6-6"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="2"
                />
              </svg>
              <span className="text-primary">
                {childrenSummary.workingCount} working
              </span>
            </>
          ) : null}
          {!childrenSummary.expanded && childrenSummary.hasActiveChild ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-foreground/70">1 open</span>
            </>
          ) : null}
        </button>
      ) : null}

      <div className={indicatorWrapClass}>
        <ThreadIndicator thread={thread} workingOnly={isChild} />
      </div>

      <div className={hoverActionsClass}>
        <button
          aria-label={thread.isPinned ? `Unpin ${title}` : `Pin ${title}`}
          className={`${iconButtonClass} disabled:opacity-50`}
          disabled={pinPending}
          onClick={() => void togglePin()}
          title={thread.isPinned ? "Unpin thread" : "Pin thread"}
          type="button"
        >
          <PinIcon filled={thread.isPinned} />
        </button>

        <ThreadActionsMenu
          thread={{
            ...thread,
            environment: thread.environment?.id
              ? { id: thread.environment.id, path: thread.environment.path }
              : null,
          }}
          requestRename={() => setRenameTitle(title)}
          trigger={(props) => (
            <button
              {...props}
              aria-label={`More actions for ${title}`}
              className={`${props.className ?? ""} ${iconButtonClass}`}
              title="More actions"
            >
              <MoreIcon />
            </button>
          )}
        />
      </div>
    </div>
  );
}

function ChildThreadRow({
  active,
  onNavigate,
  thread,
}: {
  active: boolean;
  onNavigate: () => void;
  thread: PluginSidebarThread;
}) {
  const appearance = useContext(AppearanceContext);
  const navigate = useBbNavigate();
  const { splitProps } = experimental_useSidebarThreadSplit(thread.id);
  const title = thread.title ?? thread.titleFallback ?? "Untitled thread";
  const working = isThreadWorking(thread);

  const openThread = (split = false) => {
    navigate.toThread(thread.id, split ? { split: true } : undefined);
    onNavigate();
  };

  const labelTone = active
    ? ""
    : working
      ? "text-foreground/85"
      : "text-muted-foreground/80 group-hover/child:text-foreground";

  const linkClass =
    "flex min-w-0 cursor-pointer items-center rounded-md py-[3px] pl-2 outline-none " +
    "transition-[padding] focus-visible:ring-2 focus-visible:ring-ring " +
    "group-hover/child:pr-7 group-focus-within/child:pr-7 " +
    `${working ? "pr-5" : "pr-1.5"}`;
  const indicatorClass =
    "pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 transition-opacity " +
    "group-hover/child:opacity-0 group-focus-within/child:opacity-0";
  const menuWrapClass =
    "pointer-events-none absolute right-0 top-0 opacity-0 transition-opacity " +
    "group-hover/child:pointer-events-auto group-hover/child:opacity-100 " +
    "group-focus-within/child:pointer-events-auto group-focus-within/child:opacity-100";
  const menuBtnClass =
    "grid size-6 place-items-center rounded-md text-muted-foreground " +
    "hover:bg-background hover:text-foreground";

  return (
    <div
      className={`group/child relative min-w-0 rounded-md transition-colors ${
        active ? "bg-accent text-accent-foreground" : "hover:bg-accent/50"
      }`}
    >
      <a
        {...splitProps}
        aria-current={active ? "page" : undefined}
        className={linkClass}
        data-sidebar-thread-id={thread.id}
        data-sidebar-thread-shortcut-target=""
        href="#"
        onClick={(event) => {
          event.preventDefault();
          openThread(event.metaKey || event.ctrlKey);
        }}
      >
        <span
          className={`min-w-0 flex-1 truncate text-xs font-normal leading-5 ${labelTone}`}
          style={{ color: appearance.childThreadColor || undefined }}
          title={title}
        >
          {title}
        </span>
      </a>

      {working ? (
        <div className={indicatorClass}>
          <ThreadIndicator thread={thread} workingOnly />
        </div>
      ) : null}

      <div className={menuWrapClass}>
        <ThreadActionsMenu
          thread={{
            ...thread,
            environment: thread.environment?.id
              ? { id: thread.environment.id, path: thread.environment.path }
              : null,
          }}
          trigger={(props) => (
            <button
              {...props}
              aria-label={`More actions for ${title}`}
              className={`${props.className ?? ""} ${menuBtnClass}`}
              title="More actions"
            >
              <MoreIcon />
            </button>
          )}
        />
      </div>
    </div>
  );
}

export function ChildThreadList({
  activeThreadId,
  children,
  expanded,
  limitThreads,
  onNavigate,
}: {
  activeThreadId: string | null;
  children: readonly PluginSidebarThread[];
  expanded: boolean;
  limitThreads: boolean;
  onNavigate: () => void;
}) {
  const [showAll, setShowAll] = useState(false);
  if (!expanded) return null;

  const visibleChildren =
    limitThreads && !showAll ? children.slice(0, 5) : children;
  const hiddenCount = children.length - visibleChildren.length;

  return (
    <div className="ml-7 mr-2 border-l border-border/70 pl-1">
      {visibleChildren.map((child) => (
        <ChildThreadRow
          active={child.id === activeThreadId}
          key={child.id}
          onNavigate={onNavigate}
          thread={child}
        />
      ))}
      {hiddenCount > 0 ? (
        <button
          className={
            "w-full rounded-md py-[3px] pl-2 text-left text-[11px] leading-5 " +
            "text-muted-foreground opacity-55 transition-opacity hover:bg-accent/50 " +
            "hover:text-foreground hover:opacity-100 focus-visible:opacity-100"
          }
          onClick={() => setShowAll(true)}
          type="button"
        >
          +{hiddenCount} more
        </button>
      ) : null}
    </div>
  );
}

export function ThreadBlock({
  thread,
  children,
  activeThreadId,
  expanded,
  limitChildren,
  nested = false,
  onNavigate,
  onToggleChildren,
  projectName,
}: {
  thread: PluginSidebarThread;
  children: readonly PluginSidebarThread[];
  activeThreadId: string | null;
  expanded: boolean;
  limitChildren: boolean;
  nested?: boolean;
  onNavigate: () => void;
  onToggleChildren: () => void;
  projectName: string;
}) {
  return (
    <>
      <ThreadRow
        active={thread.id === activeThreadId}
        childrenSummary={
          children.length
            ? {
                count: children.length,
                workingCount: children.filter(isThreadWorking).length,
                expanded,
                hasActiveChild: children.some(
                  (child) => child.id === activeThreadId,
                ),
                onToggle: onToggleChildren,
              }
            : undefined
        }
        nested={nested}
        onNavigate={onNavigate}
        projectName={projectName}
        thread={thread}
      />
      {children.length ? (
        <ChildThreadList
          activeThreadId={activeThreadId}
          children={children}
          expanded={expanded}
          limitThreads={limitChildren}
          onNavigate={onNavigate}
        />
      ) : null}
    </>
  );
}
