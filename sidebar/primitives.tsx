import { useEffect, useRef, type ReactNode } from "react";
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { UrlLink } from "@get-bb/plugin-sdk/app";
import type { Badge, SectionLink } from "../sections";

export function SortableList({
  children,
  items,
  onDragEnd,
}: {
  children: ReactNode;
  items: string[];
  onDragEnd: (event: DragEndEvent) => void;
}) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 6 },
    }),
  );

  // @dnd-kit's pointer/mouse sensors suppress post-drag clicks via a capture
  // listener on `document` that calls `stopPropagation()` without
  // `preventDefault()`. When the dragged item contains an `<a href>`, blocking
  // propagation stops React's RouteAnchor handler from calling `preventDefault()`,
  // so the browser executes the native link navigation and reloads the whole app.
  // Intercept the post-drag click on `window` in the capture phase first and
  // call both `preventDefault()` and `stopPropagation()`.
  const dragClickGuard = useRef<{
    finish: () => void;
    cleanup: () => void;
  } | null>(null);

  useEffect(() => () => dragClickGuard.current?.cleanup(), []);

  const handleDragStart = () => {
    dragClickGuard.current?.cleanup();
    let ended = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const cleanup = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      window.removeEventListener("click", suppressClick, { capture: true });
      if (dragClickGuard.current?.cleanup === cleanup) {
        dragClickGuard.current = null;
      }
    };
    const suppressClick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (ended) cleanup();
    };
    window.addEventListener("click", suppressClick, { capture: true });
    dragClickGuard.current = {
      finish: () => {
        ended = true;
        if (timer === null) {
          timer = setTimeout(cleanup, 50);
        }
      },
      cleanup,
    };
  };

  const handleDragEnd = (event: DragEndEvent) => {
    dragClickGuard.current?.finish();
    onDragEnd(event);
  };

  const handleDragCancel = () => {
    dragClickGuard.current?.finish();
  };

  return (
    <DndContext
      collisionDetection={closestCenter}
      onDragCancel={handleDragCancel}
      onDragEnd={handleDragEnd}
      onDragStart={handleDragStart}
      sensors={sensors}
    >
      <SortableContext items={items} strategy={verticalListSortingStrategy}>
        {children}
      </SortableContext>
    </DndContext>
  );
}
export function SortableListItem({
  children,
  disabled,
  id,
}: {
  children: ReactNode;
  disabled: boolean;
  id: string;
}) {
  const { isDragging, listeners, setNodeRef, transform, transition } =
    useSortable({ id, disabled });

  return (
    <div
      {...listeners}
      className="relative space-y-px"
      ref={setNodeRef}
      style={{
        opacity: isDragging ? 0.55 : undefined,
        position: isDragging ? "relative" : undefined,
        transform: CSS.Translate.toString(transform),
        transition,
        zIndex: isDragging ? 20 : undefined,
      }}
    >
      {children}
    </div>
  );
}

export function BranchIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-3 shrink-0"
      fill="none"
      viewBox="0 0 16 16"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="4" cy="3" r="1.5" />
      <circle cx="4" cy="13" r="1.5" />
      <circle cx="12" cy="5" r="1.5" />
      <path d="M4 4.5v7M10.5 5H9a5 5 0 0 0-5 5" />
    </svg>
  );
}

export function PinIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className="size-3.5"
      fill={filled ? "currentColor" : "none"}
      viewBox="0 0 16 16"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m10.5 2.5 3 3-2 1.25-.5 3.5-1.1 1.1-5.25-5.25 1.1-1.1 3.5-.5 1.25-2Z" />
      <path d="m6.4 9.6-3.9 3.9M2.5 13.5l1-1" />
    </svg>
  );
}

export function MoreIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-4"
      viewBox="0 0 16 16"
      fill="currentColor"
    >
      <circle cx="3" cy="8" r="1.25" />
      <circle cx="8" cy="8" r="1.25" />
      <circle cx="13" cy="8" r="1.25" />
    </svg>
  );
}

export function NewThreadIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-3.5"
      fill="none"
      viewBox="0 0 16 16"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d={
          "M3 3.5h7.5A1.5 1.5 0 0 1 12 5v4a1.5 1.5 0 0 1-1.5 1.5H7L4 13" +
          "v-2.5H3A1.5 1.5 0 0 1 1.5 9V5A1.5 1.5 0 0 1 3 3.5Z"
        }
      />
      <path d="M12.5 1.5v4M10.5 3.5h4" />
    </svg>
  );
}

