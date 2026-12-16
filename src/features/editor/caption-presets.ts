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
] as const;

export type CaptionPreset = (typeof captionPresets)[number]["id"];

export function getCaptionPreset(preset: CaptionPreset) {
  return captionPresets.find((item) => item.id === preset) ?? captionPresets[0];
}
