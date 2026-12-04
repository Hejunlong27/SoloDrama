export type ImagePromptPresetKind = "fourView" | "characterSheet";

export type ImagePromptPresetInput = {
  subjectName: string;
  appearance?: string;
  outfit?: string;
  notes?: string;
  stylePrompt?: string;
};

export function buildImagePromptPreset(kind: ImagePromptPresetKind, input: ImagePromptPresetInput) {
  const name = input.subjectName.trim() || "the protagonist";
  const details = [input.appearance?.trim(), input.outfit?.trim()].filter(Boolean).join(". ");
  const style = input.stylePrompt?.trim() ? ` Visual style: ${input.stylePrompt.trim()}.` : "";
  const extra = input.notes?.trim() ? ` Additional requirements: ${input.notes.trim()}.` : "";
  return kind === "fourView"
    ? `Character turnaround reference sheet for ${name}. A clean four-panel horizontal layout with exactly one row and four equal vertical panels. Do not use a 2x2 grid or two rows. Use a consistent plain light-gray studio background. Panel 1: tight facial close-up showing recognizable facial structure, hairstyle, expression and material details. Panel 2: full-body front view in a neutral standing pose, entire body and footwear fully inside the frame. Panel 3: full-body side profile view with the same pose, proportions, costume and accessories. Panel 4: full-body back view showing the back of the hairstyle, garment construction and accessories. The face, body proportions, hairstyle, outfit, colors and accessories must remain identical across all four views.${details ? ` Character details: ${details}.` : ""}${style}${extra} No captions, no labels, no logos, no watermark, no 2x2 grid, no two-row layout, no collage, no split-panel duplicate, no extra characters.`
    : `Professional character design model sheet for ${name}, presented as one polished reference board. Include a large heroic portrait, a front full-body view, a side full-body view, a back full-body view, three distinct facial expressions, two signature poses, and a compact row of key props or accessories. Keep the same face, age, body proportions, hairstyle, costume construction, colors and material details across every panel. Use a clean neutral studio background, organized editorial layout, clear silhouettes and production-ready concept-art rendering.${details ? ` Character details: ${details}.` : ""}${style}${extra} No misspelled captions, no invented logos, no watermark, no extra characters.`;
}