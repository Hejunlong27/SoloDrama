<template>
  <el-dialog v-model="visible" title="第一人称分镜与提示词" width="min(1100px, calc(100vw - 24px))" appendToBody>
    <div class="editor">
      <el-alert type="info" :closable="false" show-icon title="所有镜头固定为玩家眼睛视角，禁止第三人称、反打、过肩和客观全知机位。">
        <p>分镜按视频端口顺序与场景片段一一对应。H3 提示词必须包含 POV 或第一人称视角，并写出视线目标、身体状态和连续性。</p>
      </el-alert>
      <el-alert v-if="scene.shots.length !== videoCount" type="warning" :closable="false" show-icon :title="`当前有 ${scene.shots.length} 个分镜提示词和 ${videoCount} 个场景视频片段，数量需要一致。`" />

      <section class="section">
        <div class="sectionTitle">场景第一人称状态</div>
        <div class="fieldGrid">
          <el-input v-model="scene.povState.eyeHeight" placeholder="眼睛高度，例如 1.65m 站立" aria-label="眼睛高度" />
          <el-input v-model="scene.povState.bodyState" placeholder="身体状态，例如站立、蹲下、受伤" aria-label="身体状态" />
          <el-input v-model="scene.povState.facing" placeholder="面向与空间关系" aria-label="面向与空间关系" />
          <el-input v-model="scene.povState.hands" placeholder="双手状态，例如右手扶门" aria-label="双手状态" />
          <el-input v-model="scene.povState.heldItems" placeholder="持物状态" aria-label="持物状态" />
          <el-input v-model="scene.povState.immediateGoal" placeholder="玩家当前目标" aria-label="玩家当前目标" />
        </div>
        <el-input v-model="scene.povState.knownFacts" type="textarea" :autosize="{ minRows: 2, maxRows: 5 }" placeholder="玩家此刻已知与未知的信息" aria-label="玩家已知信息" />
      </section>

      <section class="section">
        <div class="sectionTitleRow">
          <div class="sectionTitle">分镜列表</div>
          <el-button type="primary" :icon="IconPlus" @click="addShot">添加分镜</el-button>
        </div>
        <article v-for="(shot, index) in scene.shots" :key="shot.id" class="shotCard">
          <div class="shotHeader">
            <strong>镜头 {{ index + 1 }}</strong>
            <div class="shotActions">
              <el-button text :icon="IconArrowUp" :disabled="index === 0" @click="moveShot(index, -1)" />
              <el-button text :icon="IconArrowDown" :disabled="index === scene.shots.length - 1" @click="moveShot(index, 1)" />
              <el-button text type="danger" :icon="IconTrash" @click="removeShot(index)" />
            </div>
          </div>
          <div class="fieldGrid">
            <el-input v-model="shot.title" placeholder="分镜标题" aria-label="分镜标题" />
            <el-input-number v-model="shot.duration" :min="4" :max="15" :step="1" aria-label="分镜时长" />
          </div>
          <div class="fieldGrid">
            <el-select v-model="shot.generationMode" aria-label="H3 生成模式" @change="updateGenerationMode(shot)">
              <el-option label="T2VA · 纯文本生成" value="T2VA" />
              <el-option label="I2VA · 首帧引导" value="I2VA" />
              <el-option label="FL2VA · 首尾帧引导" value="FL2VA" />
              <el-option label="L2VA · 尾帧收敛" value="L2VA" />
              <el-option label="Ref2VA · 多参考素材" value="Ref2VA" />
            </el-select>
            <span class="modeHint">{{ modeHint(shot) }}</span>
          </div>
          <el-input v-model="shot.action" type="textarea" :autosize="{ minRows: 2, maxRows: 5 }" placeholder="玩家动作与可见事件" aria-label="玩家动作" />
          <div class="fieldGrid">
            <el-input v-model="shot.gazeTarget" placeholder="视线目标" aria-label="视线目标" />
            <el-input v-model="shot.cameraMotion" placeholder="POV 相机运动：类型、幅度和速度" aria-label="POV 相机运动" />
          </div>
          <el-input v-model="shot.continuity" type="textarea" :autosize="{ minRows: 2, maxRows: 4 }" placeholder="连续性：高度、朝向、手部、持物、NPC 位置和光线" aria-label="连续性" />`n          <div class="dialogueSection">`n            <div class="sectionTitleRow">`n              <span class="sectionTitle">台词（独立后期配音，不写入 H3 画面提示词）</span>`n              <el-button text :icon="IconPlus" @click="addDialogue(shot)">添加台词</el-button>`n            </div>`n            <div v-for="line in shot.dialogue" :key="line.id" class="dialogueItem">`n              <el-input v-model="line.speaker" placeholder="说话者" aria-label="台词说话者" />`n              <el-input v-model="line.line" placeholder="台词内容" aria-label="台词内容" />`n              <el-input v-model="line.delivery" placeholder="表演提示" aria-label="台词表演提示" />`n              <el-button text type="danger" :icon="IconTrash" aria-label="删除台词" @click="removeDialogue(shot, line.id)" />`n            </div>`n          </div>
          <div v-if="shot.generationMode !== 'T2VA'" class="referenceSection">
            <div class="sectionTitleRow">
              <span class="sectionTitle">参考素材标签</span>
              <el-button text :icon="IconPlus" @click="addReference(shot)">添加参考</el-button>
            </div>
            <div v-for="reference in shot.references" :key="reference.id" class="referenceItem">
              <el-input v-model="reference.label" placeholder="<Picture 1>" aria-label="参考标签" />
              <el-select v-model="reference.role" aria-label="参考角色">
                <el-option label="角色" value="character" />
                <el-option label="环境" value="environment" />
                <el-option label="道具" value="prop" />
                <el-option label="风格" value="style" />
                <el-option label="视频" value="video" />
                <el-option label="音频" value="audio" />
              </el-select>
              <el-select v-model="reference.retention" aria-label="保留方式">
                <el-option label="完整保留" value="fullyPreserved" />
                <el-option label="部分保留" value="partiallyPreserved" />
                <el-option label="仅作参考" value="reference" />
              </el-select>
              <el-input v-model="reference.description" placeholder="该参考提供的人物、环境、道具或声音信息" aria-label="参考内容说明" />
              <el-button text type="danger" :icon="IconTrash" aria-label="删除参考" @click="removeReference(shot, reference.id)" />
            </div>
          </div>
          <el-input v-model="shot.prompt.integratedMultimodalDescription" type="textarea" :autosize="{ minRows: 4, maxRows: 10 }" placeholder="integrated_multimodal_description：以 POV / first-person / eye-level 开头描述时间线" aria-label="H3 多模态描述" />
          <el-input v-model="shot.prompt.overallSoundscape" type="textarea" :autosize="{ minRows: 2, maxRows: 5 }" placeholder="overall_soundscape：呼吸、环境声、动作声和空间感" aria-label="H3 声音环境" />
          <el-input v-model="shot.prompt.nonDiegeticMusic" placeholder="non_diegetic_music，可填 N/A" aria-label="H3 非叙事配乐" />
        </article>
      </section>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
