import { z } from "zod";

export const appearanceSchema = z.object({
  projectColor: z.string().regex(/^$|^#[0-9a-fA-F]{6}$/),
  branchColor: z.string().regex(/^$|^#[0-9a-fA-F]{6}$/),
  threadColor: z.string().regex(/^$|^#[0-9a-fA-F]{6}$/),
  childThreadColor: z.string().regex(/^$|^#[0-9a-fA-F]{6}$/),
  threadIndent: z.number().int().min(8).max(40),
}).strict();

export type Appearance = z.infer<typeof appearanceSchema>;

export const defaultAppearance: Appearance = {
  projectColor: "#349383",
  branchColor: "#7783df",
  threadColor: "",
  childThreadColor: "",
  threadIndent: 25,
};

export interface PalettePreset {
  id: string;
  label: string;
  projectColor: string;
  branchColor: string;
  swatches: readonly [string, string, string, string, string, string];
}

/** Curated palettes matching Sages' Color palette presets. */
export const PALETTE_PRESETS: readonly PalettePreset[] = [
  {
    id: "default",
    label: "Default",
    projectColor: "#349383",
    branchColor: "#7783df",
    swatches: ["#349383", "#7783df", "#10b981", "#f59e0b", "#f43f5e", "#3b82f6"],
  },
  {
    id: "catppuccin",
    label: "Catppuccin",
    projectColor: "#94e2d5",
    branchColor: "#cba6f7",
    swatches: ["#94e2d5", "#cba6f7", "#a6e3a1", "#f9e2af", "#f38ba8", "#89b4fa"],
  },
  {
    id: "tokyo-night",
    label: "Tokyo Night",
    projectColor: "#2ac3de",
    branchColor: "#bb9af7",
    swatches: ["#2ac3de", "#bb9af7", "#9ece6a", "#e0af68", "#f7768e", "#7aa2f7"],
  },
  {
    id: "nord",
    label: "Nord",
    projectColor: "#88c0d0",
    branchColor: "#b48ead",
    swatches: ["#88c0d0", "#b48ead", "#a3be8c", "#ebcb8b", "#bf616a", "#81a1c1"],
  },
  {
    id: "rose-pine",
    label: "Rosé Pine",
    projectColor: "#9ccfd8",
    branchColor: "#c4a7e7",
    swatches: ["#9ccfd8", "#c4a7e7", "#31748f", "#f6c177", "#eb6f92", "#56949f"],
  },
  {
    id: "gruvbox",
    label: "Gruvbox",
    projectColor: "#689d6a",
    branchColor: "#b16286",
    swatches: ["#689d6a", "#b16286", "#98971a", "#d79921", "#cc241d", "#458588"],
  },
  {
    id: "solarized",
    label: "Solarized",
    projectColor: "#2aa198",
    branchColor: "#6c71c4",
    swatches: ["#2aa198", "#6c71c4", "#859900", "#b58900", "#dc322f", "#268bd2"],
  },
] as const;

export function matchingPaletteId(
  appearance: Pick<
    Appearance,
    "projectColor" | "branchColor" | "threadColor" | "childThreadColor"
  >,
): string {
  if (appearance.threadColor !== "" || appearance.childThreadColor !== "") {
    return "custom";
  }
  const project = appearance.projectColor.toLowerCase();
  const branch = appearance.branchColor.toLowerCase();
  const match = PALETTE_PRESETS.find(
    (preset) =>
      preset.projectColor.toLowerCase() === project &&
      preset.branchColor.toLowerCase() === branch,
  );
  return match ? match.id : "custom";
}
