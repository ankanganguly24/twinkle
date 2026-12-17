const defaultModels = ["openai/gpt-4.1", "google/gemini-2.5-flash-lite", "openai/gpt-4.1-mini"];

export function openRouterModels(preferred?: string): string[] {
  const model = preferred?.trim();
  return model ? [...new Set([model, ...defaultModels])].slice(0, defaultModels.length) : defaultModels.slice();
}
