"use client";

import { useRef, useState } from "react";
import { Captions, Film, Focus, Image as ImageIcon, Scissors, Sparkles, Trash2, Upload, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getStockMedia } from "@/features/editor/editor-client";
import { z } from "zod";
import { TabsContent } from "@/components/ui/tabs";

const presets = [
  { id: "clean", title: "Clean", className: "bg-foreground/85 text-card font-medium" },
  { id: "punchy", title: "Punchy", className: "bg-primary text-foreground font-extrabold uppercase" },
  { id: "paper", title: "Paper", className: "bg-secondary text-foreground font-bold" },
] as const;
export type CaptionStyle = (typeof presets)[number]["id"];

const hookTools = [
  { id: "captions", title: "AI Captions", description: "Generate timed subtitles from speech.", icon: Captions },
  { id: "broll", title: "AI Auto B-rolls", description: "Plan cutaways for key moments.", icon: Film },
  { id: "zoom", title: "AI Auto Zooms", description: "Plan where to zoom in for emphasis.", icon: Focus },
  { id: "hook", title: "AI Hook Title", description: "Plan an attention-grabbing opening title.", icon: Sparkles },
] as const;
const aiOptions = [
  { id: "silence", title: "Trim long pauses", description: "Keep the pace moving.", icon: Scissors },
  { id: "audio", title: "Clean up speech", description: "Reduce background noise.", icon: Volume2 },
] as const;

type Cutaway = { id: string; name: string; time: number };
const stockAsset = z.object({ title: z.string(), url: z.string().regex(/^\/(?!\/)/), attribution: z.string(), terms: z.string() });
type StockAsset = z.infer<typeof stockAsset>;
const sampleCaption = "Make the first rep count.";

export function CaptionOverlay({ style, text, sample }: { style: CaptionStyle; text: string; sample: boolean }) {
  const preset = presets.find((item) => item.id === style) ?? presets[0];
  const caption = text.trim() || (sample ? sampleCaption : "");
  if (!caption) return null;
  return <div className="pointer-events-none absolute inset-x-3 bottom-14 flex justify-center">
    <span className={`max-w-full break-words px-3 py-1 text-center text-sm sm:text-base ${preset.className}`}>{caption}</span>
  </div>;
}

