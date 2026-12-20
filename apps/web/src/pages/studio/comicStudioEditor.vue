<template>
  <div class="comicStudioEditor">
    <aside class="chapterRail" aria-label="漫画章节">
      <header><div><span>COMIC CHAPTERS</span><strong>章节</strong></div><button type="button" aria-label="新建章节" title="新建章节" @click="addChapter"><icon-plus :size="16" /></button></header>
      <button v-for="chapter in draft.chapters" :key="chapter.id" type="button" class="chapterItem" :class="{ active: chapter.id === activeChapterId }" @click="selectChapter(chapter.id)">
        <span>第{{ chapter.number }}章</span><strong>{{ chapter.title || "未命名章节" }}</strong><small>{{ chapter.pages.length }} 页 · {{ chapter.script.length.toLocaleString() }} 字</small>
      </button>
      <div v-if="!draft.chapters.length" class="emptyRail">还没有章节<br />先创建第一章</div>
    </aside>

    <section class="comicWorkspace">
      <template v-if="activeChapter">
        <template v-if="mode === 'script'">
          <header class="comicSectionHeader"><div><span>漫剧编剧台</span><h3>第{{ activeChapter.number }}章 · {{ activeChapter.title || "未命名章节" }}</h3></div><div class="comicHeaderActions"><button type="button" @click="askAgent('请使用 漫剧编剧台 继续完善当前漫画章节的剧本、页面节奏和画格叙事。')">交给 Agent</button><button type="button" @click="historyOpen = true">版本历史</button><button type="button" class="primary" @click="emit('save')">保存漫画</button></div></header>
          <div class="chapterFields">
            <label>章节标题<input v-model="activeChapter.title" type="text" placeholder="输入章节标题" /></label>
            <label>章节梗概<textarea v-model="activeChapter.synopsis" rows="4" placeholder="这一章发生什么，人物目标和冲突是什么" /></label>
          </div>
          <label class="scriptField">漫剧编剧台 剧本正文<textarea v-model="activeChapter.script" placeholder="按章节、页面、画格、对白、旁白和拟声词组织漫画剧本" /></label>
          <div v-if="!activeChapter.script" class="comicEmptyHint"><icon-file-text :size="20" /><span>从一个点子开始，让 Agent 用 漫剧编剧台 建立章节、页面和画格。</span><button type="button" @click="askAgent('请使用 漫剧编剧台，从当前漫画项目的一个点子开始创作漫画剧本，并建立章节、页面和画格。')">用 漫剧编剧台 写漫画剧本</button></div>
        </template>

        <template v-else-if="mode === 'pages'">
          <header class="comicSectionHeader"><div><span>PAGE / PANEL</span><h3>第{{ activeChapter.number }}章 · {{ activePage ? "第" + activePage.number + "页" : "页面编辑" }}</h3></div><div class="comicHeaderActions"><button type="button" @click="openReader('page')">阅读预览</button><button type="button" @click="openReader('animation')">动态预览</button><button type="button" @click="exportComic">导出阅读版</button><button type="button" @click="exportComicArchive('zip')">导出 ZIP</button><button type="button" @click="exportComicArchive('epub')">导出 EPUB</button><button type="button" @click="historyOpen = true">版本历史</button><button type="button" class="primary" @click="emit('save')">保存漫画</button></div></header>
          <div class="pageToolbar">
            <div class="pageTabs"><button v-for="page in activeChapter.pages" :key="page.id" type="button" :class="{ active: page.id === activePageId }" @click="selectPage(page.id)">第{{ page.number }}页</button><button type="button" class="addPage" aria-label="新建页面" title="新建页面" @click="addPage"><icon-plus :size="14" /></button></div>
            <div class="layoutTools"><span>版式</span><button v-for="layout in layoutOptions" :key="layout.id" type="button" :class="{ active: activePage?.layout === layout.id }" @click="applyLayout(layout.id)">{{ layout.label }}</button></div>
          </div>
          <div v-if="activePage" class="pageEditor">
            <div class="pagePreview">
              <div class="comicPageCanvas" :style="{ aspectRatio: activePage.width + ' / ' + activePage.height }">
                <div v-for="panel in activePage.panels" :key="panel.id" class="comicPanelCard" :class="{ active: panel.id === activePanelId, dragging: dragState?.panelId === panel.id }" :style="panelStyle(panel)" role="button" tabindex="0" @click="activePanelId = panel.id" @keydown.enter="activePanelId = panel.id" @pointerdown="startPanelDrag($event, panel)">
                  <img v-if="panelImageUrl(panel)" :src="panelImageUrl(panel)" :alt="panel.description || '画格' + panel.number" draggable="false" />
                  <div v-else class="panelArtworkEmpty"><icon-photo :size="24" /><strong>{{ panel.description || "空白画格" }}</strong><small>{{ panel.shape }} · {{ panel.bubbles.length }} 个文本元素</small></div>
                  <span class="panelNumber">#{{ panel.number }}</span>
                  <span v-for="bubble in panel.bubbles" :key="bubble.id" class="canvasBubble" :class="bubble.kind" :style="bubbleStyle(bubble)">{{ bubble.text || (bubble.kind === 'sfx' ? '拟声词' : '文本') }}</span>
                  <span class="panelResizeHandle" title="调整画格尺寸" @pointerdown.stop="startPanelResize($event, panel)" />
                </div>
                <div v-if="!activePage.panels.length" class="emptyPage"><icon-layout-grid :size="26" /><strong>还没有画格</strong><span>选择版式或添加画格开始排版</span><button type="button" @click="addPanel">添加画格</button></div>
              </div>
            </div>
            <aside class="panelInspector" aria-label="画格属性">
              <template v-if="activePanel">
                <header><div><span>PANEL {{ activePanel.number }}</span><strong>画格属性</strong></div><button type="button" aria-label="删除画格" title="删除画格" @click="removePanel(activePanel.id)"><icon-trash :size="15" /></button></header>
                <div class="panelImagePanel">
                  <img v-if="panelImageUrl(activePanel)" :src="panelImageUrl(activePanel)" :alt="activePanel.description || '画格图片'" />
                  <div v-else class="panelImagePlaceholder"><icon-photo :size="22" /><span>尚未生成画格图片</span></div>
                  <div class="generationControls">
                    <select v-model="imageModelKey" aria-label="画格图片模型"><option value="">选择图片模型</option><option v-for="model in imageModels" :key="modelKey(model)" :value="modelKey(model)">{{ model.providerLabel || model.providerId }} / {{ model.label }}</option></select>
                    <button type="button" :disabled="generationBusy || isPanelGenerating || !imageModelKey" @click="generatePanelImage">{{ isPanelGenerating ? '生成中' : '生成画格' }}</button>
                  </div>
                  <div class="generationOptions">
                    <select v-model="imageRatio" aria-label="图片画幅"><option v-for="ratio in imageRatioOptions" :key="ratio" :value="ratio">{{ ratio }}</option></select>
                    <select v-model="imageSize" aria-label="图片分辨率"><option v-for="size in imageSizeOptions" :key="size" :value="size">{{ size }}</option></select>
                  </div>
                  <div v-if="activePanelJob" class="generationStatus" :class="activePanelJob.status"><span>{{ generationStatusLabel(activePanelJob.status) }}</span><small>{{ activePanelJob.providerId }} / {{ activePanelJob.modelId }}</small><button v-if="activePanelJob.status === 'generating'" type="button" @click="emit('cancelPanelGeneration', activePanelJob.taskId)">取消</button></div>
                  <label class="assetLinkField">关联已有图片<select v-model="activeImageAssetId"><option value="">不关联</option><option v-for="asset in imageAssets" :key="asset.id" :value="asset.id">{{ asset.name || asset.path }}</option></select></label>
                </div>
                <div v-if="panelCandidates.length" class="panelCandidates"><header><strong>候选图与 Take</strong><span>{{ panelCandidates.length }} 个结果</span></header><div class="panelCandidateGrid"><button v-for="candidate in panelCandidates" :key="candidate.assetId" type="button" :class="{ active: candidate.assetId === activePanel.imageAssetId }" @click="selectPanelCandidate(candidate.assetId)"><img :src="candidate.url" :alt="`候选图 ${candidate.assetId.slice(0, 8)}`" /><span>{{ candidate.assetId === activePanel.imageAssetId ? "当前采用" : "设为当前" }}</span><small v-if="candidate.job">{{ generationStatusLabel(candidate.job.status) }} · {{ candidate.job.providerId }}</small></button></div><button type="button" class="thumbnailButton" :disabled="!activePanel.imageAssetId" @click="setPageThumbnail">设为页面缩略图</button></div>
                <label>画格形状<select v-model="activePanel.shape"><option value="rect">矩形</option><option value="wide">横长</option><option value="square">方形</option><option value="tall">竖长</option><option value="free">自由</option></select></label>
                <label>画面描述<textarea v-model="activePanel.description" rows="3" placeholder="描述构图、人物动作、表情、镜头和光影" /></label>
                <label>生成提示词<textarea v-model="activePanel.prompt" rows="4" placeholder="留空时会根据画面描述、角色、场景、道具和文本自动整理" /></label>
                <label>负面提示词<textarea v-model="activePanel.negativePrompt" rows="2" placeholder="不要出现的元素" /></label>
                <label>场景<select v-model="activePanel.locationId"><option :value="undefined">未关联</option><option v-for="location in locations" :key="location.id" :value="location.id">{{ location.name }}</option></select></label>
                <label>角色<select v-model="activePanel.characterIds" multiple aria-label="画格角色"><option v-for="character in characters" :key="character.id" :value="character.id">{{ character.name }}</option></select></label>
                <label>道具<select v-model="activePanel.propIds" multiple aria-label="画格道具"><option v-for="prop in projectProps" :key="prop.id" :value="prop.id">{{ prop.name }}</option></select></label>
                <div class="bubbleSection">
                  <header><strong>画格文本</strong><div><button type="button" @click="addBubble('dialogue')">对白</button><button type="button" @click="addBubble('narration')">旁白</button><button type="button" @click="addBubble('sfx')">拟声词</button></div></header>
                  <div class="voiceControls">
                    <select v-model="audioModelKey" aria-label="配音模型"><option value="">选择音频模型</option><option v-for="model in audioModels" :key="modelKey(model)" :value="modelKey(model)">{{ model.providerLabel || model.providerId }} / {{ model.label }}</option></select>
                    <select v-if="voiceOptions.length" v-model="voiceId" aria-label="配音音色"><option v-for="option in voiceOptions" :key="option.voice" :value="option.voice">{{ option.title }}</option></select>
                    <input v-else v-model="voiceId" aria-label="音色 ID" placeholder="音色 ID（可选）" />
                    <input v-model.number="voiceSpeed" aria-label="配音语速" type="number" min="0.25" max="4" step="0.05" />
                    <select v-model="voiceLanguage" aria-label="配音语言"><option value="zh-CN">中文</option><option value="en">英语</option><option value="ja">日语</option><option value="ko">韩语</option></select>
                  </div>
                  <div v-for="bubble in activePanel.bubbles" :key="bubble.id" class="bubbleItem"><select v-model="bubble.kind"><option value="dialogue">对白</option><option value="narration">旁白</option><option value="sfx">拟声词</option></select><textarea v-model="bubble.text" rows="2" placeholder="输入文本" /><button type="button" class="voiceButton" :disabled="generationBusy || bubbleGenerating(bubble.id) || !audioModelKey" @click="generateBubbleVoice(bubble)">{{ bubbleGenerating(bubble.id) ? "配音中" : "配音" }}</button><button type="button" aria-label="删除文本元素" @click="removeBubble(activePanel.id, bubble.id)"><icon-x :size="13" /></button></div>
                  <div v-if="!activePanel.bubbles.length" class="emptyBubble">添加对白、旁白或拟声词，阅读预览会显示在画格上。</div>
                </div>
                <button type="button" class="addPanelButton" @click="addPanel"><icon-plus :size="14" />添加画格</button>
              </template>
              <div v-else class="emptyInspector">选择一个画格编辑属性</div>
            </aside>
          </div>
        </template>

        <template v-else>
          <header class="comicSectionHeader"><div><span>DYNAMIC COMIC</span><h3>动态漫画时间轴</h3></div><div class="comicHeaderActions"><button type="button" @click="openReader('animation')">播放预览</button><button type="button" @click="addActivePageToTimeline">加入当前页</button><button type="button" @click="addAllPagesToTimeline">加入全部页</button><button type="button" @click="exportComic">导出阅读版</button><button type="button" @click="exportComicArchive('zip')">导出 ZIP</button><button type="button" @click="exportComicArchive('epub')">导出 EPUB</button><button type="button" @click="historyOpen = true">版本历史</button><button type="button" class="primary" @click="emit('save')">保存漫画</button></div></header>
          <div class="motionLayout">
            <section class="motionStage">
              <div class="motionToolbar"><span>总时长 {{ formatMotionTime(totalMotionDuration) }}</span><small>画面、对白、音乐和音效共用一条动态漫画时间轴</small></div>
              <div class="motionTrack">
                <button v-for="item in sortedMotionItems" :key="item.id" type="button" class="motionClip" :class="{ active: item.id === selectedMotionId }" :style="motionItemStyle(item)" @click="selectMotionItem(item.id)">
                  <strong>{{ motionItemTitle(item) }}</strong><small>{{ formatMotionTime(item.startMs) }} · {{ formatMotionTime(item.durationMs) }}</small>
                </button>
                <div v-if="!sortedMotionItems.length" class="motionEmpty"><icon-movie :size="28" /><strong>还没有动态漫画片段</strong><span>把页面或画格加入时间轴后即可播放</span></div>
              </div>
              <section class="audioEditor">
                <header><div><strong>多轨音频</strong><small>从项目音频资产中加入对白、音乐和音效</small></div><span>{{ sortedAudioClips.length }} 个音频片段</span></header>
                <div class="audioComposer">
                  <select v-model="audioAssetId" aria-label="音频资产"><option value="">选择音频资产</option><option v-for="asset in audioAssets" :key="asset.id" :value="asset.id">{{ asset.name || asset.path }}</option></select>
                  <select v-model="audioKind" aria-label="音频类型"><option value="voice">对白</option><option value="music">音乐</option><option value="sfx">音效</option></select>
                  <input v-model="audioTrack" aria-label="音频轨道" placeholder="轨道，例如 dialogue" />
                  <input v-model.number="audioStartMs" aria-label="音频起始时间" type="number" min="0" step="100" placeholder="起始 ms" />
                  <input v-model.number="audioDurationMs" aria-label="音频时长" type="number" min="100" step="100" placeholder="时长 ms" />
                  <button type="button" :disabled="!audioAssetId" @click="addAudioClip">加入音频</button>
                </div>
                <div class="audioLanes">
                  <div v-for="track in audioTracks" :key="track" class="audioLane">
                    <span>{{ trackLabel(track) }}</span>
                    <div class="audioLaneTrack">
                      <button v-for="clip in audioClipsForTrack(track)" :key="clip.id" type="button" class="audioClip" :class="[clip.kind, { active: clip.id === selectedAudioId, muted: clip.muted }]" :style="audioClipStyle(clip)" @click="selectAudioClip(clip.id)">
                        <component :is="clip.kind === 'music' ? IconMusic : IconVolume" :size="12" />
                        <strong>{{ audioClipTitle(clip) }}</strong>
                        <small>{{ formatMotionTime(clip.startMs) }} · {{ formatMotionTime(clip.durationMs) }}</small>
                      </button>
                    </div>
                  </div>
                  <div v-if="!sortedAudioClips.length" class="audioEmpty">当前还没有音频片段。选择项目中的音频资产后即可加入多轨时间轴。</div>
                </div>
              </section>
              <section class="subtitleEditor">
                <header><div><strong>字幕轨</strong><small>字幕按时间轴叠加到动态漫画预览和导出阅读版</small></div><span>{{ sortedSubtitleClips.length }} 条字幕</span></header>
                <div class="subtitleComposer">
                  <textarea v-model="subtitleText" rows="2" aria-label="字幕文本" placeholder="输入字幕文本" />
                  <select v-model="subtitleStyle" aria-label="字幕类型"><option value="dialogue">对白</option><option value="narration">旁白</option><option value="sfx">拟声词</option></select>
                  <input v-model.number="subtitleStartMs" aria-label="字幕起始时间" type="number" min="0" step="100" />
                  <input v-model.number="subtitleDurationMs" aria-label="字幕时长" type="number" min="100" step="100" />
                  <button type="button" @click="addSubtitleClip">加入字幕</button>
                </div>
                <div class="subtitleTrack">
                  <button v-for="clip in sortedSubtitleClips" :key="clip.id" type="button" class="subtitleClip" :class="[clip.style, { active: clip.id === selectedSubtitleId }]" :style="subtitleClipStyle(clip)" @click="selectSubtitleClip(clip.id)">
                    <strong>{{ clip.text }}</strong><small>{{ formatMotionTime(clip.startMs) }} · {{ formatMotionTime(clip.durationMs) }}</small>
                  </button>
                  <div v-if="!sortedSubtitleClips.length" class="subtitleEmpty">当前还没有字幕片段。</div>
                </div>
              </section>
            </section>
            <aside class="motionInspector">
              <template v-if="selectedSubtitleClip">
                <header><span>SUBTITLE {{ sortedSubtitleClips.findIndex(item => item.id === selectedSubtitleClip?.id) + 1 }}</span><strong>字幕属性</strong></header>
                <label>字幕文本<textarea v-model="selectedSubtitleClip.text" rows="4" placeholder="输入字幕文本" /></label>
                <label>字幕类型<select v-model="selectedSubtitleClip.style"><option value="dialogue">对白</option><option value="narration">旁白</option><option value="sfx">拟声词</option></select></label>
                <label>起始时间（毫秒）<input v-model.number="selectedSubtitleClip.startMs" type="number" min="0" step="100" /></label>
                <label>持续时长（毫秒）<input v-model.number="selectedSubtitleClip.durationMs" type="number" min="100" step="100" /></label>
                <button type="button" class="dangerButton" @click="removeSubtitleClip(selectedSubtitleClip.id)"><icon-trash :size="14" />删除字幕</button>
              </template>
              <template v-else-if="selectedAudioClip">
                <header><span>AUDIO {{ sortedAudioClips.findIndex(item => item.id === selectedAudioClip?.id) + 1 }}</span><strong>{{ audioClipTitle(selectedAudioClip) }}</strong></header>
                <label>音频名称<input v-model="selectedAudioClip.label" type="text" placeholder="片段名称" /></label>
                <label>音频类型<select v-model="selectedAudioClip.kind"><option value="voice">对白</option><option value="music">音乐</option><option value="sfx">音效</option></select></label>
                <label>轨道<input v-model="selectedAudioClip.track" type="text" placeholder="dialogue / music / sfx" /></label>
                <label>起始时间（毫秒）<input v-model.number="selectedAudioClip.startMs" type="number" min="0" step="100" /></label>
                <label>持续时长（毫秒）<input v-model.number="selectedAudioClip.durationMs" type="number" min="100" step="100" /></label>
                <label>音频偏移（毫秒）<input v-model.number="selectedAudioClip.offsetMs" type="number" min="0" step="100" /></label>
                <div class="waveformPanel">
                  <div><span>波形与偏移</span><small v-if="waveformDurationMs">音频 {{ formatMotionTime(waveformDurationMs) }}</small><small v-else-if="waveformLoading">分析中…</small><small v-else-if="waveformError">{{ waveformError }}</small><button type="button" @click="loadWaveform">分析</button></div>
                  <canvas ref="waveformCanvasRef" class="waveformCanvas" aria-label="音频波形" @pointerdown.stop @click.stop="seekWaveform" />
                  <small>点击波形设置播放偏移，裁剪不修改原始音频文件。</small>
                </div>
                <label>音量<input v-model.number="selectedAudioClip.volume" type="number" min="0" max="4" step="0.05" /></label>
                <label class="inlineCheck"><input v-model="selectedAudioClip.muted" type="checkbox" />静音此片段</label>
                <div class="fadeFields"><label>淡入（毫秒）<input v-model.number="selectedAudioClip.fadeInMs" type="number" min="0" max="60000" step="100" /></label><label>淡出（毫秒）<input v-model.number="selectedAudioClip.fadeOutMs" type="number" min="0" max="60000" step="100" /></label></div>
                <button type="button" class="dangerButton" @click="removeAudioClip(selectedAudioClip.id)"><icon-trash :size="14" />删除音频</button>
              </template>
              <template v-else-if="selectedMotionItem">
                <header><span>MOTION {{ sortedMotionItems.findIndex(item => item.id === selectedMotionItem?.id) + 1 }}</span><strong>{{ motionItemTitle(selectedMotionItem) }}</strong></header>
                <label>停留时长（毫秒）<input v-model.number="selectedMotionItem.durationMs" type="number" min="300" step="100" /></label>
                <label>画面效果<select v-model="selectedMotionItem.effect"><option value="still">静止</option><option value="zoomIn">缓慢推近</option><option value="zoomOut">缓慢拉远</option><option value="panLeft">向左平移</option><option value="panRight">向右平移</option></select></label>
                <label>转场<select v-model="selectedMotionItem.transition"><option value="cut">切</option><option value="fade">淡入淡出</option><option value="slide">滑动</option></select></label>
                <label>起始时间（毫秒）<input v-model.number="selectedMotionItem.startMs" type="number" min="0" step="100" /></label>
                <button type="button" class="dangerButton" @click="removeMotionItem(selectedMotionItem.id)"><icon-trash :size="14" />删除片段</button>
              </template>
              <div v-else class="motionInspectorEmpty">选择画面片段或音频片段调整时间轴参数。</div>
            </aside>
          </div>
        </template>
      </template>
      <div v-else class="largeComicEmpty"><icon-book-2 :size="38" /><strong>还没有章节</strong><span>先创建第一章，再建立页面、画格和对白。</span><button type="button" @click="addChapter">创建第一章</button></div>
    </section>

    <teleport to="body">
      <div v-if="readerOpen" class="readerOverlay" @click.self="closeReader">
        <section class="readerDialog" role="dialog" aria-modal="true" aria-label="漫画阅读预览">
          <header class="readerHeader">
            <div><span>COMIC READER</span><strong>{{ readerChapter?.title || "章节预览" }}</strong><small>{{ styleName || "未设置风格" }} · {{ readerModeLabel }}</small></div>
            <div class="readerHeaderActions">
              <select v-model="readerChapterId" aria-label="阅读章节"><option v-for="chapter in draft.chapters" :key="chapter.id" :value="chapter.id">第{{ chapter.number }}章 · {{ chapter.title || "未命名章节" }}</option></select>
              <button type="button" :class="{ active: draft.readingMode === 'scroll' }" @click="setReadingMode('scroll')">滚动</button>
              <button type="button" :class="{ active: draft.readingMode === 'page' }" @click="setReadingMode('page')">翻页</button>
              <button type="button" :class="{ active: draft.readingMode === 'animation' }" @click="setReadingMode('animation')">动态</button>
              <button type="button" aria-label="关闭阅读预览" @click="closeReader"><icon-x :size="18" /></button>
            </div>
          </header>
          <div class="readerStage" :class="'mode-' + draft.readingMode">
            <article v-for="page in readerVisiblePages" :key="page.id" class="readerPage" :class="readerPageTransition" :style="readerPageStyle(page)">
              <div class="readerPageCanvas" :class="readerPageEffect">
                <div v-for="panel in readerPagePanels(page)" :key="panel.id" class="readerPanel" :class="'shape-' + panel.shape" :style="readerPanelStyle(panel)">
                  <img v-if="panelImageUrl(panel)" :src="panelImageUrl(panel)" :alt="panel.description || '画格' + panel.number" />
                  <div v-else class="readerPanelEmpty">#{{ panel.number }}</div>
                  <span v-for="bubble in panel.bubbles" :key="bubble.id" class="readerBubble" :class="bubble.kind" :style="bubbleStyle(bubble)">{{ bubble.text }}</span>
                </div>
              </div>
            </article>
            <div v-if="!readerVisiblePages.length" class="readerEmpty">当前章节还没有页面或动态漫画片段</div>
          </div>
          <div v-if="currentSubtitle" class="readerSubtitle" :class="currentSubtitle.style">{{ currentSubtitle.text }}</div>
          <footer class="readerFooter">
            <div><span>{{ readerPositionText }}</span><small>{{ readerPageCounter }}</small></div>
            <div v-if="draft.readingMode === 'page'" class="readerNav"><button type="button" aria-label="上一页" @click="stepReaderPage(-1)"><icon-chevron-left :size="18" /></button><button type="button" aria-label="下一页" @click="stepReaderPage(1)"><icon-chevron-right :size="18" /></button></div>
            <div v-else-if="draft.readingMode === 'animation'" class="readerNav"><button type="button" :aria-label="motionPlaying ? '暂停' : '播放'" @click="toggleMotionPlayback"><component :is="motionPlaying ? IconPlayerPause : IconPlayerPlay" :size="18" /></button></div>
          </footer>
        </section>
      </div>
      <div v-if="historyOpen" class="historyOverlay" @click.self="historyOpen = false">
        <section class="historyDialog" role="dialog" aria-modal="true" aria-label="漫画版本历史">
          <header><div><span>PROJECT HISTORY</span><strong>版本历史</strong><small>每次保存都会生成 Production 快照，恢复会创建新的可回滚版本。</small></div><button type="button" aria-label="关闭版本历史" @click="historyOpen = false"><icon-x :size="18" /></button></header>
          <div class="historyList">
            <article v-for="revision in revisions" :key="revision.revision" class="historyItem">
              <div><span>R{{ revision.revision }}</span><strong>{{ historyActionLabel(revision.action) }}</strong><small>{{ formatHistoryTime(revision.createdAt) }}</small></div>
              <button type="button" :disabled="!revision.snapshotPath" @click="historyOpen = false; emit('restoreRevision', revision.revision)">恢复此版本</button>
            </article>
            <div v-if="!revisions.length" class="historyEmpty">当前项目还没有可恢复的历史快照。保存一次后会出现。</div>
          </div>
        </section>
      </div>
    </teleport>
  </div>
