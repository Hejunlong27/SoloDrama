<template>
  <section class="previewPanel" aria-label="互动预览器">
    <div class="previewHeader">
      <div>
        <strong>互动预览</strong>
        <span>{{ currentScene?.title || '未开始' }} · 第 {{ currentClipIndex + 1 }} / {{ currentScene?.clips.length || 0 }} 段</span>
      </div>
      <el-button :icon="IconRefresh" text @click="restart">重新开始</el-button>
    </div>

    <el-empty v-if="!project.scenes.length" description="剧情树为空" :imageSize="80" />
    <el-empty v-else-if="!started" description="准备进入故事" :imageSize="80">
      <el-button type="primary" :icon="IconPlayerPlay" @click="start">开始预览</el-button>
    </el-empty>
    <div v-else class="previewStage" :class="{ portrait: project.scenes.length > 0 }">
      <video
        v-if="previewSrc"
        ref="video"
        class="previewVideo"
        :src="previewSrc"
        preload="auto"
        playsinline
        controls
        @ended="finishClip"
        @error="handleError"
        @loadedmetadata="handleLoaded" />
      <div v-if="preparing" class="previewStatus">正在准备兼容预览…</div>
      <div v-else-if="previewError || playbackError" class="previewStatus error">{{ previewError || playbackError }}</div>
      <div v-else-if="needsGesture" class="previewStatus">
        <el-button type="primary" :icon="IconPlayerPlay" @click="resume">继续播放</el-button>
      </div>

      <div v-if="choicesVisible" class="choiceOverlay">
        <div class="choiceOverlayTitle">故事走到这里，你会怎么选？</div>
        <div class="choiceOverlayList">
          <el-button v-for="choice in currentScene?.choices" :key="choice.id" class="choiceButton" @click="choose(choice.targetSceneId)">
            {{ choice.label || '继续' }}
          </el-button>
        </div>
      </div>

      <div v-if="ended" class="endingOverlay">
        <span>本次互动剧情已结束</span>
        <el-button type="primary" :icon="IconRefresh" @click="restart">重新开始</el-button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { ElButton, ElEmpty } from "element-plus";
import { IconPlayerPlay, IconRefresh } from "@tabler/icons-vue";
import { useNodeFiles } from "@solodrama/nodes-scaffold/runtime";
import { useMediaPreview } from "@solodrama/node-shared/mediaPreview";
import type { DramaClip, DramaProject } from "../dramaModel";

const props = defineProps<{
  project: DramaProject;
  resolveClip: (clip: DramaClip) => { url: string; mimeType: string } | undefined;
}>();

const files = useNodeFiles();
const currentSceneId = ref(props.project.startSceneId);
const currentClipIndex = ref(0);
const started = ref(false);
const ended = ref(false);
const choicesVisible = ref(false);
const needsGesture = ref(false);
const autoPlayPending = ref(false);
let playAttempt = 0;
const playbackError = ref("");
const video = ref<HTMLVideoElement>();
let disposed = false;

const currentScene = computed(() => props.project.scenes.find(scene => scene.id === currentSceneId.value));
const currentClip = computed(() => currentScene.value?.clips[currentClipIndex.value]);
const media = computed(() => currentClip.value ? props.resolveClip(currentClip.value) : undefined);
const fileUrl = files.useFileUrl(media, error => {
  if (!disposed) playbackError.value = error instanceof Error ? error.message : "无法读取视频";
});
const { src: previewSrc, preparing, error: previewError, handleError, handleLoaded } = useMediaPreview(fileUrl, "video");
const sourcePending = ref(false);
watch(currentClip, () => { sourcePending.value = true; }, { flush: "sync" });
watch(previewSrc, source => {
  if (source) sourcePending.value = false;
});

watch(() => props.project.startSceneId, sceneId => {
  if (!started.value) currentSceneId.value = sceneId;
});

