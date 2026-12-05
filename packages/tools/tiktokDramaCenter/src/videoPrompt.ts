import type { BatchConfig, DramaEpisode, DramaPlan } from "./types";

// 按 packages/nodeShared/src/h3PromptGuides.ts 中 h3VideoReferenceGuide 的 Ref2VA 六段规范生成。
type DramaShot = DramaPlan["episodes"][number]["shots"][number];
type VideoReferenceLabel = { key: string; label: string; role: "character" | "scene" | "prop" };

function formatTime(seconds: number) {
  return seconds.toFixed(3).padStart(6, "0");
}

function referenceSubjects(plan: DramaPlan, references: VideoReferenceLabel[]) {
  return references.map((reference, index) => {
    const picture = `<Picture ${index + 1}>`;
    const subject = `<Subject ${index + 1}>`;
    if (reference.role === "scene") {
      const location = plan.locations.find(item => item.key === reference.key);
      return `${subject} is ${reference.label}, the environment shown in ${picture}. ${location?.prompt || "Use the exact architecture, furniture, spatial depth and lighting direction from this scene reference."}`;
    }
    if (reference.role === "character") {
      const character = plan.characters.find(item => item.key === reference.key);
      return `${subject} is ${reference.label}, whose face, hair, wardrobe and body identity are referenced from ${picture}. ${character?.basePrompt || "Preserve the referenced identity."} ${picture} is identity-only; its white, gray, studio, seamless or cutout background is not part of ${subject} and must not transfer.`;
    }
    const prop = plan.props.find(item => item.key === reference.key);
    return `${subject} is ${reference.label}, whose shape, material and color are referenced from ${picture}. ${prop?.prompt || "Preserve the referenced prop."}`;
  }).join("\n");
}

function referenceShotNumbers(reference: VideoReferenceLabel, shots: DramaShot[]) {
  return shots.flatMap((shot, index) => {
    if (reference.role === "scene" && shot.locationKey === reference.key) return [index + 1];
    if (reference.role === "character" && shot.characterKeys.includes(reference.key)) return [index + 1];
    if (reference.role === "prop" && shot.propKeys.includes(reference.key)) return [index + 1];
    return [];
  });
}

function retentionAnalysis(references: VideoReferenceLabel[], shots: DramaShot[]) {
  return references.map((reference, index) => {
    const subject = `<Subject ${index + 1}>`;
    const appears = referenceShotNumbers(reference, shots).map(number => `[Shot ${number}]`).join(", ") || "[Shot 1]";
    if (reference.role === "scene") return `${subject} (appears in ${appears}): fully_preserved - the referenced layout, walls, windows, furniture, depth, colors and lighting direction remain the visible environment whenever this scene is active.`;
    if (reference.role === "character") return `${subject} (appears in ${appears}): fully_preserved - the referenced face, hairstyle, wardrobe and body identity remain consistent; the source picture's white, gray, studio, seamless or cutout background is excluded and must not transfer.`;
    return `${subject} (appears in ${appears}): fully_preserved - the referenced shape, material, color and placement remain consistent inside the active scene.`;
  }).join("\n");
}
function speakerAssignments(plan: DramaPlan, shots: DramaShot[]) {
  const assignments = new Map<string, string>();
  let count = 0;
  for (const shot of shots) {
    const match = shot.dialogue.trim().match(/^([^:]{1,60}):\s*([\s\S]+)$/);
    if (!match) continue;
    const speakerName = match[1]!.trim();
    const character = plan.characters.find(item => item.key.toLowerCase() === speakerName.toLowerCase() || item.name.toLowerCase() === speakerName.toLowerCase());
    const key = character?.key ?? speakerName.toLowerCase();
    if (!assignments.has(key)) assignments.set(key, `S${++count}`);
  }
  return assignments;
}

function dialogueSentence(plan: DramaPlan, shot: DramaShot, references: VideoReferenceLabel[], language: BatchConfig["language"], speakers: Map<string, string>) {
  const dialogue = shot.dialogue.trim();
  if (!dialogue) return "No spoken dialogue occurs in this shot.";
  const match = dialogue.match(/^([^:]{1,60}):\s*([\s\S]+)$/);
  const speakerName = match?.[1].trim() || "";
  const content = match?.[2].trim() || dialogue;
  const character = plan.characters.find(item => item.key.toLowerCase() === speakerName.toLowerCase() || item.name.toLowerCase() === speakerName.toLowerCase());
  const referenceIndex = references.findIndex(item => item.role === "character" && item.key === character?.key);
  const speaker = referenceIndex >= 0 ? `<Subject ${referenceIndex + 1}>` : speakerName || "An off-screen voice";
  const speakerId = speakers.get(character?.key ?? speakerName.toLowerCase()) ?? "S1";
  const languageTag = language === "es" ? "Spanish" : language === "zh" ? "Chinese" : "English";
  return `${speaker} (${speakerId}) says, <d>[${languageTag}] ${content}</d>`;
}