</template>
<script setup lang="ts">
import { resolveMediaProviderId } from "@solodrama/tools-scaffold/mediaCompat";
import { computed, nextTick, onMounted, onScopeDispose, ref, watch } from "vue";
import { ElMessage } from "element-plus";
import type { ComicAudioClip, ComicBubble, ComicChapter, ComicDocument, ComicMotionItem, ComicPage, ComicPanel, ComicSubtitleClip, ProductionAsset, ProductionCharacter, ProductionLocation, ProductionProp, ProductionGenerationJob } from "@solodrama/production";
import { IconBook2, IconChevronLeft, IconChevronRight, IconFileText, IconHistory, IconLayoutGrid, IconMovie, IconMusic, IconPhoto, IconPlayerPause, IconPlayerPlay, IconPlus, IconTrash, IconVolume, IconX } from "@tabler/icons-vue";
import useWorkspaceFiles from "@/lib/workspaceFiles";
import { useProductionAssetUrls } from "@/pages/workspace/panels/production/useProductionAssetUrls";
import { buildComicArchive, packComicArchive, type ComicArchiveFormat } from "./comicArchive";

type MediaModel = { providerId: string; providerLabel?: string; modelId: string; label: string; type?: "image" | "video" | "audio"; imageSizes?: string[]; imageRatios?: string[]; voices?: { title: string; voice: string }[] };
type ComicGenerationJob = Pick<ProductionGenerationJob, "id" | "taskId" | "kind" | "targetId" | "assetId" | "providerId" | "modelId" | "status" | "error" | "updatedAt">;
type DragState = { panelId: string; mode: "move" | "resize"; startX: number; startY: number; x: number; y: number; width: number; height: number };
type ComicRevision = { revision: number; action: string; createdAt: number; snapshotPath?: string };

const props = defineProps<{
  directory: string;
  comic: ComicDocument;
  mode: "script" | "pages" | "timeline";
  projectName: string;
  styleName?: string;
  defaultRatio?: string;
  assets: ProductionAsset[];
  characters: ProductionCharacter[];
  locations: ProductionLocation[];
  projectProps: ProductionProp[];
  imageModels: MediaModel[];
  defaultImageModelKey?: string;
  generatingPanelIds: string[];
  generationJobs: ComicGenerationJob[];
  generationBusy: boolean;
  audioModels: MediaModel[];
  defaultAudioModelKey?: string;
  defaultVoice?: string;
  defaultLanguage?: string;
  generatingBubbleIds: string[];
  revisions: ComicRevision[];
}>();
const emit = defineEmits<{
  "update:comic": [value: ComicDocument];
  save: [];
  askAgent: [prompt: string];
  generatePanel: [payload: { panelId: string; providerId: string; modelId: string; prompt?: string; negativePrompt?: string; ratio?: string; size?: string }];
  cancelPanelGeneration: [taskId: string];
  restoreRevision: [revision: number];
  generateVoice: [payload: { bubbleId: string; providerId: string; modelId: string; voice?: string; speed?: number; language?: string; format?: string }];
}>();