watch(fileUrl, () => {
  playbackError.value = "";
  needsGesture.value = false;
});


onBeforeUnmount(() => {
  disposed = true;
  video.value?.pause();
});

function start() {
  started.value = true;
  ended.value = false;
  choicesVisible.value = false;
  needsGesture.value = false;
  playbackError.value = "";
  currentSceneId.value = props.project.startSceneId;
  currentClipIndex.value = 0;
  void playCurrent();
}

function restart() {
  start();
}

function resume() {
  needsGesture.value = false;
  void playCurrent();
}

async function playCurrent() {
  const attempt = ++playAttempt;
  const clipId = currentClip.value?.id;
  autoPlayPending.value = true;
  for (let index = 0; index < 120; index++) {
    await nextTick();
    await new Promise(resolve => setTimeout(resolve, 50));
    if (disposed || attempt !== playAttempt || currentClip.value?.id !== clipId) return;
    const player = video.value;
    const source = previewSrc.value;
    if (!player || !source || sourcePending.value) continue;
    const expected = new URL(source, document.baseURI).href;
    if (!player.currentSrc || player.currentSrc !== expected || player.readyState < 2) continue;
    try {
      player.currentTime = 0;
      await player.play();
      autoPlayPending.value = false;
      needsGesture.value = false;
    } catch {
      autoPlayPending.value = false;
      needsGesture.value = true;
    }
    return;
  }
  autoPlayPending.value = false;
  needsGesture.value = true;
}
function finishClip() {
  if (!currentScene.value) return;
  if (currentClipIndex.value < currentScene.value.clips.length - 1) {
    currentClipIndex.value++;
    needsGesture.value = false;
    void playCurrent();
    return;
  }
  if (currentScene.value.choices.length) {
    choicesVisible.value = true;
    return;
  }
  if (currentScene.value.nextSceneId) {
    goTo(currentScene.value.nextSceneId);
    return;
  }
  ended.value = true;
}

function choose(sceneId: string) {
  choicesVisible.value = false;
  goTo(sceneId);
}

function goTo(sceneId: string) {
  if (!props.project.scenes.some(scene => scene.id === sceneId)) {
    playbackError.value = "目标场景不存在";
    return;
  }
  currentSceneId.value = sceneId;
  currentClipIndex.value = 0;
  ended.value = false;
  choicesVisible.value = false;
  needsGesture.value = false;
  void playCurrent();
}
</script>

<style scoped lang="scss">
.previewPanel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  border: 1px solid var(--el-border-color-light);
  border-radius: var(--el-border-radius-base);
  background: #090a0d;
  color: #fff;
}

.previewHeader {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
  background: rgba(255,255,255,.06);
  > div { display: grid; gap: 4px; }
  span { color: rgba(255,255,255,.62); font-size: 12px; }
}

.previewStage {
  position: relative;
  display: grid;
  flex: 1;
  min-height: 420px;
  place-items: center;
  overflow: hidden;
  background: #090a0d;
}

.previewVideo {
  max-width: 100%;
  max-height: 100%;
  width: 100%;
  height: 100%;
  object-fit: contain;
  background: #000;
}

.previewStatus {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(0,0,0,.6);
  color: rgba(255,255,255,.72);
  font-size: 13px;
  text-align: center;

  &.error { color: #ffb5b5; }
}

.choiceOverlay,
.endingOverlay {
  position: absolute;
  inset: auto 0 0;
  display: grid;
  gap: 14px;
  padding: 48px 20px 24px;
  background: linear-gradient(transparent, rgba(0,0,0,.86));
}

.choiceOverlayTitle { text-align: center; color: rgba(255,255,255,.78); font-size: 13px; }
.choiceOverlayList { display: grid; gap: 10px; width: min(620px, 100%); margin: 0 auto; }
.choiceButton { width: 100%; min-height: 44px; white-space: normal; }
.endingOverlay { place-items: center; text-align: center; }
</style>
