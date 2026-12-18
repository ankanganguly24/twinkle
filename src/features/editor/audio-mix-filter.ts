/** Sum equally long, padded streams with FFmpeg 4.1-compatible filters. */
export function sumAudioInputs(inputs: string[], output: string) {
  const count = inputs.length;
  if (count < 1) throw new Error("Audio mix requires an input.");
  if (count === 1) return `${inputs[0]}anull[${output}]`;
  return `${inputs.join("")}amix=inputs=${count}:duration=first:dropout_transition=0,volume=${count}[${output}]`;
}