function cloneComic(value: ComicDocument) { return JSON.parse(JSON.stringify(value)) as ComicDocument; }
const draft = ref<ComicDocument>(cloneComic(props.comic));
if (!draft.value.audioClips) draft.value.audioClips = [];
if (!draft.value.subtitleClips) draft.value.subtitleClips = [];
const activeChapterId = ref(draft.value.selectedChapterId || draft.value.chapters[0]?.id || "");
const activePageId = ref(draft.value.selectedPageId || draft.value.chapters[0]?.pages[0]?.id || "");
const activePanelId = ref(draft.value.chapters[0]?.pages[0]?.panels[0]?.id || "");
const selectedMotionId = ref(draft.value.motionItems[0]?.id || "");
const selectedAudioId = ref(draft.value.audioClips[0]?.id || "");
const selectedSubtitleId = ref(draft.value.subtitleClips[0]?.id || "");
const historyOpen = ref(false);
const audioAssetId = ref("");
const audioKind = ref<ComicAudioClip["kind"]>("voice");
const audioTrack = ref("dialogue");
const audioStartMs = ref(0);
const audioDurationMs = ref(3000);
const subtitleText = ref("");
const subtitleStyle = ref<ComicSubtitleClip["style"]>("dialogue");
const subtitleStartMs = ref(0);
const subtitleDurationMs = ref(2500);
const motionPlayheadMs = ref(0);
const waveformCanvasRef = ref<HTMLCanvasElement>();
const waveformPeaks = ref<number[]>([]);
const waveformDurationMs = ref(0);
const waveformLoading = ref(false);
const waveformError = ref("");
let motionClockTimer: ReturnType<typeof setInterval> | undefined;
let waveformContext: AudioContext | undefined;
const waveformCache = new Map<string, { peaks: number[]; durationMs: number }>();
const imageModelKey = ref("");
const audioModelKey = ref("");
const voiceId = ref(props.defaultVoice || "");
const voiceSpeed = ref(1);
const voiceLanguage = ref(props.defaultLanguage || "zh-CN");
const voiceFormat = ref("mp3");
const imageRatio = ref(props.defaultRatio || "9:16");
const imageSize = ref("");
const dragState = ref<DragState>();
const readerOpen = ref(false);
const readerChapterId = ref(activeChapterId.value);
const readerPageIndex = ref(0);
const motionIndex = ref(0);
const motionPlaying = ref(false);
let motionTimer: ReturnType<typeof setTimeout> | undefined;
const audioElements: HTMLAudioElement[] = [];
const audioTimeouts = new Set<ReturnType<typeof setTimeout>>();
const audioIntervals = new Set<ReturnType<typeof setInterval>>();
const { assetUrls } = useProductionAssetUrls(() => props.directory, () => props.assets, ["image", "audio"]);
const activeChapter = computed(() => draft.value.chapters.find(chapter => chapter.id === activeChapterId.value));
const activePage = computed(() => activeChapter.value?.pages.find(page => page.id === activePageId.value));
const activePanel = computed(() => activePage.value?.panels.find(panel => panel.id === activePanelId.value));
const imageAssets = computed(() => props.assets.filter(asset => asset.type === "image"));
const audioAssets = computed(() => props.assets.filter(asset => asset.type === "audio"));
const selectedImageModel = computed(() => parseModelKey(imageModelKey.value));
const selectedAudioModel = computed(() => parseAudioModelKey(audioModelKey.value));
const voiceOptions = computed(() => selectedAudioModel.value?.voices ?? []);
const imageRatioOptions = computed(() => [...new Set(selectedImageModel.value?.imageRatios?.length ? selectedImageModel.value.imageRatios : ["9:16", "16:9", "4:3", "1:1", "3:4"])]);
const imageSizeOptions = computed(() => [...new Set(selectedImageModel.value?.imageSizes?.length ? selectedImageModel.value.imageSizes : ["1024x1024", "1024x1536", "1536x1024"])]);
const activePanelJob = computed(() => [...props.generationJobs].filter(job => job.targetId === activePanelId.value).sort((left, right) => right.updatedAt - left.updatedAt)[0]);
const panelCandidates = computed(() => {
  const panel = activePanel.value;
  if (!panel) return [];
  const seen = new Set<string>();
  const candidates: Array<{ assetId: string; url: string; job?: ComicGenerationJob }> = props.generationJobs
    .filter(job => job.targetId === panel.id && job.assetId)
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .flatMap((job): Array<{ assetId: string; url: string; job: ComicGenerationJob }> => {
      if (!job.assetId || seen.has(job.assetId)) return [];
      const url = assetUrls.value[job.assetId];
      if (!url) return [];
      seen.add(job.assetId);
      return [{ assetId: job.assetId, url, job }];
    });
  if (panel.imageAssetId && !seen.has(panel.imageAssetId) && assetUrls.value[panel.imageAssetId]) candidates.unshift({ assetId: panel.imageAssetId, url: assetUrls.value[panel.imageAssetId]!, job: undefined });
  return candidates;
});
const isPanelGenerating = computed(() => props.generatingPanelIds.includes(activePanelId.value));
const activeImageAssetId = computed({
  get: () => activePanel.value?.imageAssetId || "",
  set: value => { if (activePanel.value) activePanel.value.imageAssetId = value || undefined; },
});
const layoutOptions = [
  { id: "free" as const, label: "自由" },
  { id: "grid2" as const, label: "四宫格" },
  { id: "grid3" as const, label: "九宫格" },
  { id: "cinematic" as const, label: "电影感" },
  { id: "vertical" as const, label: "竖排" },
];
const sortedMotionItems = computed(() => [...draft.value.motionItems].sort((left, right) => left.startMs - right.startMs || left.id.localeCompare(right.id)));
const selectedMotionItem = computed(() => draft.value.motionItems.find(item => item.id === selectedMotionId.value));
const sortedAudioClips = computed(() => [...draft.value.audioClips].sort((left, right) => left.startMs - right.startMs || left.id.localeCompare(right.id)));
const selectedAudioClip = computed(() => draft.value.audioClips.find(item => item.id === selectedAudioId.value));
const audioTracks = computed(() => [...new Set(["dialogue", "music", "sfx", ...draft.value.audioClips.map(item => item.track)])]);
const sortedSubtitleClips = computed(() => [...draft.value.subtitleClips].sort((left, right) => left.startMs - right.startMs || left.id.localeCompare(right.id)));
const selectedSubtitleClip = computed(() => draft.value.subtitleClips.find(item => item.id === selectedSubtitleId.value));
const motionEnd = computed(() => Math.max(0, ...sortedMotionItems.value.map(item => item.startMs + item.durationMs)));
const audioEnd = computed(() => Math.max(0, ...sortedAudioClips.value.map(item => item.startMs + item.durationMs)));
const subtitleEnd = computed(() => Math.max(0, ...sortedSubtitleClips.value.map(item => item.startMs + item.durationMs)));
const totalMotionDuration = computed(() => Math.max(1, motionEnd.value, audioEnd.value, subtitleEnd.value));
const readerChapter = computed(() => draft.value.chapters.find(chapter => chapter.id === readerChapterId.value));
const readerPages = computed(() => readerChapter.value?.pages ?? []);
const readerCurrentPage = computed(() => readerPages.value[Math.min(readerPageIndex.value, Math.max(0, readerPages.value.length - 1))]);
const currentMotionItem = computed(() => sortedMotionItems.value[motionIndex.value]);
const currentMotionPage = computed(() => currentMotionItem.value ? draft.value.chapters.flatMap(chapter => chapter.pages).find(page => page.id === currentMotionItem.value?.pageId) : undefined);
const readerVisiblePages = computed(() => {
  if (draft.value.readingMode === "scroll") return readerPages.value;
  if (draft.value.readingMode === "animation") return currentMotionPage.value ? [currentMotionPage.value] : [];
  return readerCurrentPage.value ? [readerCurrentPage.value] : [];
});
const readerPageEffect = computed(() => draft.value.readingMode === "animation" ? `motion-${currentMotionItem.value?.effect || "still"}` : "");
const readerPageTransition = computed(() => draft.value.readingMode === "animation" ? `transition-${currentMotionItem.value?.transition || "cut"}` : "");
const currentSubtitle = computed(() => draft.value.readingMode === "animation" ? sortedSubtitleClips.value.find(item => motionPlayheadMs.value >= item.startMs && motionPlayheadMs.value < item.startMs + item.durationMs) : undefined);
const readerModeLabel = computed(() => ({ scroll: "滚动阅读", page: "逐页阅读", animation: "动态漫画" })[draft.value.readingMode]);
const readerPositionText = computed(() => draft.value.readingMode === "animation" ? motionItemTitle(currentMotionItem.value) : readerChapter.value?.title || "章节预览");
const readerPageCounter = computed(() => {
  if (draft.value.readingMode === "animation") return sortedMotionItems.value.length ? `${motionIndex.value + 1}/${sortedMotionItems.value.length}` : "0/0";
  return readerPages.value.length ? `${Math.min(readerPageIndex.value + 1, readerPages.value.length)}/${readerPages.value.length}` : "0/0";
});

watch(() => props.comic, value => {
  if (JSON.stringify(value) === JSON.stringify(draft.value)) return;
  draft.value = cloneComic(value);
  if (!draft.value.audioClips) draft.value.audioClips = [];
  if (!draft.value.subtitleClips) draft.value.subtitleClips = [];
  if (!activeChapter.value) activeChapterId.value = value.selectedChapterId || value.chapters[0]?.id || "";
  if (!activePage.value) activePageId.value = value.selectedPageId || activeChapter.value?.pages[0]?.id || "";
  if (!activePanel.value) activePanelId.value = activePage.value?.panels[0]?.id || "";
  if (selectedMotionId.value && !draft.value.motionItems.some(item => item.id === selectedMotionId.value)) selectedMotionId.value = draft.value.motionItems[0]?.id || "";
  if (selectedAudioId.value && !draft.value.audioClips.some(item => item.id === selectedAudioId.value)) selectedAudioId.value = draft.value.audioClips[0]?.id || "";
  if (selectedSubtitleId.value && !draft.value.subtitleClips.some(item => item.id === selectedSubtitleId.value)) selectedSubtitleId.value = draft.value.subtitleClips[0]?.id || "";
}, { deep: true });
watch(draft, value => {
  value.selectedChapterId = activeChapterId.value || undefined;
  value.selectedPageId = activePageId.value || undefined;
  value.updatedAt = Date.now();
  emit("update:comic", cloneComic(value));
}, { deep: true });
watch([() => props.imageModels, () => props.defaultImageModelKey], () => {
  const selected = imageModelKey.value ? parseModelKey(imageModelKey.value) : undefined;
  if (selected) { imageModelKey.value = modelKey(selected); return; }
  const preferred = props.defaultImageModelKey ? parseModelKey(props.defaultImageModelKey) : undefined;
  imageModelKey.value = preferred ? modelKey(preferred) : (props.imageModels[0] ? modelKey(props.imageModels[0]) : "");
}, { immediate: true });
watch(imageModelKey, () => {
  if (!imageRatioOptions.value.includes(imageRatio.value)) imageRatio.value = imageRatioOptions.value[0] || "9:16";
  if (!imageSizeOptions.value.includes(imageSize.value)) imageSize.value = imageSizeOptions.value[0] || "";
}, { immediate: true });
watch([() => props.audioModels, () => props.defaultAudioModelKey], () => {
  const selected = audioModelKey.value ? parseAudioModelKey(audioModelKey.value) : undefined;
  if (selected) { audioModelKey.value = modelKey(selected); return; }
  const preferred = props.defaultAudioModelKey ? parseAudioModelKey(props.defaultAudioModelKey) : undefined;
  audioModelKey.value = preferred ? modelKey(preferred) : (props.audioModels[0] ? modelKey(props.audioModels[0]) : "");
}, { immediate: true });
watch(voiceOptions, options => {
  if (options.length && !options.some(option => option.voice === voiceId.value)) voiceId.value = options[0]!.voice;
}, { immediate: true });
watch([
  () => selectedAudioClip.value?.id,
  () => selectedAudioClip.value?.assetId ? assetUrls.value[selectedAudioClip.value.assetId] : "",
], () => { void loadWaveform(); }, { immediate: true });
watch(() => selectedAudioClip.value?.offsetMs, drawWaveform);
watch(readerChapterId, () => { readerPageIndex.value = 0; });

