export const captionPresets = [
  {
    id: "clean",
    name: "Clean",
    description: "Quiet, high-contrast subtitles",
    className: "bg-foreground/85 text-background font-medium",
    settings: { font: "Inter", size: 40, bold: false, animation: "none", position: "bottom", lineLength: 32 },
  },
  {
    id: "punchy",
    name: "Punchy",
    description: "Large type with a quick pop",
    className: "bg-primary text-primary-foreground font-extrabold uppercase",
    settings: { font: "Manrope", size: 52, bold: true, animation: "pop", position: "center", lineLength: 22 },
  },
  {
    id: "paper",
    name: "Paper",
    description: "Warm editorial captions",
    className: "bg-secondary text-secondary-foreground font-bold",
    settings: { font: "Manrope", size: 40, bold: true, animation: "fade", position: "bottom", lineLength: 30 },
  },
  {
    id: "karaoke",
    name: "Karaoke",
    description: "Follow each spoken word",
    className: "bg-foreground/85 text-background font-bold",
    settings: { font: "Manrope", size: 44, bold: true, animation: "pop", position: "center", lineLength: 26 },
  },
  {
    id: "editorial",
    name: "Editorial",
    description: "Compact, film-like subtitles",
    className: "bg-foreground/75 text-background font-medium",
    settings: { font: "Inter", size: 34, bold: false, animation: "fade", position: "bottom", lineLength: 40 },
  },
  {
    id: "headline",
    name: "Headline",
    description: "A centered statement for key lines",
    className: "bg-primary text-primary-foreground font-bold",
    settings: { font: "Manrope", size: 48, bold: true, animation: "pop", position: "top", lineLength: 24 },
  },
  {
    id: "spotlight",
    name: "Spotlight Center",
    description: "Oversized active word at center",
    className: "caption-template caption-template-spotlight",
    settings: { font: "Manrope", size: 51, bold: true, animation: "pop", position: "center", mode: "highlight", lineLength: 28 },
  },
  {
    id: "scribble",
    name: "Scribble Highlight",
    description: "A sketched underline on the word being spoken",
    className: "caption-template caption-template-scribble",
    settings: { font: "Inter", size: 43, bold: true, animation: "none", position: "center", mode: "highlight", lineLength: 28 },
  },
  {
    id: "contrast",
    name: "Contrast Text",
    description: "Muted line with a bright active word",
    className: "caption-template caption-template-contrast",
    settings: { font: "Inter", size: 42, bold: true, animation: "none", position: "bottom", mode: "highlight", lineLength: 28 },
  },
  {
    id: "gradient",
    name: "Gradient Center",
    description: "A bright two-tone sweep through each word",
    className: "caption-template caption-template-gradient",
    settings: { font: "Manrope", size: 54, bold: true, animation: "pop", position: "center", mode: "line", lineLength: 28 },
  },
  {
    id: "roaming",
    name: "Multi Position",
    description: "Highlighting changes position between caption cues",
    className: "caption-template caption-template-roaming",
    settings: { font: "Manrope", size: 44, bold: true, animation: "none", position: "center", mode: "highlight", lineLength: 28 },
  },
  {
    id: "roaming-plain",
    name: "Multi Position Plain",
    description: "A clean line that changes position between cues",
    className: "caption-template caption-template-roaming-plain",
    settings: { font: "Inter", size: 40, bold: true, animation: "none", position: "bottom", mode: "line", lineLength: 28 },
  },
  {
    id: "scroll",
    name: "Scroll Text",
    description: "Text drifts across the middle as the line plays",
    className: "caption-template caption-template-scroll",
    settings: { font: "Manrope", size: 46, bold: true, animation: "none", position: "center", mode: "line", lineLength: 28 },
  },
  {
    id: "editorial-mix",
    name: "Editorial Mix",
    description: "Mixes italic text with heavier active words",
    className: "caption-template caption-template-editorial-mix",
    settings: { font: "Inter", size: 47, bold: true, animation: "none", position: "center", mode: "highlight", lineLength: 28 },
  },
] as const;

export type CaptionPreset = (typeof captionPresets)[number]["id"];

export const captionPresetIds = captionPresets.map(preset => preset.id);

export function getCaptionPreset(preset?: string) {
  return captionPresets.find((item) => item.id === preset) ?? captionPresets[0];
}

export function isDesignedCaption(preset?: string) {
  return getCaptionPreset(preset).className.startsWith("caption-template ");
}

export function captionPosition(preset: string | undefined, position: "top" | "center" | "bottom" | undefined, index: number) {
  if (preset === "roaming" || preset === "roaming-plain") {
    const positions = ["center", "bottom", "top"] as const;
    return positions[index % positions.length];
  }
  return position ?? "bottom";
}


export function captionGradientBand(index: number, length: number) {
  return Math.round(index * 4 / Math.max(1, length - 1));
}