export function NewProjectIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-3.5"
      fill="none"
      viewBox="0 0 16 16"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d={
          "M1.75 4.25A1.5 1.5 0 0 1 3.25 2.75h3l1.5 1.5h5A1.5 1.5 0 0 1 14.25 5.75" +
          "v5A1.5 1.5 0 0 1 12.75 12.25h-9.5a1.5 1.5 0 0 1-1.5-1.5v-6.5Z"
        }
      />
      <path d="M8 7v3M6.5 8.5h3" />
    </svg>
  );
}

export function ChevronIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className={`size-3 shrink-0 transition-transform ${collapsed ? "-rotate-90" : ""}`}
      fill="none"
      viewBox="0 0 16 16"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m4 6 4 4 4-4" />
    </svg>
  );
}

/** Chevrons pinched inward to collapse every group, or splayed to expand. */
export function CollapseAllIcon({ expand }: { expand: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className="size-3.5"
      fill="none"
      viewBox="0 0 16 16"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {expand ? (
        <path d="m4.5 6 3.5-3.5 3.5 3.5M4.5 10l3.5 3.5 3.5-3.5" />
      ) : (
        <path d="m4.5 2.5 3.5 3.5 3.5-3.5M4.5 13.5l3.5-3.5 3.5 3.5" />
      )}
    </svg>
  );
}

export function PlusIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-3.5"
      fill="none"
      viewBox="0 0 16 16"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M8 3.25v9.5M3.25 8h9.5" />
    </svg>
  );
}

export function EyeIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-3.5"
      fill="none"
      viewBox="0 0 16 16"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M1.5 8s2.4-4 6.5-4 6.5 4 6.5 4-2.4 4-6.5 4-6.5-4-6.5-4Z" />
      <circle cx="8" cy="8" r="1.75" />
    </svg>
  );
}

export function EyeOffIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-3.5"
      fill="none"
      viewBox="0 0 16 16"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 2l12 12" />
      <path d="M6.6 6.7a1.75 1.75 0 0 0 2.7 2.2" />
      <path d="M4.2 4.8C2.5 6 1.5 8 1.5 8s2.4 4 6.5 4c1.3 0 2.4-.4 3.4-1" />
      <path d="M6.3 4.2A7 7 0 0 1 8 4c4.1 0 6.5 4 6.5 4a12 12 0 0 1-1.6 2" />
    </svg>
  );
}

const BADGE_TONES: Record<Badge["tone"], string> = {
  neutral: "border-border text-muted-foreground",
  info: "border-sky-500/40 text-sky-600 dark:text-sky-400",
  success: "border-emerald-500/40 text-emerald-600 dark:text-emerald-400",
  warning: "border-amber-500/50 text-amber-600 dark:text-amber-400",
  danger: "border-red-500/50 text-red-600 dark:text-red-400",
};

/** A section provider's badges; a badge with a link opens it, not the row. */
export function BadgeList({
  badges,
  className,
}: {
  badges: readonly Badge[];
  className: string;
}) {
  return (
    <span
      className={className}
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {badges.map((badge, index) => {
        const badgeStyle =
          "inline-flex h-4 max-w-full items-center truncate rounded border " +
          `px-1 text-[10px] leading-none ${BADGE_TONES[badge.tone]}`;
        return badge.href ? (
          <UrlLink
            className={badgeStyle}
            href={badge.href}
            key={index}
            title={badge.title ?? undefined}
          >
            {badge.label}
          </UrlLink>
        ) : (
          <span
            className={badgeStyle}
            key={index}
            title={badge.title ?? undefined}
          >
            {badge.label}
          </span>
        );
      })}
    </span>
  );
}

const LINK_STATUS_LABELS = {
  working: "Working",
  unread: "New reply",
  error: "Last turn failed",
} as const;

const LINK_STATUS_COLORS = {
  working: "animate-pulse bg-amber-500",
  unread: "bg-emerald-500",
  error: "bg-destructive",
} as const;

/** A link's status: one small dot, its color saying which. */
export function StatusDot({
  status,
  className = "",
}: {
  status: SectionLink["status"];
  className?: string;
}) {
  if (!status) return null;
  return (
    <span
      aria-label={LINK_STATUS_LABELS[status]}
      title={LINK_STATUS_LABELS[status]}
      className={`size-1.5 shrink-0 rounded-full ${LINK_STATUS_COLORS[status]} ${className}`.trim()}
      role="img"
    />
  );
}

export function MenuButton({
  children,
  destructive = false,
  onClick,
}: {
  children: ReactNode;
  destructive?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className={`flex w-full rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent ${
        destructive ? "text-destructive" : ""
      }`}
      onClick={onClick}
      role="menuitem"
      type="button"
    >
      {children}
    </button>
  );
}
