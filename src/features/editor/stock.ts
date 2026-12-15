// Small original samples are generated in memory. No third-party API or user media.
function chime(notes: number[]) {
  const rate = 16000,
    length = (notes.length * rate) / 4;
  const wav = Buffer.alloc(44 + length * 2);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(length * 2, 40);
  for (let i = 0; i < length; i++) {
    const time = (i % (rate / 4)) / rate;
    const frequency = notes[Math.floor((i * 4) / rate)];
    const envelope = Math.min(time * 100, 1) * Math.exp(-18 * time);
    wav.writeInt16LE(
      Math.round(12000 * envelope * Math.sin(2 * Math.PI * frequency * time)),
      44 + i * 2,
    );
  }
  return "data:audio/wav;base64," + wav.toString("base64");
}
function sparkle() {
  const bytes = [
    ...Buffer.from("GIF89a"),
    16,
    0,
    16,
    0,
    128,
    0,
    0,
    0,
    0,
    0,
    255,
    255,
    255,
    33,
    255,
    11,
    ...Buffer.from("NETSCAPE2.0"),
    3,
    1,
    0,
    0,
    0,
  ];
  for (const radius of [2, 4, 7, 4]) {
    bytes.push(33, 249, 4, 9, 12, 0, 0, 0, 44, 0, 0, 0, 0, 16, 0, 16, 0, 0, 2);
    // Emit a clear code before each pixel to keep the GIF LZW width at three bits.
    const codes = [];
    for (let i = 0; i < 256; i++) {
      const x = Math.abs((i % 16) - 7),
        y = Math.abs(Math.floor(i / 16) - 7);
      codes.push(4, x + y <= radius && x * y <= 2 ? 1 : 0);
    }
    codes.push(5);
    const data = Buffer.alloc(Math.ceil((codes.length * 3) / 8));
    codes.forEach((code, i) => {
      const offset = Math.floor((i * 3) / 8),
        shift = (i * 3) % 8;
      data[offset] |= code << shift;
      if (shift > 5) data[offset + 1] |= code >> (8 - shift);
    });
    bytes.push(data.length, ...data, 0);
  }
  return (
    "data:image/gif;base64," + Buffer.from([...bytes, 59]).toString("base64")
  );
}
export const samples = [
  { type: "gif", title: "Sparkle", url: sparkle() },
  {
    type: "music",
    title: "Chime loop",
    url: chime([392, 494, 587, 784, 659, 587, 494, 440]),
  },
  { type: "sound-effect", title: "Ping", url: chime([880]) },
].map((sample) => ({
  ...sample,
  source: "Twinkle synthesized sample",
  attribution: "Twinkle",
  terms: "Free for use in Twinkle projects",
}));