function now() { return Date.now(); }
function modelKey(model: MediaModel) { return JSON.stringify([model.providerId, model.modelId]); }
function parseAudioModelKey(value: string) {
  try {
    const [providerId, modelId] = JSON.parse(value) as [string, string];
    const providerIds = new Set(props.audioModels.map(model => model.providerId));
    const resolvedProviderId = resolveMediaProviderId(providerId, providerIds);
    return props.audioModels.find(model => resolveMediaProviderId(model.providerId, providerIds) === resolvedProviderId && model.modelId === modelId);
  } catch { return undefined; }
}
function parseModelKey(value: string) {
  try {
    const [providerId, modelId] = JSON.parse(value) as [string, string];
    const providerIds = new Set(props.imageModels.map(model => model.providerId));
    const resolvedProviderId = resolveMediaProviderId(providerId, providerIds);
    return props.imageModels.find(model => resolveMediaProviderId(model.providerId, providerIds) === resolvedProviderId && model.modelId === modelId);
  } catch { return undefined; }
}
function selectChapter(id: string) {
  activeChapterId.value = id;
  const chapter = draft.value.chapters.find(item => item.id === id);
  activePageId.value = chapter?.pages[0]?.id || "";
  activePanelId.value = chapter?.pages[0]?.panels[0]?.id || "";
  readerChapterId.value = id;
}
function selectPage(id: string) {
  activePageId.value = id;
  activePanelId.value = activePage.value?.panels[0]?.id || "";
}
function addChapter() {
  const time = now();
  const chapter: ComicChapter = { id: crypto.randomUUID(), number: (draft.value.chapters.at(-1)?.number || 0) + 1, title: "新章节", synopsis: "", script: "", pages: [], status: "draft", confirmed: false, revision: 0, createdAt: time, updatedAt: time };
  draft.value.chapters.push(chapter);
  selectChapter(chapter.id);
  addPage();
}
function addPage() {
  if (!activeChapter.value) return;
  const time = now();
  const page: ComicPage = { id: crypto.randomUUID(), number: (activeChapter.value.pages.at(-1)?.number || 0) + 1, title: "", layout: "free", width: 1080, height: 1920, background: "", panels: [], status: "draft", confirmed: false, revision: 0, createdAt: time, updatedAt: time };
  activeChapter.value.pages.push(page);
  activePageId.value = page.id;
  activePanelId.value = "";
  applyLayout("grid2");
}
function addPanel() {
  if (!activePage.value) return;
  const time = now();
  const panel: ComicPanel = { id: crypto.randomUUID(), number: (activePage.value.panels.at(-1)?.number || 0) + 1, shape: "rect", x: 0.04, y: 0.04, width: 0.42, height: 0.42, description: "", prompt: "", negativePrompt: "", characterIds: [], propIds: [], bubbles: [], confirmed: false, revision: 0, createdAt: time, updatedAt: time };
  activePage.value.panels.push(panel);
  activePanelId.value = panel.id;
}
function removePanel(id: string) {
  if (!activePage.value) return;
  activePage.value.panels = activePage.value.panels.filter(panel => panel.id !== id).map((panel, index) => ({ ...panel, number: index + 1 }));
  activePanelId.value = activePage.value.panels[0]?.id || "";
}
function addBubble(kind: ComicBubble["kind"]) {
  if (!activePanel.value) return;
  const time = now();
  activePanel.value.bubbles.push({ id: crypto.randomUUID(), kind, text: "", x: 0.08, y: 0.08, width: 0.84, height: 0.16, order: activePanel.value.bubbles.length, revision: 0, createdAt: time, updatedAt: time });
}
function removeBubble(panelId: string, bubbleId: string) {
  const panel = activePage.value?.panels.find(item => item.id === panelId);
  if (panel) panel.bubbles = panel.bubbles.filter(bubble => bubble.id !== bubbleId);
}
function panelStyle(panel: ComicPanel) {
  return { left: `${panel.x * 100}%`, top: `${panel.y * 100}%`, width: `${panel.width * 100}%`, height: `${panel.height * 100}%` };
}
function readerPanelStyle(panel: ComicPanel) { return panelStyle(panel); }
function readerPageStyle(page: ComicPage) {
  const style: Record<string, string> = { aspectRatio: `${page.width} / ${page.height}` };
  if (draft.value.readingMode === "animation" && currentMotionItem.value) style["--motionDuration"] = `${currentMotionItem.value.durationMs}ms`;
  return style;
}
function bubbleStyle(bubble: ComicBubble) {
  return { left: `${bubble.x * 100}%`, top: `${bubble.y * 100}%`, width: `${bubble.width * 100}%`, minHeight: `${bubble.height * 100}%` };
}
function applyLayout(layout: ComicPage["layout"]) {
  if (!activePage.value) return;
  const slots = layout === "grid3" ? 9 : layout === "vertical" ? 4 : layout === "cinematic" ? 3 : layout === "grid2" ? 4 : 0;
  if (!slots) { activePage.value.layout = layout; return; }
  const geometry = layout === "grid3" ? [[0,0,.33,.33],[.33,0,.33,.33],[.66,0,.34,.33],[0,.33,.33,.33],[.33,.33,.33,.33],[.66,.33,.34,.33],[0,.66,.33,.34],[.33,.66,.33,.34],[.66,.66,.34,.34]] : layout === "vertical" ? [[0,0,1,.25],[0,.25,1,.25],[0,.5,1,.25],[0,.75,1,.25]] : layout === "cinematic" ? [[0,0,1,.52],[0,.52,.5,.48],[.5,.52,.5,.48]] : [[0,0,.5,.5],[.5,0,.5,.5],[0,.5,.5,.5],[.5,.5,.5,.5]];
  const existing = activePage.value.panels;
  activePage.value.layout = layout;
  activePage.value.panels = geometry.map((slot, index) => {
    const panel = existing[index] || { id: crypto.randomUUID(), number: index + 1, shape: "rect" as const, x: 0, y: 0, width: 0.5, height: 0.5, description: "", prompt: "", negativePrompt: "", characterIds: [], propIds: [], bubbles: [], confirmed: false, revision: 0, createdAt: now(), updatedAt: now() };
    return { ...panel, number: index + 1, x: slot[0]!, y: slot[1]!, width: slot[2]!, height: slot[3]!, updatedAt: now() };
  });
  activePanelId.value = activePage.value.panels[0]?.id || "";
}
function panelImageUrl(panel: ComicPanel) { return panel.imageAssetId ? assetUrls.value[panel.imageAssetId] : ""; }
function askAgent(prompt: string) { emit("askAgent", prompt); }
function generatePanelImage() {
  const panel = activePanel.value;
  const model = selectedImageModel.value;
  if (!panel || !model) { ElMessage.warning("请先选择图片模型"); return; }
  if (!panel.prompt.trim() && !panel.description.trim()) { ElMessage.warning("请先填写画面描述或生成提示词"); return; }
  emit("generatePanel", {
    panelId: panel.id,
    providerId: model.providerId,
    modelId: model.modelId,
    prompt: panel.prompt.trim() || undefined,
    negativePrompt: panel.negativePrompt.trim() || undefined,
    ratio: imageRatio.value || undefined,
    size: imageSize.value || undefined,
  });
}
function selectPanelCandidate(assetId: string) {
  if (!activePanel.value) return;
  activePanel.value.imageAssetId = assetId;
  activePanel.value.updatedAt = now();
  ElMessage.success("已设为当前画格图片");
}
function setPageThumbnail() {
  if (!activePage.value || !activePanel.value?.imageAssetId) return ElMessage.warning("请先为画格关联或生成图片");
  activePage.value.thumbnailAssetId = activePanel.value.imageAssetId;
  activePage.value.updatedAt = now();
  ElMessage.success("已设为当前页面缩略图");
}function bubbleJob(bubbleId: string) {
  return [...props.generationJobs].filter(job => job.kind === "comicVoice" && job.targetId === bubbleId).sort((left, right) => right.updatedAt - left.updatedAt)[0];
}
function bubbleGenerating(bubbleId: string) { return props.generatingBubbleIds.includes(bubbleId); }
function generateBubbleVoice(bubble: ComicBubble) {
  const model = selectedAudioModel.value;
  if (!model) { ElMessage.warning("请先选择音频模型"); return; }
  if (!bubble.text.trim()) { ElMessage.warning("请先填写画格文本"); return; }
  emit("generateVoice", {
    bubbleId: bubble.id,
    providerId: model.providerId,
    modelId: model.modelId,
    voice: voiceId.value || undefined,
    speed: voiceSpeed.value,
    language: voiceLanguage.value || undefined,
    format: voiceFormat.value || undefined,
  });
}
function generationStatusLabel(status: ProductionGenerationJob["status"]) {
  return ({ draft: "等待提交", queued: "等待中", generating: "生成中", completed: "已生成", failed: "生成失败", cancelled: "已取消", interrupted: "已中断", timeout: "已超时", confirmed: "已确认", rejected: "已拒绝" })[status];
}
function startPanelDrag(event: PointerEvent, panel: ComicPanel) {
  if (event.button !== 0 || (event.target as HTMLElement).closest(".panelResizeHandle")) return;
  activePanelId.value = panel.id;
  dragState.value = { panelId: panel.id, mode: "move", startX: event.clientX, startY: event.clientY, x: panel.x, y: panel.y, width: panel.width, height: panel.height };
  event.preventDefault();
  window.addEventListener("pointermove", movePanel);
  window.addEventListener("pointerup", finishPanelDrag, { once: true });
}
function startPanelResize(event: PointerEvent, panel: ComicPanel) {
  if (event.button !== 0) return;
  activePanelId.value = panel.id;
  dragState.value = { panelId: panel.id, mode: "resize", startX: event.clientX, startY: event.clientY, x: panel.x, y: panel.y, width: panel.width, height: panel.height };
  event.preventDefault();
  window.addEventListener("pointermove", movePanel);
  window.addEventListener("pointerup", finishPanelDrag, { once: true });
}
function movePanel(event: PointerEvent) {
  const state = dragState.value;
  const canvas = document.querySelector<HTMLElement>(".comicPageCanvas");
  const panel = activePage.value?.panels.find(item => item.id === state?.panelId);
  if (!state || !panel || !canvas) return;
  const rect = canvas.getBoundingClientRect();
  const dx = (event.clientX - state.startX) / rect.width;
  const dy = (event.clientY - state.startY) / rect.height;
  if (state.mode === "move") {
    panel.x = clamp(state.x + dx, 0, 1 - panel.width);
    panel.y = clamp(state.y + dy, 0, 1 - panel.height);
  } else {
    panel.width = clamp(state.width + dx, 0.08, 1 - panel.x);
    panel.height = clamp(state.height + dy, 0.08, 1 - panel.y);
  }
  panel.updatedAt = now();
}
function finishPanelDrag() {
  dragState.value = undefined;
  window.removeEventListener("pointermove", movePanel);
}
function clamp(value: number, min: number, max: number) { return Math.min(max, Math.max(min, value)); }
function addMotionItem(page: ComicPage, panel?: ComicPanel) {
  const time = now();
  const item: ComicMotionItem = { id: crypto.randomUUID(), pageId: page.id, ...(panel ? { panelId: panel.id } : {}), startMs: motionEnd.value, durationMs: 2500, effect: "zoomIn", transition: "fade", createdAt: time, updatedAt: time };
  draft.value.motionItems.push(item);
  selectedMotionId.value = item.id;
}
function addActivePageToTimeline() { if (activePage.value) addMotionItem(activePage.value, activePanel.value); }
function addAllPagesToTimeline() {
  for (const chapter of draft.value.chapters) for (const page of chapter.pages) if (!draft.value.motionItems.some(item => item.pageId === page.id)) addMotionItem(page, page.panels.find(panel => panel.imageAssetId));
}
function selectMotionItem(id: string) {
  selectedMotionId.value = id;
  selectedAudioId.value = "";
  selectedSubtitleId.value = "";
}
function selectAudioClip(id: string) {
  selectedAudioId.value = id;
  selectedMotionId.value = "";
  selectedSubtitleId.value = "";
  void loadWaveform();
}
function selectSubtitleClip(id: string) {
  selectedSubtitleId.value = id;
  selectedMotionId.value = "";
  selectedAudioId.value = "";
}
function audioClipsForTrack(track: string) {
  return sortedAudioClips.value.filter(item => item.track === track);
}
function trackLabel(track: string) {
  return ({ dialogue: "对白", music: "音乐", sfx: "音效" } as Record<string, string>)[track] || track;
}
function removeMotionItem(id: string) {
  draft.value.motionItems = draft.value.motionItems.filter(item => item.id !== id);
  selectedMotionId.value = draft.value.motionItems[0]?.id || "";
}
function addAudioClip() {
  const asset = audioAssets.value.find(item => item.id === audioAssetId.value);
  if (!asset) { ElMessage.warning("请选择音频资产"); return; }
  const time = now();
  const clip: ComicAudioClip = {
    id: crypto.randomUUID(), kind: audioKind.value, track: audioTrack.value.trim() || "dialogue",
    label: asset.name || asset.path.split(/[\\/]/).at(-1) || "音频片段", assetId: asset.id,
    startMs: Math.max(0, audioStartMs.value), durationMs: Math.max(100, audioDurationMs.value), offsetMs: 0,
    volume: 1, muted: false, fadeInMs: 0, fadeOutMs: 0, createdAt: time, updatedAt: time,
  };
  draft.value.audioClips.push(clip);
  selectedAudioId.value = clip.id;
  audioStartMs.value = clip.startMs + clip.durationMs;
}
function removeAudioClip(id: string) {
  draft.value.audioClips = draft.value.audioClips.filter(item => item.id !== id);
  selectedAudioId.value = draft.value.audioClips[0]?.id || "";
}
function addSubtitleClip() {
  const text = subtitleText.value.trim();
  if (!text) { ElMessage.warning("请输入字幕文本"); return; }
  const time = now();
  const clip: ComicSubtitleClip = {
    id: crypto.randomUUID(), text, style: subtitleStyle.value,
    startMs: Math.max(0, subtitleStartMs.value), durationMs: Math.max(100, subtitleDurationMs.value),
    createdAt: time, updatedAt: time,
  };
  draft.value.subtitleClips.push(clip);
  selectedSubtitleId.value = clip.id;
  selectedAudioId.value = "";
  selectedMotionId.value = "";
  subtitleText.value = "";
  subtitleStartMs.value = clip.startMs + clip.durationMs;
}
function removeSubtitleClip(id: string) {
  draft.value.subtitleClips = draft.value.subtitleClips.filter(item => item.id !== id);
  selectedSubtitleId.value = draft.value.subtitleClips[0]?.id || "";
}
function subtitleClipStyle(clip: ComicSubtitleClip) {
  return { left: `${clip.startMs / totalMotionDuration.value * 100}%`, width: `${Math.max(1.5, clip.durationMs / totalMotionDuration.value * 100)}%` };
}
function audioClipStyle(clip: ComicAudioClip) {
  return { left: `${clip.startMs / totalMotionDuration.value * 100}%`, width: `${Math.max(1.5, clip.durationMs / totalMotionDuration.value * 100)}%` };
}
function audioClipTitle(clip: ComicAudioClip) {
  const asset = props.assets.find(item => item.id === clip.assetId);
  return clip.label || asset?.name || asset?.path.split(/[\\/]/).at(-1) || "音频片段";
}
function audioAssetUrl(clip: ComicAudioClip) {
  return clip.assetId ? assetUrls.value[clip.assetId] : "";
}
async function loadWaveform() {
  await nextTick();
  const clip = selectedAudioClip.value;
  const canvas = waveformCanvasRef.value;
  waveformError.value = "";
  if (!clip?.assetId || !canvas) { waveformPeaks.value = []; waveformDurationMs.value = 0; drawWaveform(); return; }
  const cached = waveformCache.get(clip.assetId);
  if (cached) { waveformPeaks.value = cached.peaks; waveformDurationMs.value = cached.durationMs; drawWaveform(); return; }
  const url = assetUrls.value[clip.assetId];
  if (!url) { waveformError.value = "音频文件尚未加载"; drawWaveform(); return; }
  waveformLoading.value = true;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`读取音频失败（HTTP ${response.status}）`);
    const bytes = await response.arrayBuffer();
    waveformContext ??= new AudioContext();
    const decoded = await waveformContext.decodeAudioData(bytes.slice(0));
    const channel = decoded.getChannelData(0);
    const count = 240;
    const block = Math.max(1, Math.floor(channel.length / count));
    const peaks = Array.from({ length: count }, (_value, index) => {
      const start = index * block;
      const end = Math.min(channel.length, start + block);
      let peak = 0;
      for (let cursor = start; cursor < end; cursor += 1) peak = Math.max(peak, Math.abs(channel[cursor] || 0));
      return peak;
    });
    const durationMs = Math.max(1, Math.round(decoded.duration * 1000));
    waveformCache.set(clip.assetId, { peaks, durationMs });
    waveformPeaks.value = peaks;
    waveformDurationMs.value = durationMs;
    drawWaveform();
  } catch (cause) {
    waveformPeaks.value = [];
    waveformDurationMs.value = 0;
    waveformError.value = cause instanceof Error ? cause.message : "音频波形分析失败";
    drawWaveform();
  } finally {
    waveformLoading.value = false;
  }
}
function drawWaveform() {
  const canvas = waveformCanvasRef.value;
  if (!canvas) return;
  const ratio = window.devicePixelRatio || 1;
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const context = canvas.getContext("2d");
  if (!context) return;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#111114";
  context.fillRect(0, 0, width, height);
  if (!waveformPeaks.value.length) return;
  const middle = height / 2;
  const barWidth = width / waveformPeaks.value.length;
  for (let index = 0; index < waveformPeaks.value.length; index += 1) {
    const amplitude = Math.max(1, waveformPeaks.value[index]! * middle * 0.9);
    context.fillStyle = index / waveformPeaks.value.length < (selectedAudioClip.value?.offsetMs || 0) / waveformDurationMs.value ? "#45687e" : "#74bfe9";
    context.fillRect(index * barWidth, middle - amplitude, Math.max(1, barWidth - 1), amplitude * 2);
  }
  const markerX = Math.min(width, Math.max(0, (selectedAudioClip.value?.offsetMs || 0) / waveformDurationMs.value * width));
  context.strokeStyle = "#ffcc66";
  context.lineWidth = 1.5;
  context.beginPath();
  context.moveTo(markerX, 0);
  context.lineTo(markerX, height);
  context.stroke();
}
function seekWaveform(event: MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
  const clip = selectedAudioClip.value;
  const canvas = waveformCanvasRef.value;
  if (!clip || !canvas || !waveformDurationMs.value) return;
  const rect = canvas.getBoundingClientRect();
  const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1);
  clip.offsetMs = Math.round(ratio * waveformDurationMs.value);
  clip.updatedAt = now();
  drawWaveform();
}
function startMotionClock(startMs: number) {
  stopMotionClock();
  const startedAt = performance.now();
  motionPlayheadMs.value = startMs;
  motionClockTimer = setInterval(() => { motionPlayheadMs.value = startMs + performance.now() - startedAt; }, 100);
}
function stopMotionClock() {
  if (motionClockTimer) clearInterval(motionClockTimer);
  motionClockTimer = undefined;
}
function startReaderAudio() {
  stopReaderAudio();
  for (const clip of sortedAudioClips.value) {
    const url = audioAssetUrl(clip);
    if (!url) continue;
    const audio = new Audio(url);
    audio.preload = "auto";
    audio.currentTime = clip.offsetMs / 1000;
    const targetVolume = clip.muted ? 0 : clip.volume;
    audio.volume = 0;
    audioElements.push(audio);
    const playTimer = setTimeout(() => {
      void audio.play().then(() => {
        const startedAt = performance.now();
        const fadeIn = Math.min(clip.fadeInMs, clip.durationMs);
        const fadeOut = Math.min(clip.fadeOutMs, clip.durationMs);
        const volumeTimer = setInterval(() => {
          const elapsed = performance.now() - startedAt;
          let volume = targetVolume;
          if (fadeIn > 0 && elapsed < fadeIn) volume *= elapsed / fadeIn;
          const remaining = clip.durationMs - elapsed;
          if (fadeOut > 0 && remaining < fadeOut) volume *= Math.max(0, remaining / fadeOut);
          audio.volume = Math.min(1, Math.max(0, volume));
          if (elapsed >= clip.durationMs) {
            clearInterval(volumeTimer);
            audioIntervals.delete(volumeTimer);
            audio.pause();
          }
        }, 50);
        audioIntervals.add(volumeTimer);
      }).catch(() => { /* ACT: 浏览器阻止自动播放时保留静音预览，不阻断画面时间轴。 */ });
    }, clip.startMs);
    const stopTimer = setTimeout(() => audio.pause(), clip.startMs + clip.durationMs + 100);
    audioTimeouts.add(playTimer);
    audioTimeouts.add(stopTimer);
  }
}
function stopReaderAudio() {
  for (const timer of audioTimeouts) clearTimeout(timer);
  for (const interval of audioIntervals) clearInterval(interval);
  audioTimeouts.clear();
  audioIntervals.clear();
  for (const audio of audioElements) audio.pause();
  audioElements.length = 0;
}
function motionItemStyle(item: ComicMotionItem) {
  return { left: `${item.startMs / totalMotionDuration.value * 100}%`, width: `${Math.max(2, item.durationMs / totalMotionDuration.value * 100)}%` };
}
function motionItemTitle(item?: ComicMotionItem) {
  if (!item) return "动态漫画";
  const page = draft.value.chapters.flatMap(chapter => chapter.pages).find(candidate => candidate.id === item.pageId);
  const panel = page?.panels.find(candidate => candidate.id === item.panelId);
  return panel ? `画格 ${panel.number}` : page ? `第${page.number}页` : "动态漫画片段";
}
function formatMotionTime(value: number) { return `${(Math.max(0, value) / 1000).toFixed(1)}s`; }
function formatHistoryTime(value: number) { return new Date(value).toLocaleString("zh-CN", { hour12: false }); }
function historyActionLabel(action: string) {
  if (action === "manual:save") return "手动保存";
  if (action.startsWith("revision:restore:")) return `恢复到 R${action.split(":").at(-1)}`;
  if (action.startsWith("generation:")) return "生成任务更新";
  return action;
}
function openReader(mode: "scroll" | "page" | "animation") {
  readerChapterId.value = activeChapterId.value;
  readerPageIndex.value = Math.max(0, activeChapter.value?.pages.findIndex(page => page.id === activePageId.value) ?? 0);
  draft.value.readingMode = mode;
  readerOpen.value = true;
  if (mode === "animation") playMotion(); else stopMotion();
}
function closeReader() { stopMotion(); readerOpen.value = false; }
function setReadingMode(mode: ComicDocument["readingMode"]) {
  draft.value.readingMode = mode;
  if (mode === "animation") playMotion(); else stopMotion();
}
function stepReaderPage(delta: number) {
  readerPageIndex.value = clamp(readerPageIndex.value + delta, 0, Math.max(0, readerPages.value.length - 1));
}
function readerPagePanels(page: ComicPage) {
  const panelId = draft.value.readingMode === "animation" ? currentMotionItem.value?.panelId : undefined;
  return panelId ? page.panels.filter(panel => panel.id === panelId) : [...page.panels].sort((left, right) => left.number - right.number);
}
function playMotion() {
  stopMotion();
  if (!sortedMotionItems.value.length && !sortedAudioClips.value.length) return;
  motionIndex.value = 0;
  motionPlaying.value = true;
  startMotionClock(sortedMotionItems.value[0]?.startMs ?? 0);
  startReaderAudio();
  if (sortedMotionItems.value.length) scheduleMotionAdvance();
}
function scheduleMotionAdvance() {
  const item = currentMotionItem.value;
  if (!item) { stopMotion(); return; }
  motionTimer = setTimeout(() => {
    if (!motionPlaying.value) return;
    if (motionIndex.value >= sortedMotionItems.value.length - 1) { stopMotion(); return; }
    motionIndex.value += 1;
    startMotionClock(currentMotionItem.value?.startMs ?? 0);
    scheduleMotionAdvance();
  }, Math.max(300, item.durationMs));
}
function stopMotion() { motionPlaying.value = false; stopReaderAudio(); stopMotionClock(); motionPlayheadMs.value = 0; if (motionTimer) clearTimeout(motionTimer); motionTimer = undefined; }
function toggleMotionPlayback() { if (motionPlaying.value) { stopMotion(); return; } if (motionIndex.value >= sortedMotionItems.value.length) motionIndex.value = 0; motionPlaying.value = true; startMotionClock(currentMotionItem.value?.startMs ?? 0); startReaderAudio(); if (sortedMotionItems.value.length) scheduleMotionAdvance(); }
onMounted(() => { void loadWaveform(); });
onScopeDispose(() => { stopMotion(); void waveformContext?.close().catch(() => undefined); window.removeEventListener("pointermove", movePanel); });
async function exportComic() {
  const files = useWorkspaceFiles(props.directory);
  try {
    const safeName = props.projectName.normalize("NFKC").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").replace(/\s+/g, " ").trim() || "漫画项目";
    const timestamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+/, "").replace("T", "-");
    const exportRoot = `outputs/comic/${safeName}_${timestamp}`;
    await ensureDirectory(files, "outputs");
    await ensureDirectory(files, "outputs/comic");
    await ensureDirectory(files, exportRoot);
    await ensureDirectory(files, `${exportRoot}/assets`);
    const imagePaths: Record<string, string> = {};
    const usedNames = new Set<string>();
    for (const panel of draft.value.chapters.flatMap(chapter => chapter.pages.flatMap(page => page.panels))) {
      if (!panel.imageAssetId || imagePaths[panel.imageAssetId]) continue;
      const asset = props.assets.find(item => item.id === panel.imageAssetId && item.type === "image");
      if (!asset) continue;
      const baseName = asset.path.split(/[\\/]/).at(-1) || `${panel.imageAssetId}.png`;
      let targetName = baseName;
      let suffix = 2;
      while (usedNames.has(targetName)) {
        const dot = baseName.lastIndexOf(".");
        targetName = dot > 0 ? `${baseName.slice(0, dot)}_${suffix}${baseName.slice(dot)}` : `${baseName}_${suffix}`;
        suffix += 1;
      }
      usedNames.add(targetName);
      const targetPath = `${exportRoot}/assets/${targetName}`;
      try {
        await files.copy(asset.path, targetPath);
        imagePaths[asset.id] = `assets/${targetName}`;
      } catch { /* ACT: 单张缺失图片不阻断完整文本和时间轴导出，结果中保留缺失状态。 */ }
    }
    const audioPaths: Record<string, string> = {};
    for (const clip of draft.value.audioClips) {
      if (!clip.assetId || audioPaths[clip.assetId]) continue;
      const asset = props.assets.find(item => item.id === clip.assetId && item.type === "audio");
      if (!asset) continue;
      const baseName = asset.path.split(/[\\/]/).at(-1) || `${clip.assetId}.mp3`;
      let targetName = baseName;
      let suffix = 2;
      while (usedNames.has(targetName)) {
        const dot = baseName.lastIndexOf(".");
        targetName = dot > 0 ? `${baseName.slice(0, dot)}_${suffix}${baseName.slice(dot)}` : `${baseName}_${suffix}`;
        suffix += 1;
      }
      usedNames.add(targetName);
      const targetPath = `${exportRoot}/assets/${targetName}`;
      try {
        await files.copy(asset.path, targetPath);
        audioPaths[asset.id] = `assets/${targetName}`;
      } catch { /* ACT: 单个音频缺失不阻断阅读版导出，结果中保留缺失状态。 */ }
    }
    const data = {
      version: 1,
      title: props.projectName,
      styleName: props.styleName || "",
      readingMode: draft.value.readingMode,
      exportedAt: Date.now(),
      chapters: draft.value.chapters.map(chapter => ({
        ...chapter,
        pages: chapter.pages.map(page => ({
          ...page,
          panels: page.panels.map(panel => ({ ...panel, imagePath: panel.imageAssetId ? imagePaths[panel.imageAssetId] || "" : "" })),
        })),
      })),
      motionItems: draft.value.motionItems,
      audioClips: draft.value.audioClips.map(clip => ({ ...clip, audioPath: clip.assetId ? audioPaths[clip.assetId] || "" : "" })),
      subtitleClips: draft.value.subtitleClips,
    };
    await files.writeJson(`${exportRoot}/comic.json`, data);
    await files.write(`${exportRoot}/index.html`, buildReaderHtml(data));
    const missingImages = draft.value.chapters.flatMap(chapter => chapter.pages.flatMap(page => page.panels)).filter(panel => panel.imageAssetId && !imagePaths[panel.imageAssetId]).length;
    const missingAudio = draft.value.audioClips.filter(clip => clip.assetId && !audioPaths[clip.assetId]).length;
    ElMessage.success(missingImages || missingAudio ? `阅读版已导出，${missingImages} 张图片、${missingAudio} 个音频缺失` : "阅读版已导出");
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : "阅读版导出失败");
  }
}
async function exportComicArchive(format: ComicArchiveFormat) {
  const files = useWorkspaceFiles(props.directory);
  try {
    const safeName = props.projectName.normalize("NFKC").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").replace(/\s+/g, " ").trim() || "漫画项目";
    const timestamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+/, "").replace("T", "-");
    const exportRoot = `outputs/comic/${safeName}_${timestamp}`;
    await ensureDirectory(files, "outputs");
    await ensureDirectory(files, "outputs/comic");
    await ensureDirectory(files, exportRoot);
    const archive = await buildComicArchive({ comic: draft.value, projectName: props.projectName, styleName: props.styleName, assets: props.assets, readAsset: path => files.read(path), format });
    archive.files["index.html"] = new TextEncoder().encode(buildReaderHtml(archive.data));
    const target = `${exportRoot}/comic.${format}`;
    await files.write(target, packComicArchive(archive.files).buffer as ArrayBuffer);
    ElMessage.success(`${format === "epub" ? "EPUB" : "ZIP"} 已导出：${target}`);
  } catch (cause) {
    ElMessage.error(cause instanceof Error ? cause.message : `${format.toUpperCase()} 导出失败`);
  }
}
async function ensureDirectory(files: ReturnType<typeof useWorkspaceFiles>, path: string) {
  const parts = path.split("/").filter(Boolean);
  let current = "";
  for (const part of parts) {
    const parent = current;
    current = current ? `${current}/${part}` : part;
    const { entries } = await files.list(parent);
    if (entries.some(entry => entry.name === part && entry.type === "directory")) continue;
    await files.mkdir(current);
  }
}
function buildReaderHtml(data: unknown) {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,"><title>${escapeHtml(props.projectName)} · 漫画阅读版</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0d0d10;color:#f4f4f5;font:14px/1.6 "Microsoft YaHei",system-ui,sans-serif}header{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 20px;border-bottom:1px solid #29292f;background:#121215e8;backdrop-filter:blur(12px)}header strong{font-size:16px}header small{color:#898990}nav{display:flex;gap:6px}button{border:1px solid #303037;border-radius:7px;color:#ddd;background:#1c1c20;padding:7px 10px;font:inherit;cursor:pointer}button.active{color:#111;background:#f1f1f3}main{max-width:980px;margin:0 auto;padding:24px}.page{position:relative;margin:0 auto 22px;overflow:hidden;background:#f4f1e8;box-shadow:0 16px 45px #0008}.panel{position:absolute;overflow:hidden;border:2px solid #111;background:#fff}.panel img{width:100%;height:100%;object-fit:cover}.empty{display:grid;height:100%;place-items:center;color:#888}.bubble{position:absolute;padding:5px 8px;border:1px solid #111;border-radius:12px;background:#fff;color:#111;font-size:12px}.narration{border-radius:2px;background:#fffdf3}.sfx{border:0;background:transparent;color:#b52d2d;font-size:22px;font-style:italic;font-weight:800}.counter{color:#8d8d94;text-align:center;margin:14px}.motion-stage{position:relative;display:grid;min-height:70vh;place-items:center}.subtitle-overlay{position:absolute;left:8%;right:8%;bottom:8%;padding:8px 14px;border-radius:8px;background:#000a;color:#fff;text-align:center;font-size:18px;font-weight:650;line-height:1.45;text-shadow:0 2px 3px #000;pointer-events:none}.subtitle-overlay.narration{background:#171717b8;font-weight:500}.subtitle-overlay.sfx{color:#ffcf72;font-size:22px;font-style:italic}.zoomIn{animation:zoomIn var(--motionDuration,2.5s) ease both}.zoomOut{animation:zoomOut var(--motionDuration,2.5s) ease both}.panLeft{animation:panLeft var(--motionDuration,2.5s) ease both}.panRight{animation:panRight var(--motionDuration,2.5s) ease both}.transition-fade{animation:fade .35s ease both}.transition-slide{animation:slide .35s ease both}@keyframes fade{from{opacity:0}to{opacity:1}}@keyframes slide{from{opacity:0;transform:translateX(18px)}to{opacity:1;transform:translateX(0)}}@keyframes zoomIn{from{transform:scale(1)}to{transform:scale(1.08)}}@keyframes zoomOut{from{transform:scale(1.08)}to{transform:scale(1)}}@keyframes panLeft{from{transform:translateX(2%) scale(1.04)}to{transform:translateX(-2%) scale(1.04)}}@keyframes panRight{from{transform:translateX(-2%) scale(1.04)}to{transform:translateX(2%) scale(1.04)}}

</style></head>
<body><header><div><strong>${escapeHtml(props.projectName)}</strong><br><small>${escapeHtml(props.styleName || "SoloDrama 漫画阅读版")}</small></div><nav><button data-mode="scroll" class="active">滚动</button><button data-mode="page">翻页</button><button data-mode="animation">动态</button></nav></header><main id="reader"></main>${"<" + "script id=\"comicData\" type=\"application/json\">"}${json}${"<" + "/script>"}${"<" + "script>"}
const data=JSON.parse(document.getElementById('comicData').textContent);let mode='scroll',pageIndex=0,motionIndex=0,timer,audioPlayers=[],subtitleTimer,motionBase=0,motionStartedAt=0;const audioClips=[...(data.audioClips||[])].sort(function(a,b){return a.startMs-b.startMs});const subtitleClips=[...(data.subtitleClips||[])].sort(function(a,b){return a.startMs-b.startMs});
const pages=data.chapters.flatMap(chapter=>chapter.pages);const motion=[...data.motionItems].sort((a,b)=>a.startMs-b.startMs);
const reader=document.getElementById('reader');
function escapeHtml(value){return String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]))}
function bubbleHtml(bubble){return '<span class="bubble '+bubble.kind+'" style="left:'+(bubble.x*100)+'%;top:'+(bubble.y*100)+'%;width:'+(bubble.width*100)+'%">'+escapeHtml(bubble.text||'')+'</span>'}
function panelHtml(panel){var image=panel.imagePath?'<img src="'+escapeHtml(panel.imagePath)+'" alt="">':'<div class="empty">暂无图片</div>';return '<div class="panel" style="left:'+(panel.x*100)+'%;top:'+(panel.y*100)+'%;width:'+(panel.width*100)+'%;height:'+(panel.height*100)+'%">'+image+(panel.bubbles||[]).map(bubbleHtml).join('')+'</div>'}
function pageHtml(page,effect,duration,transition){return '<article class="page '+(effect||'')+' '+(transition?'transition-'+transition:'')+'" style="aspect-ratio:'+page.width+'/'+page.height+';--motionDuration:'+(duration||2500)+'ms">'+page.panels.map(panelHtml).join('')+'</article>'}
function stopAudio(){audioPlayers.forEach(function(item){if(item instanceof Audio)item.pause();else clearTimeout(item)});audioPlayers=[]}
function playAudio(){stopAudio();audioClips.forEach(function(clip){if(!clip.audioPath)return;var audio=new Audio(clip.audioPath);audio.currentTime=(clip.offsetMs||0)/1000;audio.volume=clip.muted?0:Math.min(1,Math.max(0,clip.volume||1));audioPlayers.push(audio);var playTimer=setTimeout(function(){audio.play().catch(function(){})},clip.startMs||0);var stopTimer=setTimeout(function(){audio.pause()},(clip.startMs||0)+(clip.durationMs||0)+100);audioPlayers.push(playTimer,stopTimer)})}
function stopSubtitleClock(){if(subtitleTimer)clearInterval(subtitleTimer);subtitleTimer=undefined}
function updateSubtitle(){var overlay=document.getElementById('subtitleOverlay');if(!overlay)return;var time=motionBase+(performance.now()-motionStartedAt);var clip=subtitleClips.find(function(item){return time>=item.startMs&&time<item.startMs+item.durationMs});overlay.textContent=clip?clip.text:'';overlay.className='subtitle-overlay '+(clip?clip.style:'')}
function startSubtitleClock(startMs){stopSubtitleClock();motionBase=startMs;motionStartedAt=performance.now();updateSubtitle();subtitleTimer=setInterval(updateSubtitle,100)}
function render(){clearTimeout(timer);if(mode!=='animation')stopSubtitleClock();if(mode==='scroll'){reader.innerHTML='<div class="counter">'+pages.length+' 页</div>'+pages.map(function(page){return pageHtml(page,'')}).join('')}else if(mode==='page'){var page=pages[Math.min(pageIndex,pages.length-1)];reader.innerHTML=page?pageHtml(page,''):'<div class="counter">暂无页面</div>'}else{var item=motion[Math.min(motionIndex,motion.length-1)];var page=item&&pages.find(function(candidate){return candidate.id===item.pageId});var panels=page&&item.panelId?page.panels.filter(function(panel){return panel.id===item.panelId}):page?page.panels:[];reader.innerHTML=page?'<div class="motion-stage">'+pageHtml(Object.assign({},page,{panels:panels}),item.effect,item.durationMs,item.transition)+'<div id="subtitleOverlay" class="subtitle-overlay"></div></div><div class="counter">'+(motionIndex+1)+'/'+motion.length+'</div>':'<div class="counter">暂无动态片段</div>';if(item){startSubtitleClock(item.startMs);if(motionIndex<motion.length-1)timer=setTimeout(function(){motionIndex++;render()},Math.max(300,item.durationMs));else timer=setTimeout(stopSubtitleClock,Math.max(300,item.durationMs))}}}
document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{mode=button.dataset.mode;pageIndex=0;motionIndex=0;if(mode==='animation')playAudio();else{stopAudio();stopSubtitleClock();}document.querySelectorAll('[data-mode]').forEach(item=>item.classList.toggle('active',item===button));render()}));document.addEventListener('keydown',event=>{if(mode==='page'&&event.key==='ArrowLeft'){pageIndex=Math.max(0,pageIndex-1);render()}if(mode==='page'&&event.key==='ArrowRight'){pageIndex=Math.min(pages.length-1,pageIndex+1);render()}});render();
${"<" + "/script>"}</body></html>`;
}
function escapeHtml(value: string) { return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!); }
</script>
<style scoped lang="scss">
.comicStudioEditor { display: grid; grid-template-columns: 238px minmax(0, 1fr); gap: 14px; min-height: 680px; margin-top: 22px; color: #e6e6ea; }
.chapterRail, .comicWorkspace { min-width: 0; border: 1px solid #25252a; border-radius: 12px; background: #141417; }
.chapterRail { display: flex; flex-direction: column; overflow: hidden; }.chapterRail > header { display: flex; align-items: center; justify-content: space-between; padding: 14px; border-bottom: 1px solid #25252a; }.chapterRail > header div { display: grid; gap: 4px; }.chapterRail > header span, .comicSectionHeader > div > span { color: #64b9e9; font-size: 9px; font-weight: 700; letter-spacing: .14em; }.chapterRail > header strong { font-size: 14px; }.chapterRail button { font: inherit; }.chapterRail > header button { display: grid; width: 28px; height: 28px; place-items: center; border: 1px solid #303037; border-radius: 7px; color: #ddd; background: #1d1d21; cursor: pointer; }.chapterItem { display: grid; width: 100%; gap: 3px; padding: 10px 12px; border: 0; border-bottom: 1px solid #1f1f24; color: #d7d7dc; background: transparent; text-align: left; cursor: pointer; }.chapterItem:hover, .chapterItem.active { background: #202025; }.chapterItem.active { box-shadow: inset 2px 0 #579ed0; }.chapterItem span { color: #6ebbe8; font-size: 9px; }.chapterItem strong { overflow: hidden; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }.chapterItem small, .emptyRail { color: #77777d; font-size: 9px; }.emptyRail { padding: 20px 14px; line-height: 1.7; }
.comicWorkspace { display: flex; min-height: 0; flex-direction: column; overflow: hidden; }.comicSectionHeader { display: flex; align-items: center; justify-content: space-between; gap: 14px; padding: 14px 16px; border-bottom: 1px solid #25252a; }.comicSectionHeader > div { display: grid; gap: 4px; }.comicSectionHeader h3 { margin: 0; font-size: 15px; }.comicHeaderActions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 5px; }.comicHeaderActions button, .pageToolbar button, .bubbleSection button, .addPanelButton, .motionInspector button { min-height: 28px; padding: 0 9px; border: 1px solid #303037; border-radius: 7px; color: #d4d4d9; background: #1e1e23; font: inherit; font-size: 10px; cursor: pointer; }.comicHeaderActions button:hover, .pageToolbar button:hover, .bubbleSection button:hover, .addPanelButton:hover { border-color: #464650; }.comicHeaderActions button.primary { border-color: #e7e7eb; color: #111; background: #f0f0f2; }.comicHeaderActions button:disabled, .generationControls button:disabled { opacity: .45; cursor: default; }
.chapterFields { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; padding: 14px 16px 0; }.comicStudioEditor label { display: grid; gap: 6px; color: #9b9ba1; font-size: 10px; }.comicStudioEditor input, .comicStudioEditor textarea, .comicStudioEditor select { width: 100%; padding: 9px 10px; border: 1px solid #303037; border-radius: 7px; outline: none; color: #e4e4e8; background: #111114; font: inherit; font-size: 11px; }.comicStudioEditor textarea { resize: vertical; line-height: 1.7; }.comicStudioEditor select[multiple] { min-height: 84px; }.comicStudioEditor input:focus, .comicStudioEditor textarea:focus, .comicStudioEditor select:focus { border-color: #579ed0; box-shadow: 0 0 0 2px #579ed022; }.scriptField { margin: 12px 16px 16px; }.scriptField textarea { min-height: 390px; font-size: 13px; line-height: 2; }.comicEmptyHint { display: flex; align-items: center; gap: 8px; margin: 0 16px 16px; padding: 12px; border: 1px dashed #303037; border-radius: 9px; color: #85858b; font-size: 11px; }.comicEmptyHint button { margin-left: auto; }
.pageToolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 16px 0; }.pageTabs, .layoutTools { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }.pageTabs button.active, .layoutTools button.active { color: #fff; border-color: #579ed0; background: #20303a; }.layoutTools > span { margin-right: 3px; color: #77777d; font-size: 9px; }.addPage { display: grid; width: 28px; place-items: center; padding: 0 !important; }
.pageEditor { display: grid; flex: 1; grid-template-columns: minmax(0, 1fr) 300px; gap: 14px; min-height: 0; padding: 14px 16px 16px; }.pagePreview { min-width: 0; padding: 20px; border: 1px solid #242429; border-radius: 12px; background: #101013; }.comicPageCanvas { position: relative; width: min(100%, 540px); margin: 0 auto; overflow: hidden; border: 1px solid #3a3a42; border-radius: 6px; background: #f3f3f5; box-shadow: 0 12px 34px #0008; touch-action: none; }.comicPanelCard { position: absolute; display: flex; min-width: 0; flex-direction: column; align-items: flex-start; justify-content: flex-end; gap: 3px; padding: 8px; overflow: hidden; border: 2px solid #111; border-radius: 2px; color: #111; background: linear-gradient(135deg, #d9e2e7, #f5f1e8); text-align: left; cursor: move; user-select: none; }.comicPanelCard:hover, .comicPanelCard.active { border-color: #579ed0; box-shadow: inset 0 0 0 2px #579ed0; }.comicPanelCard.dragging { opacity: .82; }.comicPanelCard img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; }.panelArtworkEmpty { position: relative; z-index: 1; display: grid; max-width: 100%; gap: 4px; pointer-events: none; }.panelArtworkEmpty strong { overflow: hidden; max-width: 100%; font-size: 10px; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }.panelArtworkEmpty small { color: #4e5c65; font-size: 8px; }.panelNumber { position: absolute; z-index: 2; top: 5px; left: 6px; padding: 2px 4px; border-radius: 4px; color: #fff; background: #0009; font-size: 9px; font-weight: 700; }.panelResizeHandle { position: absolute; z-index: 4; right: 2px; bottom: 2px; width: 14px; height: 14px; border-right: 3px solid #579ed0; border-bottom: 3px solid #579ed0; cursor: nwse-resize; }.canvasBubble, .readerBubble { position: absolute; z-index: 3; overflow: hidden; padding: 4px 6px; border: 1px solid #111; border-radius: 10px; color: #111; background: #fffffff0; font-size: 8px; line-height: 1.35; }.canvasBubble.narration, .readerBubble.narration { border-radius: 2px; background: #fffdf3; }.canvasBubble.sfx, .readerBubble.sfx { border: 0; color: #b52d2d; background: transparent; font-size: 13px; font-style: italic; font-weight: 800; }.emptyPage { position: absolute; inset: 0; display: grid; place-items: center; align-content: center; gap: 5px; color: #6d6d73; }.emptyPage strong { color: #33333a; }.emptyPage button { color: #eee; background: #222; }
.panelInspector { display: flex; min-width: 0; flex-direction: column; gap: 10px; padding: 12px; overflow: auto; border: 1px solid #242429; border-radius: 12px; background: #151518; }.panelInspector > header { display: flex; align-items: center; justify-content: space-between; padding-bottom: 9px; border-bottom: 1px solid #29292f; }.panelInspector > header div { display: grid; gap: 3px; }.panelInspector > header span { color: #64b9e9; font-size: 8px; }.panelInspector > header strong { font-size: 12px; }.panelInspector > header button { display: grid; width: 26px; height: 26px; place-items: center; padding: 0; border: 0; color: #ff8d8d; background: transparent; cursor: pointer; }.panelImagePanel { display: grid; gap: 7px; padding-bottom: 10px; border-bottom: 1px solid #29292f; }.panelImagePanel > img, .panelImagePlaceholder { width: 100%; max-height: 180px; object-fit: contain; border: 1px solid #2d2d34; border-radius: 8px; background: #0f0f12; }.panelImagePlaceholder { display: grid; min-height: 110px; place-items: center; align-content: center; gap: 6px; color: #77777e; font-size: 9px; }.generationControls { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px; }.generationControls button { min-height: 30px; padding: 0 9px; border: 1px solid #579ed0; border-radius: 7px; color: #dff3ff; background: #20303a; font: inherit; font-size: 10px; cursor: pointer; }.generationOptions { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; }.generationStatus { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 6px; padding: 7px; border-radius: 7px; color: #9bcbe9; background: #1b252c; font-size: 9px; }.generationStatus.completed { color: #81d9a9; background: #19271f; }.generationStatus.failed, .generationStatus.rejected { color: #ff9a9a; background: #2d1c1c; }.generationStatus small { overflow: hidden; color: inherit; opacity: .75; text-overflow: ellipsis; white-space: nowrap; }.generationStatus button { min-height: 22px; padding: 0 6px; border: 1px solid #713c3c; border-radius: 5px; color: #ffb2b2; background: transparent; font: inherit; font-size: 8px; cursor: pointer; }.bubbleSection { display: grid; gap: 7px; padding-top: 10px; border-top: 1px solid #29292f; }.bubbleSection > header { display: flex; align-items: flex-start; justify-content: space-between; gap: 6px; }.bubbleSection > header div { display: flex; gap: 3px; }.bubbleSection > header button { min-height: 23px; padding: 0 5px; font-size: 9px; }.voiceControls { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) 68px 82px; gap: 4px; padding: 7px; border: 1px solid #29292f; border-radius: 7px; background: #111114; }.voiceControls select, .voiceControls input { min-width: 0; padding: 5px; font-size: 9px; }.bubbleItem { display: grid; grid-template-columns: 62px minmax(0, 1fr) auto 24px; gap: 4px; align-items: start; }.voiceButton { min-height: 29px; padding: 0 6px !important; border: 1px solid #3e5970 !important; border-radius: 5px !important; color: #cfe7f6 !important; background: #1d2b36 !important; font: inherit; font-size: 8px !important; cursor: pointer; }.voiceButton:disabled { opacity: .4; cursor: default; }.bubbleItem select, .bubbleItem textarea { min-height: 29px; padding: 5px; }.bubbleItem > button:last-child { display: grid; width: 24px; height: 29px; place-items: center; padding: 0; color: #ff8d8d; background: transparent; }.emptyBubble { padding: 8px; border: 1px dashed #303037; border-radius: 6px; }.addPanelButton { display: flex; align-items: center; justify-content: center; gap: 5px; margin-top: auto; }.emptyInspector { padding: 40px 10px; text-align: center; }.largeComicEmpty { display: grid; min-height: 460px; place-items: center; align-content: center; gap: 7px; }.largeComicEmpty strong { color: #dedee2; font-size: 14px; }.largeComicEmpty span { max-width: 320px; color: #85858b; }.largeComicEmpty button { margin-top: 5px; }
.motionLayout { display: grid; flex: 1; grid-template-columns: minmax(0, 1fr) 280px; gap: 14px; padding: 16px; }.motionStage { min-width: 0; padding: 14px; border: 1px solid #242429; border-radius: 12px; background: #101013; }.motionToolbar { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; color: #d7d7dc; font-size: 11px; }.motionToolbar small { color: #77777e; font-size: 9px; }.motionTrack { position: relative; min-height: 260px; overflow: hidden; border: 1px solid #2a2a31; border-radius: 9px; background: repeating-linear-gradient(90deg, #151519 0 79px, #1a1a1f 79px 80px); }.motionClip { position: absolute; top: 12px; display: grid; min-width: 54px; align-content: center; gap: 3px; overflow: hidden; padding: 8px; border: 1px solid #4c6680; border-radius: 7px; color: #dcecf8; background: linear-gradient(135deg, #253849, #1d2832); text-align: left; cursor: pointer; }.motionClip.active { border-color: #70c4f3; box-shadow: 0 0 0 2px #70c4f355; }.motionClip strong, .motionClip small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.motionClip strong { font-size: 10px; }.motionClip small { color: #9eb6c7; font-size: 8px; }.motionEmpty { position: absolute; inset: 0; display: grid; place-items: center; align-content: center; gap: 6px; color: #7c7c83; text-align: center; }.motionEmpty strong { color: #d6d6da; font-size: 12px; }.motionInspector { display: flex; flex-direction: column; gap: 10px; padding: 13px; border: 1px solid #242429; border-radius: 12px; background: #151518; }.motionInspector header { display: grid; gap: 4px; padding-bottom: 9px; border-bottom: 1px solid #29292f; }.motionInspector header span { color: #64b9e9; font-size: 8px; }.motionInspector header strong { font-size: 12px; }.dangerButton { display: flex; align-items: center; justify-content: center; gap: 5px; color: #ff9a9a !important; border-color: #5c3030 !important; background: #271b1b !important; }.motionInspectorEmpty { padding: 40px 10px; color: #77777e; font-size: 10px; line-height: 1.7; text-align: center; }
.audioEditor { margin-top: 14px; padding-top: 14px; border-top: 1px solid #29292f; }.audioEditor > header { display: flex; align-items: center; justify-content: space-between; gap: 10px; }.audioEditor > header div { display: grid; gap: 3px; }.audioEditor > header strong { font-size: 11px; }.audioEditor > header small, .audioEditor > header > span { color: #77777e; font-size: 9px; }.audioComposer { display: grid; grid-template-columns: minmax(150px, 1.6fr) 90px minmax(90px, .8fr) 100px 100px auto; gap: 5px; margin-top: 9px; }.audioComposer select, .audioComposer input { min-width: 0; padding: 7px 8px; border: 1px solid #303037; border-radius: 6px; color: #ddd; background: #111114; font: inherit; font-size: 9px; }.audioComposer button { min-height: 30px; padding: 0 9px; border: 1px solid #579ed0; border-radius: 6px; color: #dff3ff; background: #20303a; font: inherit; font-size: 9px; cursor: pointer; }.audioComposer button:disabled { opacity: .45; cursor: default; }.audioLanes { display: grid; gap: 5px; margin-top: 10px; }.audioLane { display: grid; grid-template-columns: 52px minmax(0, 1fr); gap: 7px; min-height: 42px; align-items: stretch; }.audioLane > span { display: grid; place-items: center; border-radius: 6px; color: #85858b; background: #18181c; font-size: 9px; }.audioLaneTrack { position: relative; min-height: 42px; overflow: hidden; border: 1px solid #29292f; border-radius: 6px; background: repeating-linear-gradient(90deg, #151519 0 79px, #1a1a1f 79px 80px); }.audioClip { position: absolute; top: 4px; bottom: 4px; display: grid; grid-template-columns: 13px minmax(0, 1fr); align-items: center; gap: 3px 5px; min-width: 44px; overflow: hidden; padding: 4px 6px; border: 1px solid #3d5970; border-radius: 5px; color: #cfe6f5; background: #1d2b36; text-align: left; cursor: pointer; }.audioClip.music { border-color: #4e4b76; color: #ddd7ff; background: #292541; }.audioClip.sfx { border-color: #68532b; color: #ffe2a8; background: #332b1b; }.audioClip.active { border-color: #70c4f3; box-shadow: 0 0 0 2px #70c4f355; }.audioClip.muted { opacity: .45; }.audioClip strong, .audioClip small { overflow: hidden; grid-column: 2; text-overflow: ellipsis; white-space: nowrap; }.audioClip strong { font-size: 9px; }.audioClip small { color: inherit; opacity: .65; font-size: 7px; }.audioEmpty { padding: 12px; border: 1px dashed #303037; border-radius: 7px; color: #77777e; font-size: 9px; text-align: center; }.inlineCheck { display: flex !important; grid-template-columns: auto 1fr; align-items: center; gap: 7px !important; }.inlineCheck input { width: 14px; height: 14px; }.fadeFields { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }.historyOverlay { position: fixed; z-index: 4100; inset: 0; display: grid; place-items: center; padding: 18px; background: #000c; backdrop-filter: blur(5px); }.historyDialog { display: flex; width: min(680px, 94vw); max-height: min(760px, 90dvh); flex-direction: column; overflow: hidden; border: 1px solid #2d2d34; border-radius: 14px; color: #f1f1f4; background: #111114; box-shadow: 0 30px 90px #000b; }.historyDialog > header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 16px; border-bottom: 1px solid #29292f; }.historyDialog > header div { display: grid; gap: 4px; }.historyDialog > header span { color: #64b9e9; font-size: 8px; letter-spacing: .14em; }.historyDialog > header strong { font-size: 16px; }.historyDialog > header small { color: #818188; font-size: 10px; }.historyDialog > header button { display: grid; width: 30px; height: 30px; place-items: center; border: 0; border-radius: 7px; color: #aaa; background: transparent; cursor: pointer; }.historyList { display: grid; gap: 7px; overflow: auto; padding: 14px 16px 20px; }.historyItem { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 12px; border: 1px solid #29292f; border-radius: 9px; background: #17171b; }.historyItem > div { display: grid; gap: 3px; }.historyItem span { color: #64b9e9; font-size: 8px; }.historyItem strong { font-size: 11px; }.historyItem small { color: #77777e; font-size: 9px; }.historyItem button { min-height: 28px; padding: 0 9px; border: 1px solid #3e4d5b; border-radius: 6px; color: #d7eaf6; background: #1d2932; font: inherit; font-size: 9px; cursor: pointer; }.historyItem button:disabled { opacity: .35; cursor: default; }.historyEmpty { padding: 40px 16px; color: #77777e; font-size: 10px; text-align: center; }
.subtitleEditor { margin-top: 14px; padding-top: 14px; border-top: 1px solid #29292f; }.subtitleEditor > header { display: flex; align-items: center; justify-content: space-between; gap: 10px; }.subtitleEditor > header div { display: grid; gap: 3px; }.subtitleEditor > header strong { font-size: 11px; }.subtitleEditor > header small, .subtitleEditor > header > span { color: #77777e; font-size: 9px; }.subtitleComposer { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 9px; }.subtitleComposer textarea { flex: 1 1 100%; min-height: 52px; padding: 7px 8px; border: 1px solid #303037; border-radius: 6px; color: #ddd; background: #111114; font: inherit; font-size: 9px; }.subtitleComposer select, .subtitleComposer input { min-width: 72px; flex: 1 1 90px; padding: 7px 8px; border: 1px solid #303037; border-radius: 6px; color: #ddd; background: #111114; font: inherit; font-size: 9px; }.subtitleComposer button { min-height: 30px; flex: 0 0 auto; padding: 0 9px; border: 1px solid #579ed0; border-radius: 6px; color: #dff3ff; background: #20303a; font: inherit; font-size: 9px; cursor: pointer; }.subtitleTrack { position: relative; min-height: 58px; margin-top: 9px; overflow: hidden; border: 1px solid #29292f; border-radius: 6px; background: repeating-linear-gradient(90deg, #151519 0 79px, #1a1a1f 79px 80px); }.subtitleClip { position: absolute; top: 6px; bottom: 6px; display: grid; min-width: 44px; align-content: center; gap: 3px; overflow: hidden; padding: 5px 7px; border: 1px solid #52647a; border-radius: 5px; color: #e3edf5; background: #263440; text-align: left; cursor: pointer; }.subtitleClip.narration { border-color: #6b5a3d; color: #f1dfb5; background: #342e21; }.subtitleClip.sfx { border-color: #704449; color: #ffd2d4; background: #382326; }.subtitleClip.active { border-color: #70c4f3; box-shadow: 0 0 0 2px #70c4f355; }.subtitleClip strong, .subtitleClip small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }.subtitleClip strong { font-size: 9px; }.subtitleClip small { color: inherit; opacity: .65; font-size: 7px; }.subtitleEmpty { position: absolute; inset: 0; display: grid; place-items: center; color: #77777e; font-size: 9px; }.waveformPanel { display: grid; gap: 5px; padding: 7px; border: 1px solid #29292f; border-radius: 7px; background: #111114; }.waveformPanel > div { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: #a9a9b0; font-size: 9px; }.waveformPanel small { color: #77777e; font-size: 8px; }.waveformPanel button { min-height: 22px; padding: 0 6px; border: 1px solid #303037; border-radius: 5px; color: #bfc0c5; background: #1b1b1f; font: inherit; font-size: 8px; cursor: pointer; }.waveformCanvas { width: 100%; height: 78px; border-radius: 5px; cursor: crosshair; }.readerSubtitle { position: absolute; z-index: 8; left: 10%; right: 10%; bottom: 64px; padding: 8px 14px; border-radius: 8px; color: #fff; background: #000000a8; font-size: 18px; font-weight: 650; line-height: 1.45; text-align: center; text-shadow: 0 2px 3px #000; pointer-events: none; }.readerSubtitle.narration { background: #171717b8; font-weight: 500; }.readerSubtitle.sfx { color: #ffcf72; font-size: 22px; font-style: italic; }
.readerOverlay { position: fixed; z-index: 4000; inset: 0; display: grid; place-items: center; padding: 18px; background: #000c; backdrop-filter: blur(5px); }.readerDialog { position: relative; display: flex; width: min(1040px, 96vw); height: min(900px, 94dvh); flex-direction: column; overflow: hidden; border: 1px solid #2d2d34; border-radius: 16px; color: #f1f1f4; background: #101013; box-shadow: 0 30px 90px #000b; }.readerHeader { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: 14px; padding: 14px 16px; border-bottom: 1px solid #29292f; background: #141418; }.readerHeader > div:first-child { display: grid; gap: 3px; }.readerHeader span { color: #64b9e9; font-size: 8px; letter-spacing: .14em; }.readerHeader strong { font-size: 14px; }.readerHeader small { color: #818188; font-size: 9px; }.readerHeaderActions { display: flex; align-items: center; gap: 4px; }.readerHeaderActions select { max-width: 210px; padding: 7px 8px; border: 1px solid #303037; border-radius: 7px; color: #ddd; background: #1b1b1f; font: inherit; font-size: 10px; }.readerHeaderActions button { min-height: 29px; padding: 0 9px; border: 1px solid #303037; border-radius: 7px; color: #bbb; background: #1b1b1f; font: inherit; font-size: 10px; cursor: pointer; }.readerHeaderActions button.active { color: #111; background: #eee; }.readerHeaderActions button:last-child { display: grid; width: 30px; place-items: center; padding: 0; }.readerStage { min-height: 0; flex: 1; overflow: auto; padding: 24px; background: #0b0b0d; }.readerStage.mode-page, .readerStage.mode-animation { display: grid; place-items: center; }.readerPage { position: relative; width: min(100%, 560px); overflow: hidden; border-radius: 5px; background: #f5f2e9; box-shadow: 0 18px 48px #0009; }.readerStage.mode-scroll .readerPage { margin: 0 auto 24px; }.readerPageCanvas { position: absolute; inset: 0; transform-origin: center; }.readerPanel { position: absolute; overflow: hidden; border: 2px solid #111; background: #fff; }.readerPanel img { width: 100%; height: 100%; object-fit: cover; }.readerPanelEmpty { display: grid; height: 100%; place-items: center; color: #999; font-size: 28px; }.readerBubble { font-size: 11px; }.readerBubble.sfx { font-size: 22px; }.readerEmpty { color: #77777e; font-size: 12px; }.readerFooter { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 16px; border-top: 1px solid #29292f; background: #141418; }.readerFooter > div:first-child { display: grid; gap: 2px; }.readerFooter span { color: #d8d8dc; font-size: 10px; }.readerFooter small { color: #77777e; font-size: 9px; }.readerNav { display: flex; gap: 5px; }.readerNav button { display: grid; width: 32px; height: 32px; place-items: center; border: 1px solid #303037; border-radius: 7px; color: #ddd; background: #1d1d21; cursor: pointer; }.motion-zoomIn .readerPageCanvas { animation: readerZoomIn var(--motionDuration, 2.5s) ease both; }.motion-zoomOut .readerPageCanvas { animation: readerZoomOut var(--motionDuration, 2.5s) ease both; }.motion-panLeft .readerPageCanvas { animation: readerPanLeft var(--motionDuration, 2.5s) ease both; }.motion-panRight .readerPageCanvas { animation: readerPanRight var(--motionDuration, 2.5s) ease both; }.transition-fade { animation: readerFade .35s ease both; }.transition-slide { animation: readerSlide .35s ease both; } @keyframes readerFade { from { opacity: 0; } to { opacity: 1; } } @keyframes readerSlide { from { opacity: 0; transform: translateX(18px); } to { opacity: 1; transform: translateX(0); } }
@keyframes readerZoomIn { from { transform: scale(1); } to { transform: scale(1.08); } } @keyframes readerZoomOut { from { transform: scale(1.08); } to { transform: scale(1); } } @keyframes readerPanLeft { from { transform: translateX(2%) scale(1.04); } to { transform: translateX(-2%) scale(1.04); } } @keyframes readerPanRight { from { transform: translateX(-2%) scale(1.04); } to { transform: translateX(2%) scale(1.04); } }
@media (max-width: 980px) { .comicStudioEditor { grid-template-columns: 1fr; }.chapterRail { max-height: 220px; overflow: auto; }.pageEditor, .motionLayout { grid-template-columns: 1fr; }.panelInspector { max-height: none; }.chapterFields { grid-template-columns: 1fr; }.readerHeader { align-items: flex-start; flex-direction: column; }.readerHeaderActions { flex-wrap: wrap; } }
@media (max-width: 620px) { .comicSectionHeader { align-items: flex-start; flex-direction: column; }.comicHeaderActions { justify-content: flex-start; }.pageToolbar { align-items: flex-start; flex-direction: column; }.pagePreview { padding: 10px; }.readerOverlay { padding: 0; }.readerDialog { width: 100vw; height: 100dvh; border: 0; border-radius: 0; }.readerStage { padding: 12px; } }

.panelCandidates { display: grid; gap: 6px; padding: 8px 0; border-top: 1px solid #29292f; }.panelCandidates > header { display: flex; align-items: center; justify-content: space-between; }.panelCandidates > header strong { font-size: 10px; }.panelCandidates > header span { color: #77777e; font-size: 8px; }.panelCandidateGrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; }.panelCandidateGrid button { display: grid; gap: 3px; padding: 3px; border: 1px solid #2d2d34; border-radius: 6px; color: #aaa; background: #111114; text-align: left; cursor: pointer; }.panelCandidateGrid button.active { border-color: #579ed0; background: #1d2b36; }.panelCandidateGrid img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 4px; }.panelCandidateGrid span, .panelCandidateGrid small { overflow: hidden; padding: 0 2px; font-size: 8px; text-overflow: ellipsis; white-space: nowrap; }.panelCandidateGrid small { color: #77777e; }.thumbnailButton { min-height: 26px; border: 1px solid #3e5970; border-radius: 6px; color: #cfe7f6; background: #1d2b36; font: inherit; font-size: 9px; cursor: pointer; }.thumbnailButton:disabled { opacity: .4; cursor: default; }

.comicStudioEditor { color: var(--studio-text); }
.chapterRail, .comicWorkspace, .panelInspector, .motionInspector { border-color: var(--studio-border); background: var(--studio-surface); }
.chapterRail > header span, .comicSectionHeader > div > span, .panelInspector > header span, .motionInspector header span, .historyDialog > header span, .historyItem span, .readerHeader span { color: var(--el-color-primary); }
.chapterRail > header button, .comicHeaderActions button, .pageToolbar button, .bubbleSection button, .addPanelButton, .motionInspector button { border-color: var(--studio-border); color: var(--studio-text-soft); background: var(--studio-surface); }
.chapterRail > header button:hover, .comicHeaderActions button:hover, .pageToolbar button:hover, .bubbleSection button:hover, .addPanelButton:hover { border-color: var(--el-color-primary); color: var(--el-color-primary); background: var(--studio-primary-soft); }
.chapterItem { color: var(--studio-text-soft); }
.chapterItem:hover, .chapterItem.active { color: var(--studio-text); background: var(--studio-surface-soft); }
.chapterItem.active { box-shadow: inset 2px 0 var(--el-color-primary); }
.chapterItem span { color: var(--el-color-primary); }
.chapterItem small, .emptyRail, .comicStudioEditor label, .largeComicEmpty span, .motionToolbar small, .motionEmpty, .audioEditor > header small, .audioEditor > header > span, .subtitleEditor > header small, .subtitleEditor > header > span, .waveformPanel small, .readerHeader small, .readerFooter small, .panelCandidates > header span, .panelCandidateGrid small, .historyDialog > header small { color: var(--studio-text-muted); }
.comicHeaderActions button.primary { border-color: var(--el-color-primary); color: #fff; background: var(--el-color-primary); }
.comicStudioEditor input, .comicStudioEditor textarea, .comicStudioEditor select, .audioComposer select, .audioComposer input, .subtitleComposer textarea, .subtitleComposer select, .subtitleComposer input, .readerHeaderActions select, .readerHeaderActions button, .readerNav button { border-color: var(--studio-border); color: var(--studio-text); background: var(--studio-surface); }
.comicStudioEditor input:focus, .comicStudioEditor textarea:focus, .comicStudioEditor select:focus { border-color: var(--el-color-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--el-color-primary) 14%, transparent); }
.comicEmptyHint, .emptyBubble, .audioEmpty, .subtitleEmpty { border-color: var(--studio-border); color: var(--studio-text-muted); background: var(--studio-surface-soft); }
.pageTabs button.active, .layoutTools button.active { border-color: var(--el-color-primary); color: var(--el-color-primary); background: var(--studio-primary-soft); }
.layoutTools > span, .panelImagePlaceholder, .emptyPage, .motionInspectorEmpty, .historyEmpty, .readerEmpty { color: var(--studio-text-muted); }
.pagePreview { border-color: var(--studio-border); background: var(--studio-surface-soft); }
.comicPageCanvas { border-color: var(--studio-border); background: #f3f3f5; box-shadow: 0 12px 34px rgb(31 43 64 / 16%); }
.emptyPage strong, .largeComicEmpty strong, .motionEmpty strong { color: var(--studio-text); }
.emptyPage button { color: var(--studio-text-soft); background: var(--studio-surface-muted); }
.panelInspector > header button, .bubbleItem > button:last-child, .dangerButton { color: var(--studio-danger) !important; }
.panelImagePanel > img, .panelImagePlaceholder { border-color: var(--studio-border); background: var(--studio-surface-soft); }
.generationControls button, .audioComposer button, .subtitleComposer button, .thumbnailButton { border-color: color-mix(in srgb, var(--el-color-primary) 36%, var(--studio-border)); color: var(--el-color-primary); background: var(--studio-primary-soft); }
.generationStatus { color: #356f9e; background: #e8f2fa; }
.generationStatus.completed { color: var(--studio-success); background: var(--el-color-success-light-9); }
.generationStatus.failed, .generationStatus.rejected { color: var(--studio-danger); background: var(--el-color-danger-light-9); }
.generationStatus button { border-color: var(--el-color-danger-light-5); color: var(--studio-danger); background: transparent; }
.voiceControls, .waveformPanel { border-color: var(--studio-border); background: var(--studio-surface-soft); }
.voiceButton { border-color: var(--el-color-primary-light-5) !important; color: var(--el-color-primary) !important; background: var(--studio-primary-soft) !important; }
.panelCandidates { border-color: var(--studio-border); }
.panelCandidateGrid button { border-color: var(--studio-border); color: var(--studio-text-soft); background: var(--studio-surface-soft); }
.panelCandidateGrid button.active { border-color: var(--el-color-primary); background: var(--studio-primary-soft); }

.motionStage { border-color: var(--studio-border); background: var(--studio-surface-soft); }
.motionToolbar { color: var(--studio-text-soft); }
.motionTrack, .audioLaneTrack, .subtitleTrack { border-color: var(--studio-border); background: repeating-linear-gradient(90deg, var(--studio-surface-soft) 0 79px, var(--studio-surface-muted) 79px 80px); }
.motionClip, .audioClip, .subtitleClip { border-color: var(--el-color-primary-light-5); color: var(--studio-text); background: var(--studio-primary-soft); }
.motionClip.active, .audioClip.active, .subtitleClip.active { border-color: var(--el-color-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--el-color-primary) 28%, transparent); }
.audioClip.music { border-color: #c2bdeb; color: #494078; background: #f0eeff; }
.audioClip.sfx { border-color: #dfc48e; color: #70521c; background: #fbf2df; }
.subtitleClip.narration { border-color: #dfc48e; color: #70521c; background: #fbf2df; }
.subtitleClip.sfx { border-color: #e1a8ad; color: #7e3037; background: #fcecec; }
.audioLane > span { color: var(--studio-text-muted); background: var(--studio-surface-soft); }
.historyOverlay, .readerOverlay { background: rgb(22 28 39 / 42%); }
.historyDialog, .readerDialog { border-color: var(--studio-border); color: var(--studio-text); background: var(--studio-surface); box-shadow: 0 30px 90px rgb(31 43 64 / 22%); }
.historyDialog > header button { color: var(--studio-text-soft); }
.historyItem { border-color: var(--studio-border); background: var(--studio-surface-soft); }
.historyItem button { border-color: var(--el-color-primary-light-5); color: var(--el-color-primary); background: var(--studio-primary-soft); }
.readerHeader, .readerFooter { border-color: var(--studio-border-soft); background: var(--studio-surface); }
.readerHeaderActions button.active { color: #fff; background: var(--el-color-primary); }
.readerStage { background: var(--studio-bg); }
.readerFooter span { color: var(--studio-text-soft); }
.readerPage { background: #f5f2e9; box-shadow: 0 18px 48px rgb(31 43 64 / 18%); }
.readerPanel { border-color: #111; background: #fff; }

/* 第三轮审核修复：删除类危险按钮保持浅色背景，不出现深色块。 */
.dangerButton { border-color: color-mix(in srgb, var(--studio-danger) 35%, var(--studio-border)) !important; background: var(--el-color-danger-light-9) !important; }
</style>