import { ElAlert, ElButton, ElDialog, ElInput, ElInputNumber, ElOption, ElSelect } from "element-plus";
import { IconArrowDown, IconArrowUp, IconPlus, IconTrash } from "@tabler/icons-vue";
import { createFirstPersonDialogueLine, createFirstPersonReference, createFirstPersonShot, type FirstPersonShot, type InteractiveSceneData } from "@solodrama/node-shared/interactiveDrama";

const visible = defineModel<boolean>("visible", { required: true });
const props = defineProps<{ scene: InteractiveSceneData; videoCount: number }>();

const modeRequirements = {
  I2VA: ["<Picture 1>"],
  FL2VA: ["<Picture 1>", "<Picture 2>"],
  L2VA: ["<Picture 1>"],
  Ref2VA: ["<Picture 1>"],
} as const;

function addShot() {
  props.scene.shots.push(createFirstPersonShot(props.scene.shots.length + 1));
}

function removeShot(index: number) {
  props.scene.shots.splice(index, 1);
}

function moveShot(index: number, direction: -1 | 1) {
  const target = index + direction;
  if (target < 0 || target >= props.scene.shots.length) return;
  const [shot] = props.scene.shots.splice(index, 1);
  props.scene.shots.splice(target, 0, shot!);
}

function addReference(shot: FirstPersonShot) {
  shot.references.push(createFirstPersonReference(shot.references.length + 1));
}

function removeReference(shot: FirstPersonShot, referenceId: string) {
  shot.references = shot.references.filter(reference => reference.id !== referenceId);
}

function addDialogue(shot: FirstPersonShot) {
  shot.dialogue.push(createFirstPersonDialogueLine());
}

function removeDialogue(shot: FirstPersonShot, lineId: string) {
  shot.dialogue = shot.dialogue.filter(line => line.id !== lineId);
}

function updateGenerationMode(shot: FirstPersonShot) {
  if (shot.generationMode === "T2VA") return;
  const requiredLabels = modeRequirements[shot.generationMode];
  for (const [index, label] of requiredLabels.entries()) {
    if (shot.references.some(reference => reference.label === label)) continue;
    const reference = createFirstPersonReference(index + 1);
    reference.label = label;
    shot.references.push(reference);
  }
}

function modeHint(shot: FirstPersonShot) {
  if (shot.generationMode === "T2VA") return "无需参考素材，直接生成完整音画时间线。";
  if (shot.generationMode === "I2VA") return "必须提供 <Picture 1> 作为 0.00 秒首帧。";
  if (shot.generationMode === "FL2VA") return "必须提供 <Picture 1> 和 <Picture 2> 作为首尾帧。";
  if (shot.generationMode === "L2VA") return "必须提供 <Picture 1> 作为结尾帧。";
  return "可组合图片、视频和音频参考；插件会生成 H3 六段式提示词。";
}
</script>

<style scoped lang="scss">
.editor { display: grid; gap: 14px; max-height: 78vh; overflow: auto; padding-right: 4px; }
.section { display: grid; gap: 10px; padding: 14px; border: 1px solid var(--el-border-color-light); border-radius: 10px; }
.sectionTitleRow, .fieldGrid, .shotHeader, .shotActions { display: flex; align-items: center; gap: 10px; }
.sectionTitleRow, .shotHeader { justify-content: space-between; }
.sectionTitle { font-size: 13px; font-weight: 600; }
.fieldGrid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.shotCard { display: grid; gap: 10px; padding: 12px; border: 1px solid var(--el-border-color-lighter); border-radius: 10px; background: var(--el-fill-color-blank); }
.modeHint { align-self: center; color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.5; }
.referenceSection { display: grid; gap: 8px; padding: 10px; border-radius: 8px; background: var(--el-fill-color-light); }
.referenceItem { display: grid; grid-template-columns: 130px 100px 110px minmax(180px, 1fr) auto; gap: 8px; align-items: center; }
.dialogueSection { display: grid; gap: 8px; padding: 10px; border-radius: 8px; background: var(--el-fill-color-light); }
.dialogueItem { display: grid; grid-template-columns: 120px minmax(180px, 1fr) 180px auto; gap: 8px; align-items: center; }
.shotActions { gap: 2px; }
@media (max-width: 760px) { .fieldGrid { grid-template-columns: 1fr; } }
</style>