export function CreativeTools({ style, onStyle, caption, onCaption, position, onTool, canGenerate, onMedia }: {
  style: CaptionStyle;
  onStyle: (style: CaptionStyle) => void;
  caption: string;
  onCaption: (text: string) => void;
  position: number;
  onTool: (tool: string) => void;
  canGenerate: boolean;
  onMedia: () => void;
}) {
  const [options, setOptions] = useState<string[]>([]);
  const [cutaways, setCutaways] = useState<Cutaway[]>([]);
  const [fileError, setFileError] = useState("");
  const chooser = useRef<HTMLInputElement>(null);
  const [pickerTime, setPickerTime] = useState<number | null>(null);
  const [stock, setStock] = useState<StockAsset[]>([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"b-roll" | "image">("b-roll");
  const [loading, setLoading] = useState(false);
  const searchId = useRef(0);

  async function searchStock(type: "b-roll" | "image", search: string) {
    const id = ++searchId.current;
    setCategory(type);
    setLoading(true);
    setFileError("");
    try {
      const result = await getStockMedia(search.trim(), type);
      if (searchId.current === id) {
        setStock(result.assets.flatMap((item) => {
          const asset = stockAsset.safeParse(item);
          return asset.success ? [asset.data] : [];
        }));
      }
    } catch {
      if (searchId.current === id) {
        setStock([]);
        setFileError("Couldn’t load the media library. Try again or choose your own file.");
      }
    } finally {
      if (searchId.current === id) setLoading(false);
    }
  }

  function addCutaway(name: string) {
    if (pickerTime === null) return;
    const time = pickerTime;
    setCutaways((current) => [...current, { id: crypto.randomUUID(), name, time }].sort((a, b) => a.time - b.time));
    setPickerTime(null);
  }

  return <>
    <TabsContent value="style" className="space-y-4 p-4 sm:p-5">
      <div>
        <h2 className="text-xl">Caption style</h2>
        <p className="mt-1 text-sm text-muted-foreground">Choose a look and see it on your video preview.</p>
      </div>
      <div role="group" aria-label="Caption style presets" className="grid gap-2 sm:grid-cols-3">
        {presets.map((preset) => (
          <button key={preset.id} type="button" aria-pressed={style === preset.id}
            className={`grid gap-3 border p-3 text-left focus-visible:outline-2 focus-visible:outline-ring ${style === preset.id ? "border-primary bg-secondary" : "bg-background hover:bg-secondary"}`}
            onClick={() => onStyle(preset.id)}>
            <span aria-hidden className={`justify-self-start px-2 py-1 text-xs ${preset.className}`}>Your next rep</span>
            <span className="text-sm font-semibold">{preset.title}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">Preview only.</p>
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
    <TabsContent value="ai" className="space-y-4 p-4 sm:p-5">
      <div><h2 className="text-xl">Hook them</h2></div>
      <ul className="divide-y border bg-background">
        {hookTools.map(({ id, title, description, icon: Icon }) => (
          <li key={id} className="flex items-center gap-3 p-3">
            <Icon className="size-5 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{title}</p>
              <p className="mt-1 text-xs text-muted-foreground">{description}</p>
            </div>
            {id === "captions" || id === "broll" ?
              <Button type="button" size="sm" variant="outline" onClick={() => onTool(id)}>{id === "captions" ? "Open captions" : "Choose media"}</Button> :
              <span className="shrink-0 text-xs text-muted-foreground">Coming soon</span>}
          </li>
        ))}
      </ul>
      <p className="text-sm font-semibold">Plan other edits</p>
      <ul className="divide-y border bg-background">
        {aiOptions.map(({ id, title, description, icon: Icon }) => (
          <li key={id}><label className="flex items-center gap-3 p-3">
            <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">{title}</span>
              <span className="block text-xs text-muted-foreground">{description}</span>
            </span>
            <Switch aria-label={title} checked={options.includes(id)} onCheckedChange={(on) => setOptions((current) => on ? [...current, id] : current.filter((item) => item !== id))} />
          </label></li>
        ))}
      </ul>
    </TabsContent>
    <TabsContent value="broll" className="space-y-4 p-4 sm:p-5">
      <div><h2 className="text-xl">B-rolls</h2><p className="mt-1 text-sm text-muted-foreground">Move the playhead to a moment, then choose a photo or clip for that spot. This builds a local cutaway list.</p></div>
      <Button type="button" onClick={() => { setPickerTime(position); setQuery(""); void searchStock("b-roll", ""); }}><Film /> Add cutaway at {timeLabel(position)}</Button>
      <Dialog open={pickerTime !== null} onOpenChange={(open) => { if (!open) setPickerTime(null); }}>
        <DialogContent className="max-h-[85svh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add B-roll at {timeLabel(pickerTime ?? 0)}</DialogTitle>
            <DialogDescription>Choose a video or image for this moment. Cutaways are planned here and don’t appear in exports yet.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant={category === "b-roll" ? "default" : "outline"} aria-pressed={category === "b-roll"} onClick={() => void searchStock("b-roll", query)}><Film /> Videos</Button>
            <Button type="button" size="sm" variant={category === "image" ? "default" : "outline"} aria-pressed={category === "image"} onClick={() => void searchStock("image", query)}><ImageIcon /> Images</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => chooser.current?.click()}><Upload /> My file</Button>
          </div>
          <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void searchStock(category, query); }}>
            <Input aria-label="Search media library" placeholder="Search the media library" value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)} />
            <Button type="submit" size="sm" variant="outline">Search</Button>
          </form>
          {fileError && <p role="alert" className="text-sm">{fileError}</p>}
          {loading ? <p role="status" className="text-sm">Loading media…</p> : stock.length ? (
            <ul className="divide-y border">
              {stock.map((item) => <li key={item.url} className="flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-semibold">{item.title}</p>
                  <p className="text-xs text-muted-foreground">{item.attribution} · {item.terms}</p>
                </div>
                <a href={item.url} target="_blank" rel="noreferrer" className="text-sm underline underline-offset-4">Preview</a>
                <Button type="button" size="sm" variant="outline" onClick={() => addCutaway(item.title)}>Add</Button>
              </li>)}
            </ul>
          ) : !fileError && <p className="text-sm text-muted-foreground">No matches. Try a different search or choose your own file.</p>}
        </DialogContent>
      </Dialog>
      <input ref={chooser} type="file" accept="image/*,video/*" hidden onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (!file) return;
        if (!file.size || !/^(image|video)\//.test(file.type)) {
          setFileError("Choose a photo or video file.");
          return;
        }
        setFileError("");
        addCutaway(file.name);
      }} />
      {!!cutaways.length && <ul className="divide-y border bg-background">
        {cutaways.map((cutaway) => (
          <li key={cutaway.id} className="flex items-center gap-3 p-3 text-sm">
            <Film className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="shrink-0 tabular-nums">{timeLabel(cutaway.time)}</span>
            <span className="min-w-0 flex-1 break-words">{cutaway.name}</span>
            <Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove ${cutaway.name}`} onClick={() => setCutaways((current) => current.filter(({ id }) => id !== cutaway.id))}><Trash2 /></Button>
          </li>
        ))}
      </ul>}
    </TabsContent>
  </>;
}

function timeLabel(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}
