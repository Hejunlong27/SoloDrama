export const interactiveSceneNodeType = "remote-interactiveSceneNode";

export type InteractiveSceneMode = "end" | "next" | "choices";

export type InteractiveSceneChoice = {
  id: string;
  label: string;
};

export type InteractiveSceneManualClip = {
  id: string;
  title: string;
  path: string;
  mimeType: string;
};

export const h3GenerationModes = ["T2VA", "I2VA", "FL2VA", "L2VA", "Ref2VA"] as const;

export type H3GenerationMode = (typeof h3GenerationModes)[number];

export type H3ReferenceRole = "character" | "environment" | "prop" | "style" | "video" | "audio";

export type H3ReferenceRetention = "fullyPreserved" | "partiallyPreserved" | "reference";

export type FirstPersonReference = {
  id: string;
  label: string;
  role: H3ReferenceRole;
  description: string;
  retention: H3ReferenceRetention;
};

export const defaultCharacterFourViewPrompt = "Character reference sheet layout: the left 40% is one large front-facing close-up portrait; the right 60% is evenly divided into three full-body panels from left to right: front view, side profile view, and back view. Keep the same character identity, face, hairstyle, outfit, accessories and body proportions across all four panels. Plain warm gray studio background, orthographic studio lighting, full body visible from head to toe, clean unlettered layout.";

export const defaultPlayerFourViewPrompt = "Player costume continuity reference sheet layout: the left 40% is a large front-facing close-up of the torso and hands with the head cropped above the chin; the right 60% is evenly divided into three full-body panels from left to right: front view, side profile view, and back view. Keep the same outfit, sleeve cuffs, jewelry, hand accessories and shoes across all four panels. Plain warm gray studio background, orthographic studio lighting, full body visible from head to toe, clean unlettered layout.";

export type FirstPersonCharacterReference = {
  id: string;
  name: string;
  role: "player" | "character" | "environment" | "prop";
  sheetPath: string;
  costume: string;
  notes: string;
  referencePrompt: string;
};

export type FirstPersonDialogueLine = {
  id: string;
  speaker: string;
  line: string;
  delivery: string;
};

export type FirstPersonPovState = {
  eyeHeight: string;
  bodyState: string;
  facing: string;
  hands: string;
  heldItems: string;
  knownFacts: string;
  immediateGoal: string;
  spaceLayout: string;
  screenDirection: string;
  lightDirection: string;
  entryAnchor: string;
  exitAnchor: string;
};

export type FirstPersonPromptFields = {
  integratedMultimodalDescription: string;
  overallSoundscape: string;
  nonDiegeticMusic: string;
};

export type FirstPersonShot = {
  id: string;
  title: string;
  duration: number;
  generationMode: H3GenerationMode;
  action: string;
  gazeTarget: string;
  cameraMotion: string;
  continuity: string;
  references: FirstPersonReference[];
  dialogue: FirstPersonDialogueLine[];
  prompt: FirstPersonPromptFields;
};

export type FirstPersonProjectSettings = {
  perspective: "firstPerson";
  protagonist: string;
  eyeHeight: string;
  handedness: "left" | "right" | "both" | "none";
  visibleBodyParts: string;
  playerOutfit: string;
  cameraStyle: string;
  movementRules: string;
  audioPerspective: string;
  characterReferences: FirstPersonCharacterReference[];
  forbiddenBreaks: string[];
};

export function createFirstPersonPovState(): FirstPersonPovState {
  return {
    eyeHeight: "",
    bodyState: "",
    facing: "",
    hands: "",
    heldItems: "",
    knownFacts: "",
    immediateGoal: "",
    spaceLayout: "",
    screenDirection: "",
    lightDirection: "",
    entryAnchor: "",
    exitAnchor: "",
  };
}

export function createFirstPersonReference(index = 1): FirstPersonReference {
  return {
    id: crypto.randomUUID(),
    label: `<Picture ${index}>`,
    role: "environment",
    description: "",
    retention: "fullyPreserved",
  };
}

export function createFirstPersonCharacterReference(role: FirstPersonCharacterReference["role"] = "character"): FirstPersonCharacterReference {
  return {
    id: crypto.randomUUID(),
    name: "",
    role,
    sheetPath: "",
    costume: "",
    notes: "",
    referencePrompt: role === "player" ? defaultPlayerFourViewPrompt : role === "character" ? defaultCharacterFourViewPrompt : "",
  };
}

export function createFirstPersonDialogueLine(): FirstPersonDialogueLine {
  return {
    id: crypto.randomUUID(),
    speaker: "",
    line: "",
    delivery: "",
  };
}

export function createFirstPersonShot(index = 1): FirstPersonShot {
  return {
    id: crypto.randomUUID(),
    title: `镜头 ${index}`,
    duration: 5,
    generationMode: "T2VA",
    action: "",
    gazeTarget: "",
    cameraMotion: "POV, eye-level, subtle head movement",
    continuity: "",
    references: [],
    dialogue: [],
    prompt: {
      integratedMultimodalDescription: "",
      overallSoundscape: "",
      nonDiegeticMusic: "N/A",
    },
  };
}

export type InteractiveSceneData = {
  title: string;
  mode: InteractiveSceneMode;
  choices: InteractiveSceneChoice[];
  manualClips: InteractiveSceneManualClip[];
  povState: FirstPersonPovState;
  shots: FirstPersonShot[];
};

export function createInteractiveSceneData(title = "新场景"): InteractiveSceneData {
  return {
    title,
    mode: "end",
    choices: [],
    manualClips: [],
    povState: createFirstPersonPovState(),
    shots: [],
  };
}