import { useEffect, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import { toast } from "sonner";
import type { rpcContract } from "../server";
import {
  PALETTE_PRESETS,
  appearanceSchema,
  matchingPaletteId,
  type Appearance,
} from "../appearance";
import { Button } from "../components/ui/button";
import { BranchIcon, ChevronIcon } from "./primitives";
import { useAppearance } from "./state";

type ColorKey =
  | "projectColor"
  | "branchColor"
  | "threadColor"
  | "childThreadColor";

const COLOR_FIELDS: readonly { key: ColorKey; label: string }[] = [
  { key: "projectColor", label: "Project name" },
  { key: "branchColor", label: "Branch name" },
  { key: "threadColor", label: "Thread name" },
  { key: "childThreadColor", label: "Child thread name" },
];

export function AppearanceSettings() {
  const rpc = useRpc<typeof rpcContract>();
  const appearance = useAppearance();
  const [draft, setDraft] = useState<Appearance>(appearance);
  const [showCustom, setShowCustom] = useState(
    () => matchingPaletteId(appearance) === "custom",
  );
  const [saving, setSaving] = useState(false);
  const parsed = appearanceSchema.safeParse(draft);
  const activePalette = showCustom ? "custom" : matchingPaletteId(draft);

  useEffect(() => {
    setDraft(appearance);
    setShowCustom(matchingPaletteId(appearance) === "custom");
  }, [appearance]);

  const save = async () => {
    if (!parsed.success || saving) return;
    setSaving(true);
    try {
      setDraft(await rpc.call("updateAppearance", parsed.data));
      toast.success("Sidebar appearance saved");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn’t save appearance",
      );
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    if (saving) return;
    setSaving(true);
    try {
      setDraft(await rpc.call("resetAppearance", {}));
      toast.success("Sidebar appearance reset");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn’t reset appearance",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="max-w-xl space-y-5 rounded-lg border border-border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="space-y-2.5">
        <div>
          <p className="text-sm font-medium text-foreground">Color palette</p>
          <p className="text-xs text-muted-foreground">
            Pick a curated palette matching Sages, or choose Custom to tune
            individual label colors.
          </p>
        </div>
        <div
          role="radiogroup"
          aria-label="Color palette"
          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
        >
          {PALETTE_PRESETS.map((preset) => {
            const selected = activePalette === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  setShowCustom(false);
                  setDraft((current) => ({
                    ...current,
                    projectColor: preset.projectColor,
                    branchColor: preset.branchColor,
                    threadColor: "",
                    childThreadColor: "",
                  }));
                }}
                className={`flex flex-col items-start gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                  selected
                    ? "border-foreground/50 bg-accent/60"
                    : "border-border hover:border-foreground/30 hover:bg-accent/30"
                }`}
              >
                <span className="text-xs font-medium text-foreground">
                  {preset.label}
                </span>
                <span className="flex items-center gap-1" aria-hidden="true">
                  {preset.swatches.map((hex, index) => (
                    <span
                      key={index}
                      className="size-2.5 rounded-full ring-1 ring-black/10 dark:ring-white/15"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            role="radio"
            aria-checked={activePalette === "custom"}
            onClick={() => setShowCustom(true)}
            className={`flex flex-col items-start gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
              activePalette === "custom"
                ? "border-foreground/50 bg-accent/60"
                : "border-border hover:border-foreground/30 hover:bg-accent/30"
            }`}
          >
            <span className="text-xs font-medium text-foreground">Custom</span>
            <span className="flex items-center gap-1" aria-hidden="true">
              {[
                draft.projectColor || "#349383",
                draft.branchColor || "#7783df",
              ].map((hex, index) => (
                <span
                  key={index}
                  className="size-2.5 rounded-full ring-1 ring-black/10 dark:ring-white/15"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </span>
          </button>
        </div>
      </div>

      {activePalette === "custom" ? (
        <div className="space-y-3 rounded-lg border border-border/80 p-3">
          {COLOR_FIELDS.map(({ key, label }) => {
            const valid = /^$|^#[0-9a-fA-F]{6}$/.test(draft[key]);
            return (
              <label
                className="grid gap-2 sm:grid-cols-[1fr_auto_8rem] sm:items-center"
                key={key}
              >
                <span className="text-sm font-medium text-foreground">
                  {label}
                </span>
                <input
                  aria-label={`${label} color picker`}
                  className="h-8 w-10 cursor-pointer rounded border border-input bg-transparent p-1"
                  key={valid && draft[key] ? "color" : "theme"}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      [key]: event.target.value,
                    }))
                  }
                  type="color"
                  value={valid && draft[key] ? draft[key] : undefined}
                />
                <input
                  aria-invalid={!valid}
                  className={
                    "h-8 rounded-md border border-input bg-background px-2 font-mono text-xs " +
                    "text-foreground outline-none focus:border-ring aria-[invalid=true]:border-destructive"
                  }
                  maxLength={7}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      [key]: event.target.value,
                    }))
                  }
                  placeholder="Use theme"
                  spellCheck={false}
                  value={draft[key]}
                />
              </label>
            );
          })}
        </div>
      ) : null}

      <label className="grid gap-2 sm:grid-cols-[1fr_12rem] sm:items-center">
        <span>
          <span className="block text-sm font-medium text-foreground">
            Thread indentation
          </span>
          <span className="text-xs text-muted-foreground">
            {draft.threadIndent}px from the left edge
          </span>
        </span>
        <input
          aria-label="Thread indentation"
          max={40}
          min={8}
          onChange={(event) =>
            setDraft((current) => ({
              ...current,
              threadIndent: event.target.valueAsNumber,
            }))
          }
          step={1}
          type="range"
          value={draft.threadIndent}
        />
      </label>

      <div className="rounded-md bg-muted/50 p-3">
        <div className="mx-2 flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium">
          <ChevronIcon collapsed={false} />
          <span style={{ color: draft.projectColor || undefined }}>
            Example project
          </span>
          <span
            className="flex items-center gap-1 opacity-75"
            style={{ color: draft.branchColor || undefined }}
          >
            <span aria-hidden="true">-</span>
            <BranchIcon />
            main
          </span>
        </div>
        <div
          className="mr-2 rounded-lg"
          style={{ marginLeft: draft.threadIndent }}
        >
          <div
            className="px-2.5 py-2 text-sm font-medium"
            style={{ color: draft.threadColor || undefined }}
          >
            Example thread
          </div>
        </div>
        <div className="ml-7 mr-2 border-l border-border/70 pl-1">
          <div
            className="py-[3px] pl-2 text-xs leading-5"
            style={{ color: draft.childThreadColor || undefined }}
          >
            Child thread
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <Button
          className="mr-auto"
          onClick={() =>
            void rpc.call("refreshSections", {}).then(
              () => toast.success("Sections refreshed"),
              () => toast.error("Couldn’t refresh sections"),
            )
          }
          size="sm"
          type="button"
          variant="ghost"
        >
          Refresh sections
        </Button>
        <Button
          disabled={saving}
          onClick={() => void reset()}
          size="sm"
          type="button"
          variant="outline"
        >
          Reset
        </Button>
        <Button disabled={saving || !parsed.success} size="sm" type="submit">
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
