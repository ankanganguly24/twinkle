import { captionGradientBand, getCaptionPreset, isDesignedCaption } from "@/features/editor/caption-presets";

export function CaptionLine({ preset, words }: {
  preset?: string;
  words: { text: string; highlight: boolean }[];
}) {
  const style = getCaptionPreset(preset);
  const designed = isDesignedCaption(preset);
  return <span className={`inline-block max-w-full whitespace-pre-wrap break-words px-2 py-1 ${style.className}`}>
    {words.map((word, index) => <span key={index} data-active={word.highlight} className={word.highlight && !designed ? "text-primary" : undefined}>
      {index > 0 ? " " : ""}
      {preset === "gradient" ? Array.from(word.text).map((character, i) =>
        <span key={i} data-tone={captionGradientBand(i, Array.from(word.text).length)}>{character}</span>) : word.text}
    </span>)}
  </span>;
}