function softenViolentAction(value: string) {
  return value
    .replaceAll("炸成一团猩红血雾", "在烟尘与暗场中消失")
    .replaceAll("血肉横飞", "烟尘与衣料被气流掀起")
    .replaceAll("断肢", "动作发生在画面外")
    .replaceAll("残肢", "倒地身影")
    .replaceAll("爆头", "镜头切到反应与暗场")
    .replaceAll("开膛", "直接伤害不在画面内呈现")
    .replaceAll("剖腹", "直接伤害不在画面内呈现")
    .replaceAll("斩首", "动作发生在画外")
    .replaceAll("虐杀", "冲突在画外发生")
    .replaceAll("血雾", "烟尘")
    .replaceAll("喷血", "衣料与尘雾被掀起")
    .replaceAll("鲜血四溅", "烟尘扩散")
    .replaceAll("尸体", "倒地身影");
}

export function buildH3VideoPrompt(input: {
  plan: DramaPlan;
  episode: DramaEpisode;
  shots: DramaShot[];
  language: BatchConfig["language"];
  references: VideoReferenceLabel[];
}) {
  const { plan, episode, shots, language, references } = input;
  if (!shots.length) throw new Error("视频任务至少需要一个镜头");
  const totalDuration = shots.reduce((sum, shot) => sum + shot.duration, 0);
  const stylePrompt = plan.stylePrompt.trim() || "Follow the selected project visual style consistently.";
  const speakers = speakerAssignments(plan, shots);
  const sceneLabels = references.filter(item => item.role === "scene");
  const characterLabels = references.filter(item => item.role === "character");
  const propLabels = references.filter(item => item.role === "prop");
  const summary = [
    "[reference generation]",
    `The target video is a ${totalDuration.toFixed(2)}-second vertical 9:16 city-drama sequence containing ${shots.length} consecutive shots from episode ${episode.number}, shots ${shots[0]!.number}-${shots.at(-1)!.number}.`,
    sceneLabels.length ? `${sceneLabels.map(item => item.label).join(" and ")} anchor the environments.` : "Use the referenced scene as the background anchor.",
    characterLabels.length ? `${characterLabels.map(item => item.label).join(" and ")} provide character identity only.` : "",
    propLabels.length ? `${propLabels.map(item => item.label).join(" and ")} provide prop continuity.` : "",
    "Reference images are not first frames: never freeze, copy, or reuse a reference image as the opening composition. Each shot must have a new, story-motivated camera setup.",
  ].filter(Boolean).join(" ");  const detailed: string[] = [
    `Follow this selected visual style consistently across every shot: ${stylePrompt}`,
    "Preserve natural adult faces, coherent anatomy and stable wardrobe within the selected style. Reference images are identity, environment and prop anchors only; they are never literal first frames or reusable compositions.",
    `This generation task uses ${shots.length} consecutive shots totaling ${totalDuration.toFixed(2)} seconds and must stay within 5-12 seconds. Keep screen direction, scene geography, lighting, character identity and wardrobe continuous across the sequence. Each shot must begin from a distinct camera angle and visible action; do not repeat the previous shot's framing, pose or opening composition. Use motivated cuts or a short continuous camera move rather than an unrelated hard splice.`,
  ];
  let cursor = 0;
  shots.forEach((shot, index) => {
    const at = formatTime(cursor);
    cursor += shot.duration;
    const scene = references.find(item => item.role === "scene" && item.key === shot.locationKey);
    const dialogue = dialogueSentence(plan, shot, references, language, speakers);
    detailed.push([
      `[Shot ${index + 1}] At ${at}, ${shot.prompt.trim()}`,
      shot.action.trim() ? `The visible action is: ${shot.action.trim()}` : "",
      scene ? `The environment in this shot is <Subject ${references.indexOf(scene) + 1}> from <Picture ${references.indexOf(scene) + 1}>; preserve its layout, depth, colors and lighting direction.` : "",
      `Camera: ${shot.camera.trim() || "Use a close-up or medium close-up that keeps faces large and readable."} Keep the composition in close-up or medium close-up with the face clearly visible; never use a wide, establishing, full-body or distant shot.`,
      dialogue,
      index > 0 ? "Match the previous shot's screen direction, light direction and character positions so the transition feels like one continuous dramatic sequence." : "",
    ].filter(Boolean).join("\n"));
  });
  detailed.push("Use only the referenced character identity; never copy a white, gray, blank, studio, seamless or isolated cutout background from a character picture.");
  detailed.push("If a character reference contains multiple views, panels, a turnaround sheet, a contact sheet or a collage, use it only as identity evidence. Do not copy the sheet layout, grid, panel borders, duplicated faces or any rectangular patch into the video.");
  detailed.push("Content safety policy: convey violence through off-screen action, reaction shots, shadow, dust, smoke or aftermath. Never depict explicit gore, blood spray, dismemberment, torture close-ups or corpse close-ups.");
  const locationNames = [...new Set(shots.map(shot => plan.locations.find(item => item.key === shot.locationKey)?.name).filter(Boolean))];
  const soundscape = `Natural diegetic room tone matching ${locationNames.join(" and ") || "the referenced scenes"}, fabric movement and subtle action foley across the full sequence. Dialogue remains synchronized to the speaker and shot in which it occurs. No extra narrator, no unrelated voices and no audience noise.`;
  return softenViolentAction([
    "subject_definitions:",
    referenceSubjects(plan, references),
    "",
    "summary:",
    summary,
    "",
    "retention_analysis:",
    retentionAnalysis(references, shots),
    "",
    "detailed_description:",
    detailed.join("\n"),
    "",
    "overall_soundscape:",
    soundscape,
    "",
    "non_diegetic_music:",
    "N/A",
  ].join("\n")).replace(/\n{3,}/g, "\n\n");
}