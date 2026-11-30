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

export type InteractiveSceneData = {
  title: string;
  mode: InteractiveSceneMode;
  choices: InteractiveSceneChoice[];
  manualClips: InteractiveSceneManualClip[];
};

export function createInteractiveSceneData(title = "新场景"): InteractiveSceneData {
  return {
    title,
    mode: "end",
    choices: [],
    manualClips: [],
  };
}
