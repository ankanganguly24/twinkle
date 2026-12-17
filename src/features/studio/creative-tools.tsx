"use client";

import { Captions } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TabsContent } from "@/components/ui/tabs";
import { CaptionLine } from "./caption-line";
import { captionPresets, getCaptionPreset, type CaptionPreset } from "@/features/editor/caption-presets";

export type CaptionStyle = CaptionPreset;

const sampleCaption = "Make the first rep count.";

export function CaptionOverlay({ style, text, sample }: { style: CaptionStyle; text: string; sample: boolean }) {
  const preset = getCaptionPreset(style);
  const caption = text.trim() || (sample ? sampleCaption : "");
  if (!caption) return null;
  return <div className={`pointer-events-none absolute inset-x-3 flex justify-center text-center ${preset.settings.position === "center" ? "top-1/2 -translate-y-1/2" : preset.settings.position === "top" ? "top-[10%]" : "bottom-14"}`}>
    <CaptionLine preset={style} words={caption.split(/\s+/).map((text, index) => ({ text, highlight: index === 1 }))} />
  </div>;
}

export function CreativeTools({ style, styleBusy, onStyle, caption, onCaption, canGenerate, onMedia }: {
  style: CaptionStyle;
  styleBusy: boolean;
  onStyle: (style: CaptionStyle) => void;
  caption: string;
  onCaption: (text: string) => void;
  canGenerate: boolean;
  onMedia: () => void;
}) {
  return <>
    <TabsContent value="style" className="space-y-4 p-4 sm:p-5">
      <div>
        <h2 className="text-xl">Caption templates</h2>
        <p className="mt-1 text-sm text-muted-foreground">Choose a template, then choose how its words move with your voice.</p>
      </div>
      <div role="group" aria-label="Caption style presets" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {captionPresets.map((preset) => (
          <button key={preset.id} type="button" disabled={styleBusy} aria-pressed={style === preset.id}
            className={`grid gap-3 border p-3 text-left disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-ring ${style === preset.id ? "border-primary bg-secondary" : "bg-background hover:bg-secondary"}`}
            onClick={() => onStyle(preset.id)}>
            <span aria-hidden className="grid min-h-20 place-items-center bg-foreground p-1 text-center text-xs"><CaptionLine preset={preset.id} words={[{ text: "Your", highlight: false }, { text: "next", highlight: true }, { text: "move", highlight: false }]} /></span>
            <span className="text-sm font-semibold">{preset.name}</span>
            <span className="text-xs text-muted-foreground">{preset.description}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Selecting a template applies it to your captions and MP4 export.</p>
    </TabsContent>
    <TabsContent value="captions" className="space-y-4 p-4 sm:p-5">
      <div className="flex items-center gap-2"><Captions className="size-5 text-primary" /><h2 className="text-xl">Captions</h2></div>
      {!canGenerate && <div className="grid justify-items-start gap-2 text-sm">
        <p className="text-muted-foreground">Upload your video to generate captions automatically.</p>
        <Button type="button" variant="outline" onClick={onMedia}>Open Media</Button>
      </div>}
      <details className="border-t pt-3">
        <summary className="cursor-pointer text-sm font-semibold">Try a style with sample text</summary>
        <label className="mt-3 grid gap-2 text-sm">
          Preview text
          <Input maxLength={120} value={caption} onChange={(event) => onCaption(event.target.value)} placeholder={sampleCaption} />
        </label>
      </details>
    </TabsContent>
  </>;
}
