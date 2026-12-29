<template>
  <section class="cloudCompute" aria-label="ComfyUI 连接中心">
    <header class="hero">
      <div>
        <span class="eyebrow">UNIFIED COMFYUI RUNTIME</span>
        <h3>ComfyUI 连接中心</h3>
        <p>直接选择已保存工作流生成图片、视频或音频。SoloDrama 会在提交时静默探测实例并自动选择可用节点，不需要用户先手动测试连接。本地、局域网和云端共用同一流程。</p>
      </div>
      <div class="heroActions">
        <el-button :icon="IconPlugConnected" :loading="connectingLocal" @click="connectLocal">连接本地 ComfyUI</el-button>
        <el-button type="primary" :icon="IconUpload" @click="activeTab = 'workflows'; openWorkflowImport()">导入工作流</el-button>
        <el-button :icon="IconPlus" @click="openInstance()">连接实例（可选）</el-button>
      </div>
    </header>

    <div class="flowSteps" aria-label="ComfyUI 接入步骤">
      <button type="button" class="flowStep" :data-active="activeTab === 'instances'" @click="activeTab = 'instances'">
        <span class="stepNumber">01</span><span><strong>高级诊断（可选）</strong><small>手动排查地址、鉴权、节点、队列和 WebSocket</small></span>
      </button>
      <span class="flowLine" />
      <button type="button" class="flowStep" :data-active="activeTab === 'workflows'" @click="activeTab = 'workflows'">
        <span class="stepNumber">02</span><span><strong>工作流运行</strong><small>提交时自动静默探测，直接运行已保存 API 工作流</small></span>
      </button>
    </div>

    <el-tabs v-model="activeTab" class="hubTabs" @tabChange="onTabChange">
      <el-tab-pane label="1. 高级诊断（可选）" name="instances">
        <div class="toolbar">
          <el-text type="info">{{ instances.length }} 个实例 · {{ onlineCount }} 个在线</el-text>
          <el-button :icon="IconRefresh" :loading="loadingInstances" @click="loadInstances">刷新</el-button>
        </div>
        <div class="instanceGrid">
          <article v-for="item in instances" :key="item.id" class="instanceCard" :class="{ disabled: !item.enabled }">
            <div class="cardTop">
              <div class="instanceIdentity">
                <span class="instanceIcon"><icon-cloud :size="20" /></span>
                <div><strong>{{ item.name }}</strong><small>{{ item.platformLabel }}{{ item.group ? ` · ${item.group}` : '' }}</small></div>
              </div>
              <el-tag v-if="item.enabled" type="success" effect="dark">当前通道</el-tag>
              <el-tag v-if="defaultInstanceId === item.id" type="primary" effect="plain">默认实例</el-tag>
              <el-tag :type="healthType(item)" effect="plain">{{ healthLabel(item) }}</el-tag>
            </div>
            <code class="endpoint">{{ item.endpoint }}</code>
            <div class="metaRow">
              <span>{{ item.favorite ? '已收藏' : '普通实例' }}</span>
              <span>优先级 {{ item.priority }}</span>
              <span>{{ item.hasCredential ? '已保存凭据' : '无凭据' }}</span>
              <span v-if="item.health?.latency !== undefined">{{ item.health.latency }} ms</span>
            </div>
            <div class="cardTags" v-if="item.tags.length"><el-tag v-for="tag in item.tags" :key="tag" size="small">{{ tag }}</el-tag></div>
            <div class="cardActions">
              <el-button size="small" :icon="IconPlugConnected" :loading="testingId === item.id" :title="canLaunch(item) ? '启动实例并检测连接' : '检测连接'" @click="test(item.id)">{{ canLaunch(item) ? '启动并检测' : '探测可用性' }}</el-button>
              <el-button v-if="!item.enabled" size="small" type="primary" plain :loading="activatingId === item.id" @click="activateInstance(item)">设为当前通道</el-button>
              <el-button v-if="defaultInstanceId !== item.id" size="small" :icon="IconShieldCheck" @click="setDefaultInstance(item.id)">设为默认</el-button>
              <el-button size="small" :icon="IconEdit" @click="openInstance(item)">编辑</el-button>
              <el-button size="small" :icon="IconTrash" type="danger" plain @click="removeInstance(item)">删除</el-button>
            </div>
            <div v-if="details[item.id]" class="details" :data-status="details[item.id]!.health?.status">
              <template v-if="details[item.id]!.health?.status !== 'offline'">
                <span>/system_stats 正常</span><span>{{ details[item.id]!.nodeCount }} 个节点</span><span>{{ details[item.id]!.health?.queuePending !== undefined ? '/queue 正常' : '/queue 未返回' }}</span>
                <span>{{ details[item.id]!.health?.websocket === 'connected' ? 'WebSocket 可用' : 'HTTP 轮询回退' }}</span>
                <span v-if="details[item.id]!.health?.version">v{{ details[item.id]!.health?.version }}</span>
                <span v-if="details[item.id]!.health?.queueRunning !== undefined">运行 {{ details[item.id]!.health?.queueRunning }}</span>
                <span v-if="details[item.id]!.health?.queuePending !== undefined">排队 {{ details[item.id]!.health?.queuePending }}</span>
              </template>
              <span v-else class="failure">连接失败：{{ details[item.id]!.health?.error || '无法连接 ComfyUI' }}</span>
              <span v-if="details[item.id]!.launch?.started" class="launchOk">实例已自动启动</span>
            </div>
          </article>
          <button type="button" class="addCard" @click="openInstance()"><icon-plus :size="28" /><span>连接新的 ComfyUI 实例</span></button>
        </div>
      </el-tab-pane>

      <el-tab-pane label="2. 工作流运行" name="workflows">
        <div class="toolbar">
          <div class="workflowToolbarLeft"><el-segmented v-model="workflowPurpose" :options="workflowPurposeOptions" size="small" /><el-text type="info">{{ visibleWorkflows.length }} 个工作流 · 运行时自动探测并选择实例</el-text></div>
          <div class="toolbarActions">
            <el-button :icon="IconRefresh" :loading="loadingWorkflows" @click="loadWorkflows">刷新</el-button>
            <el-button type="primary" :icon="IconUpload" @click="openWorkflowImport">导入工作流</el-button>
          </div>
        </div>
        <div class="workflowGrid">
          <article v-for="item in visibleWorkflows" :key="item.id" class="workflowCard">
            <div class="cardTop">
              <div><strong>{{ item.name }}</strong><small>{{ item.category }} · v{{ item.version }}</small></div>
              <el-tag effect="plain">{{ typeLabel[item.type] }}</el-tag>
            </div>
            <p>{{ item.description || '暂无说明' }}</p>
            <div class="metaRow"><span>{{ item.nodeCount }} 个节点</span><span>{{ item.format.toUpperCase() }}</span><span>{{ sourceLabel(item.sourceType) }}</span></div>
            <div class="requiredNodes" v-if="item.requiredNodes.length"><el-tag v-for="node in item.requiredNodes.slice(0, 5)" :key="node" size="small" type="info">{{ node }}</el-tag><el-text v-if="item.requiredNodes.length > 5" type="info">+{{ item.requiredNodes.length - 5 }}</el-text></div>
            <div class="verifyRow">
              <el-select v-model="verifyInstance[item.id]" size="small" placeholder="选择实例（运行时自动探测）" clearable>
                <el-option v-for="instance in runnableInstances" :key="instance.id" :label="instance.name" :value="instance.id" />
              </el-select>
              <el-button size="small" :icon="IconShieldCheck" :disabled="!verifyInstance[item.id]" @click="verify(item.id)">节点检查</el-button>
              <el-button size="small" type="primary" :icon="IconPlayerPlay" :disabled="!runnableInstances.length" @click="openDebug(item)">运行工作流</el-button>
            </div>
            <el-alert v-if="!runnableInstances.length" class="stageHint" type="warning" :closable="false" showIcon title="请先添加并启用一个 ComfyUI 实例；运行时会在后台自动探测" />
            <div v-if="compatibilityFor(item.id)" class="compatibility" :data-ok="compatibilityFor(item.id)!.compatible">
              <span v-if="compatibilityFor(item.id)!.compatible">当前实例可运行此工作流</span>
              <span v-else>缺少节点：{{ compatibilityFor(item.id)!.missingNodes.join('、') || '无' }}<template v-if="compatibilityFor(item.id)!.missingModels.length">；缺少模型：{{ compatibilityFor(item.id)!.missingModels.join('、') }}</template></span>
              <small>{{ instanceName(compatibilityFor(item.id)!.instanceId) }} · 检查于 {{ formatCheckTime(compatibilityFor(item.id)!.checkedAt) }}</small>
            </div>
            <div class="cardActions">
              <el-button size="small" :icon="IconVersions" @click="openWorkflowVersion(item)">新版本</el-button>
              <el-button v-if="item.sourceType !== 'local' && item.sourceRef" size="small" :icon="IconRefresh" :loading="syncingWorkflow === item.id" @click="syncWorkflow(item)">同步来源</el-button>
              <el-button size="small" :icon="IconTrash" type="danger" plain @click="removeWorkflow(item)">删除</el-button>
            </div>
          </article>
          <el-empty v-if="!visibleWorkflows.length" description="当前分类没有工作流" :imageSize="64" />
          <button type="button" class="addCard workflowAdd" @click="openWorkflowImport"><icon-upload :size="26" /><span>导入 API 或 UI 工作流 JSON</span></button>
        </div>
      </el-tab-pane>

      <el-tab-pane label="任务监控" name="tasks">
        <div class="toolbar">
          <el-text type="info">只读展示现有统一媒体任务记录，不另建任务系统</el-text>
          <el-button :icon="IconRefresh" :loading="loadingTasks" @click="loadTasks">刷新</el-button>
        </div>
        <div class="taskList">
          <article v-for="task in tasks" :key="task.taskId" class="taskRow">
            <div><code>{{ task.taskId }}</code><small>{{ task.workflowId }}</small></div>
            <el-tag :type="stateType(task.state)" size="small">{{ stateLabel(task.state) }}</el-tag>
            <span>{{ task.mediaType }}</span>
            <span>{{ task.instanceId || '实例未记录' }}</span>
            <span>{{ task.promptId || '未提交' }}</span>
            <small>{{ new Date(task.updatedAt).toLocaleString() }}</small>
          </article>
          <el-empty v-if="!tasks.length" description="暂无云端 ComfyUI 任务" />
        </div>
      </el-tab-pane>
      <el-tab-pane label="连接说明" name="guide">
        <div class="guide">
          <h4>一个连接器，多个平台</h4>
          <p>仙宫云、晨羽、RunningHub 或其他平台，只要实例暴露标准 ComfyUI API，就填写其 ComfyUI 服务地址即可。平台生命周期开关机不属于 ComfyUI 标准 API，SoloDrama 不会调用未经确认的私有接口。</p>
          <ul>
            <li>默认探测 `/system_stats`、`/object_info`、`/queue`、`/features` 和 `/ws`。</li>
            <li>WebSocket 不可用时自动使用 `/history/{prompt_id}` 轮询。</li>
            <li>排队任务按 `prompt_id` 精确删除；运行中任务不会发送全局 interrupt。</li>
            <li>本机和局域网地址默认禁止，需要在实例配置中明确允许。</li>
          </ul>
        </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="instanceDialog" :title="instanceForm.id ? '编辑 ComfyUI 实例' : '添加 ComfyUI 实例'" width="min(760px, calc(100vw - 32px))" appendToBody>
      <div class="quickPresetRow">
        <span>快速模板</span>
        <button type="button" @click="applyInstancePreset('local')">本地 ComfyUI</button>
        <button type="button" @click="applyInstancePreset('cloud')">云端镜像</button>
        <button type="button" @click="applyInstancePreset('custom')">自定义</button>
      </div>
      <el-alert class="instanceHint" type="info" :closable="false" showIcon title="本地 ComfyUI 只需确认地址，工作流请在「2. 工作流运行」中导入；云端镜像只需填写 ComfyUI API 地址和 API Key。" />
      <el-form labelPosition="top" :disabled="savingInstance">
        <div class="formGrid">
          <el-form-item label="实例名称" required><el-input v-model="instanceForm.name" maxlength="120" /></el-form-item>
          <el-form-item label="平台标签"><el-input v-model="instanceForm.platformLabel" maxlength="120" placeholder="例如：仙宫云、晨羽、RunningHub" /></el-form-item>
        </div>
        <el-form-item label="ComfyUI API 地址" required><el-input v-model="instanceForm.endpoint" dir="ltr" placeholder="https://example.com/comfyui" /></el-form-item>
        <div class="formGrid">
          <el-form-item label="鉴权方式">
            <el-select v-model="instanceForm.authMode"><el-option label="无需鉴权" value="none" /><el-option label="Bearer Token" value="bearer" /><el-option label="自定义 Header" value="header" /></el-select>
          </el-form-item>
          <el-form-item v-if="instanceForm.authMode === 'header'" label="鉴权 Header 名称"><el-input v-model="instanceForm.authHeaderName" dir="ltr" /></el-form-item>
        </div>
        <el-form-item v-if="instanceForm.authMode !== 'none'" :label="instanceForm.id ? 'Token / 凭据（留空保留原值）' : 'Token / 凭据'">
          <el-input v-model="instanceForm.token" type="password" showPassword autocomplete="off" />
        </el-form-item>
        <el-collapse class="advancedInstanceSettings">
          <el-collapse-item title="高级设置（可选）" name="advanced">
            <el-form-item label="WebSocket 地址（可选）"><el-input v-model="instanceForm.websocketEndpoint" dir="ltr" placeholder="留空自动推导为 ws(s)://.../ws" /></el-form-item>
            <el-form-item label="自定义请求 Header JSON"><el-input v-model="instanceForm.customHeaders" type="textarea" :rows="3" dir="ltr" placeholder='{"X-API-Key":"..."}' /></el-form-item>
            <section class="startService">
              <div class="startServiceHeader">
                <el-checkbox v-model="instanceForm.autoStart">实例离线时自动启动</el-checkbox>
                <el-select v-if="instanceForm.autoStart" v-model="instanceForm.startMode" aria-label="实例启动方式">
                  <el-option label="本地启动命令" value="command" />
                  <el-option label="HTTP 启动接口" value="http" />
                </el-select>
              </div>
              <p>探测可用性或正式生成前，如果实例离线，SoloDrama 会先启动服务并等待健康检查通过。</p>
              <template v-if="instanceForm.autoStart && instanceForm.startMode === 'command'">
                <el-form-item label="启动命令" required><el-input v-model="instanceForm.startCommand" type="textarea" :rows="3" dir="ltr" placeholder='例如："D:\ComfyUI\.venv\Scripts\python.exe" main.py --listen 127.0.0.1 --port 8188' /></el-form-item>
                <el-form-item label="工作目录" required><el-input v-model="instanceForm.startWorkingDirectory" dir="ltr" placeholder="例如：D:\ComfyUI" /></el-form-item>
                <el-alert type="warning" :closable="false" showIcon title="启动命令只允许在桌面端或本机开发服务器执行，请确认命令来源可信。" />
              </template>
              <template v-if="instanceForm.autoStart && instanceForm.startMode === 'http'">
                <el-form-item label="启动接口 URL" required><el-input v-model="instanceForm.startUrl" dir="ltr" placeholder="填写云平台提供的启动、唤醒或开机 API" /></el-form-item>
                <div class="formGrid">
                  <el-form-item label="请求方法"><el-select v-model="instanceForm.startMethod"><el-option label="POST" value="POST" /><el-option label="GET" value="GET" /></el-select></el-form-item>
                  <el-form-item label="等待上限（秒）"><el-input-number v-model="instanceForm.startTimeoutSeconds" :min="5" :max="600" :step="5" /></el-form-item>
                </div>
                <el-form-item label="请求体 JSON（可选）"><el-input v-model="instanceForm.startBody" type="textarea" :rows="3" dir="ltr" placeholder='{"instanceId":"..."}' /></el-form-item>
              </template>
              <el-form-item v-if="instanceForm.autoStart && instanceForm.startMode === 'command'" label="等待上限（秒）"><el-input-number v-model="instanceForm.startTimeoutSeconds" :min="5" :max="600" :step="5" /></el-form-item>
            </section>
            <div class="formGrid three">
              <el-form-item label="连接超时 ms"><el-input-number v-model="instanceForm.connectionTimeoutMs" :min="1000" :max="300000" :step="1000" /></el-form-item>
              <el-form-item label="调度优先级"><el-input-number v-model="instanceForm.priority" :min="-1000" :max="1000" /></el-form-item>
              <el-form-item label="分组"><el-input v-model="instanceForm.group" maxlength="120" /></el-form-item>
            </div>
            <el-form-item label="标签"><el-input v-model="instanceForm.tags" placeholder="逗号分隔" /></el-form-item>
            <el-form-item label="备注"><el-input v-model="instanceForm.note" type="textarea" :rows="2" maxlength="4000" /></el-form-item>
          </el-collapse-item>
        </el-collapse>
        <div class="switches">
          <el-checkbox v-model="instanceForm.enabled">启用为当前通道（同时只能启用一个）</el-checkbox>
          <el-checkbox v-model="instanceForm.favorite">收藏</el-checkbox>
          <el-checkbox v-model="instanceForm.allowPrivateNetwork">允许本机/局域网地址</el-checkbox>
        </div>
      </el-form>
      <template #footer><el-button :disabled="savingInstance" @click="instanceDialog = false">取消</el-button><el-button type="primary" :loading="savingInstance" @click="saveInstance">保存</el-button></template>
    </el-dialog>

    <el-dialog v-model="debugDialog" title="运行 ComfyUI 工作流" width="min(940px, calc(100vw - 32px))" appendToBody>
      <el-alert class="debugNotice" type="info" :closable="false" showIcon title="运行前会自动静默探测实例并选择可用节点；这里会真实提交工作流并返回图片、视频或音频预览。运行结果不写入项目素材，正式生成仍走 Task Runtime。" />
      <el-form labelPosition="top" :disabled="debugging">
        <div class="formGrid">
          <el-form-item label="工作流"><el-input :model-value="debugWorkflowItem?.name || '未选择'" disabled /></el-form-item>
          <el-form-item label="目标实例" required>
            <el-select v-model="debugForm.instanceId" placeholder="自动选择可用实例" clearable>
              <el-option label="自动选择可用实例" value="" />
              <el-option v-for="instance in runnableInstances" :key="instance.id" :label="`${instance.name} · ${instance.platformLabel}`" :value="instance.id" />
            </el-select>
          </el-form-item>
        </div>
        <el-form-item label="正向提示词" required><el-input v-model="debugForm.prompt" type="textarea" :rows="4" maxlength="100000" showWordLimit /></el-form-item>
        <el-form-item label="负向提示词"><el-input v-model="debugForm.negativePrompt" type="textarea" :rows="2" maxlength="100000" /></el-form-item>
        <div class="formGrid">
          <el-form-item label="Seed"><el-input-number v-model="debugForm.seed" :min="0" :max="2147483647" controlsPosition="right" /></el-form-item>
          <el-form-item label="尺寸 / Megapixels"><el-input v-model="debugForm.size" dir="ltr" placeholder="例如 0.5 或 1024x1024" /></el-form-item>
          <el-form-item label="比例"><el-input v-model="debugForm.ratio" dir="ltr" placeholder="例如 9:16 (Portrait Widescreen)" /></el-form-item>
          <el-form-item label="视频时长（秒）"><el-input-number v-model="debugForm.duration" :min="1" :max="3600" /></el-form-item>
          <el-form-item label="等待上限（分钟）"><el-input-number v-model="debugForm.timeoutMinutes" :min="1" :max="60" /></el-form-item>
        </div>
        <div class="debugReference">
          <input ref="debugFileInput" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden @change="selectDebugImages" />
          <el-button :icon="IconUpload" @click="debugFileInput?.click()">选择参考图（最多 16 张）</el-button>
          <span>{{ debugImages.length ? debugImages.map(image => image.name).join('、') : '图像编辑工作流需要参考图时再选择' }}</span>
          <el-button v-if="debugImages.length" text type="danger" @click="debugImages = []">清空</el-button>
        </div>
      </el-form>
      <el-alert v-if="debugError" class="debugNotice" type="error" :title="debugError" :closable="false" showIcon />
      <div v-if="debugResult" class="debugResult">
        <el-alert type="success" :closable="false" showIcon :title="`运行完成 · prompt_id ${debugResult.promptId || '未返回'} · ${debugResult.elapsedMs} ms`" />
        <div class="debugMeta"><span>{{ debugResult.workflowName }} v{{ debugResult.workflowVersion }}</span><span>{{ debugResult.instanceId }}</span><span>{{ debugResult.mediaType }}</span><span v-if="debugResult.imageSlotCount !== undefined">参考图 {{ debugResult.imageCount }} / 槽位 {{ debugResult.imageSlotCount }}</span><span v-if="debugResult.closedNodeIds?.length">自动关闭节点 {{ debugResult.closedNodeIds.join("、") }}</span></div>
        <div class="debugAssets">
          <article v-for="asset in debugResult.assets" :key="asset.sha256 || asset.name" class="debugAsset">
            <img v-if="asset.dataUrl && asset.mediaType === 'image'" :src="asset.dataUrl" :alt="asset.name" />
            <video v-else-if="asset.dataUrl && asset.mediaType === 'video'" :src="asset.dataUrl" controls autoplay muted loop playsinline>
              <source :src="asset.dataUrl" :type="asset.mimeType" />
            </video>
            <div v-else class="debugAssetFallback"><span>{{ asset.name }}</span><small>{{ asset.bytes ? `${asset.bytes} bytes` : asset.previewOmitted || '无预览' }}</small></div>
            <small>{{ asset.mimeType }} · {{ asset.sha256 ? asset.sha256.slice(0, 12) : '无摘要' }}</small>
          </article>
        </div>
      </div>
      <template #footer><el-button :disabled="debugging" @click="debugDialog = false">关闭</el-button><el-button type="primary" :loading="debugging" :disabled="!debugForm.prompt.trim()" @click="runDebug">开始运行</el-button></template>
    </el-dialog>
    <el-dialog v-model="workflowDialog" :title="workflowForm.id ? '更新工作流版本' : '导入 ComfyUI 工作流'" width="min(880px, calc(100vw - 32px))" appendToBody>
      <el-form labelPosition="top" :disabled="savingWorkflow">
        <div class="formGrid">
          <el-form-item label="工作流名称" required><el-input v-model="workflowForm.name" maxlength="160" /></el-form-item>
          <el-form-item label="媒体类型"><el-select v-model="workflowForm.type"><el-option label="图片" value="image" /><el-option label="视频" value="video" /><el-option label="音频" value="audio" /></el-select></el-form-item>
        </div>
        <div class="formGrid">
          <el-form-item label="分类"><el-input v-model="workflowForm.category" maxlength="120" /></el-form-item>
          <el-form-item label="必需模型（逗号分隔）"><el-input v-model="workflowForm.requiredModels" placeholder="无法可靠自动检测时由你明确填写" /></el-form-item>
        </div>
        <el-form-item label="说明"><el-input v-model="workflowForm.description" type="textarea" :rows="2" maxlength="4000" /></el-form-item>
        <template v-if="!workflowForm.id">
          <el-form-item label="来源"><el-select v-model="workflowForm.sourceType"><el-option label="本地 JSON" value="local" /><el-option label="HTTP 地址" value="http" /><el-option label="Git 仓库" value="git" /><el-option label="S3 兼容预签名 URL" value="s3" /></el-select></el-form-item>
          <el-form-item v-if="workflowForm.sourceType === 'local'" label="工作流 JSON" required><el-input v-model="workflowForm.content" type="textarea" :rows="12" dir="ltr" /></el-form-item>
          <template v-else>
            <el-form-item :label="workflowForm.sourceType === 'git' ? 'Git HTTPS 地址' : '工作流 URL'" required><el-input v-model="workflowForm.url" dir="ltr" /></el-form-item>
            <div v-if="workflowForm.sourceType === 'git'" class="formGrid">
              <el-form-item label="仓库内文件路径" required><el-input v-model="workflowForm.filePath" dir="ltr" placeholder="workflows/image.json" /></el-form-item>
              <el-form-item label="分支（可选）"><el-input v-model="workflowForm.branch" dir="ltr" /></el-form-item>
            </div>
          </template>
        </template>
        <el-form-item v-else label="工作流 JSON" required><el-input v-model="workflowForm.content" type="textarea" :rows="12" dir="ltr" /></el-form-item>
        <el-form-item label="参数映射 JSON"><el-input v-model="workflowForm.mapping" type="textarea" :rows="6" dir="ltr" /></el-form-item>
      </el-form>
      <template #footer><el-button :disabled="savingWorkflow" @click="workflowDialog = false">取消</el-button><el-button type="primary" :loading="savingWorkflow" @click="saveWorkflow">保存工作流</el-button></template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { ElMessage, ElMessageBox } from "element-plus";
import { IconCloud, IconEdit, IconPlayerPlay, IconPlugConnected, IconPlus, IconRefresh, IconShieldCheck, IconTrash, IconUpload, IconVersions } from "@tabler/icons-vue";
import http from "@/lib/http";
import { generalSettings, updateGeneralSettings, type ComfyHubCompatibilityCheck } from "@/stores/settings";

type LaunchState = { attempted: boolean; started: boolean; mode?: "none" | "command" | "http"; message?: string };
type Health = { status: "online" | "offline" | "degraded" | "unknown"; checkedAt: number; latency?: number; version?: string; nodeCount?: number; queueRunning?: number; queuePending?: number; websocket?: "connected" | "unavailable" | "unknown"; error?: string };
type Instance = { id: string; name: string; platformLabel: string; endpoint: string; websocketEndpoint?: string; authMode: "none" | "bearer" | "header"; authHeaderName?: string; hasCredential: boolean; headerNames: string[]; allowPrivateNetwork: boolean; connectionTimeoutMs: number; priority: number; enabled: boolean; favorite: boolean; group?: string; tags: string[]; note?: string; autoStart: boolean; startMode: "none" | "command" | "http"; startCommand?: string; startWorkingDirectory?: string; startUrl?: string; startMethod: "GET" | "POST"; startBody?: string; startTimeoutSeconds: number; health?: Health; createdAt: number; updatedAt: number };
type HubTask = { taskId: string; state: "running" | "interrupted" | "succeeded" | "failed" | "cancelled"; submissionState?: "submitting" | "submitted" | "accepted" | "unknown"; mediaType: "image" | "video" | "audio"; workflowId: string; instanceId?: string; promptId?: string; createdAt: number; updatedAt: number };
type Workflow = { id: string; name: string; description: string; category: string; type: "image" | "video" | "audio"; format: "api" | "ui"; mapping: string; requiredNodes: string[]; requiredModels: string[]; sourceType: "local" | "http" | "git" | "s3" | "market"; sourceRef?: string; sourceConfig?: Record<string, unknown>; version: number; nodeCount: number; updatedAt: number };
type DebugAsset = { name: string; mediaType: "image" | "video" | "audio"; mimeType: string; bytes?: number; sha256?: string; dataUrl?: string; previewOmitted?: string };
type DebugResult = { workflowId: string; workflowName: string; workflowVersion: number; mediaType: "image" | "video" | "audio"; instanceId: string; baseUrl: string; promptId: string; elapsedMs: number; imageSlotCount?: number; imageCount?: number; closedNodeIds?: string[]; assets: DebugAsset[] };
type InstanceState = { revision: number; items: Instance[] };
type WorkflowState = { revision: number; items: Workflow[] };

const activeTab = ref("workflows");
const instances = ref<Instance[]>([]);
const workflows = ref<Workflow[]>([]);
const tasks = ref<HubTask[]>([]);
const instanceRevision = ref(0);
const workflowRevision = ref(0);
const loadingInstances = ref(false);
const loadingWorkflows = ref(false);
const loadingTasks = ref(false);
const testingId = ref("");
const activatingId = ref("");
const connectingLocal = ref(false);
const details = reactive<Record<string, { nodeCount: number; health?: Health; features: string[]; launch?: LaunchState }>>({});
let localAutoAttempted = false;
const verifyInstance = reactive<Record<string, string>>({});
const compatibility = reactive<Record<string, ComfyHubCompatibilityCheck>>({});
const defaultInstanceId = computed(() => generalSettings.value.comfyHubCompatibility.defaultInstanceId ?? "");
const compatibilityTtlMs = 10 * 60 * 1000;
const onlineCount = computed(() => instances.value.filter(item => item.health?.status === "online" || item.health?.status === "degraded").length);
const runnableInstances = computed(() => instances.value.filter(item => item.enabled));
const typeLabel = { image: "图片", video: "视频", audio: "音频" } as const;
const workflowPurpose = ref<"generation" | "upscale">("generation");
const isUpscaleWorkflow = (item: Workflow) => item.category === "高清放大" || /(?:高清放大|超分|RTX.*放大|SeedVR2?.*放大|RelayVSR.*放大)/i.test(item.name);
const visibleWorkflows = computed(() => workflows.value.filter(item => workflowPurpose.value === "upscale" ? isUpscaleWorkflow(item) : !isUpscaleWorkflow(item)));
const workflowPurposeOptions = computed(() => [
  { label: `生成工作流 ${workflows.value.filter(item => !isUpscaleWorkflow(item)).length}`, value: "generation" },
  { label: `高清放大 ${workflows.value.filter(isUpscaleWorkflow).length}`, value: "upscale" },
]);
const healthType = (item: Instance) => item.health?.status === "online" ? "success" : item.health?.status === "degraded" ? "warning" : item.health?.status === "offline" ? "danger" : "info";
const healthLabel = (item: Instance) => item.health?.status === "online" ? "在线" : item.health?.status === "degraded" ? "可用（降级）" : item.health?.status === "offline" ? "离线" : "未检测";
const sourceLabel = (value: Workflow["sourceType"]) => ({ local: "本地", http: "HTTP", git: "Git", s3: "S3", market: "市场扩展" })[value];
const stateLabel = (value: HubTask["state"]) => ({ running: "运行中", interrupted: "待恢复", succeeded: "已完成", failed: "失败", cancelled: "已取消" })[value];
const stateType = (value: HubTask["state"]): "success" | "warning" | "danger" | "info" => value === "succeeded" ? "success" : value === "failed" ? "danger" : value === "running" ? "warning" : "info";

const instanceDialog = ref(false);
const savingInstance = ref(false);
const instanceForm = reactive({ id: "", name: "", platformLabel: "", endpoint: "", websocketEndpoint: "", authMode: "none" as Instance["authMode"], authHeaderName: "", token: "", customHeaders: "", allowPrivateNetwork: false, connectionTimeoutMs: 15000, priority: 0, enabled: true, favorite: false, group: "", tags: "", note: "", autoStart: false, startMode: "none" as Instance["startMode"], startCommand: "", startWorkingDirectory: "", startUrl: "", startMethod: "POST" as Instance["startMethod"], startBody: "", startTimeoutSeconds: 120 });
const workflowDialog = ref(false);
const savingWorkflow = ref(false);
const syncingWorkflow = ref("");
const workflowForm = reactive({ id: "", name: "", description: "", category: "通用", type: "image" as Workflow["type"], sourceType: "local" as "local" | "http" | "git" | "s3", content: "", url: "", filePath: "", branch: "", mapping: "{}", requiredModels: "" });
const debugDialog = ref(false);
const debugging = ref(false);
const debugResult = ref<DebugResult>();
const debugError = ref("");
const debugWorkflowItem = ref<Workflow>();
const debugFileInput = ref<HTMLInputElement>();
const debugImages = ref<{ data: string; dataUrl: string; mimeType: string; name: string }[]>([]);
const debugForm = reactive({ instanceId: "", prompt: "", negativePrompt: "", seed: 0, size: "", ratio: "", duration: 5, timeoutMinutes: 10 });

function restoreCompatibility() {
  const stored = generalSettings.value.comfyHubCompatibility;
  for (const key of Object.keys(compatibility)) delete compatibility[key];
  for (const workflow of workflows.value) {
    const check = stored.checks[workflow.id];
    if (check && check.checkedAt + compatibilityTtlMs >= Date.now() && (check.workflowVersion === undefined || check.workflowVersion === workflow.version)) compatibility[workflow.id] = { ...check };
    if (verifyInstance[workflow.id]) continue;
    const cached = embeddedCompatibility(workflow.id);
    const preferred = [cached?.instanceId, defaultInstanceId.value, runnableInstances.value[0]?.id].find(id => id && instances.value.some(item => item.id === id));
    if (preferred) verifyInstance[workflow.id] = preferred;
  }
}

function embeddedCompatibility(workflowId: string) {
  return compatibility[workflowId];
}

function compatibilityFor(workflowId: string) {
  const check = compatibility[workflowId];
  return check && check.instanceId === verifyInstance[workflowId] ? check : undefined;
}

function instanceName(id: string) {
  return instances.value.find(item => item.id === id)?.name ?? id;
}

function formatCheckTime(value: number) {
  return new Date(value).toLocaleString("zh-CN", { hour12: false });
}

function setDefaultInstance(id: string) {
  updateGeneralSettings({
    comfyHubCompatibility: {
      ...generalSettings.value.comfyHubCompatibility,
      defaultInstanceId: id,
    },
  });
  ElMessage.success("已设为 ComfyUI 默认实例");
  restoreCompatibility();
}

function resetInstanceForm(item?: Instance) {
  Object.assign(instanceForm, { id: item?.id ?? "", name: item?.name ?? "", platformLabel: item?.platformLabel ?? "", endpoint: item?.endpoint ?? "", websocketEndpoint: item?.websocketEndpoint ?? "", authMode: item?.authMode ?? "none", authHeaderName: item?.authHeaderName ?? "", token: "", customHeaders: "", allowPrivateNetwork: item?.allowPrivateNetwork ?? false, connectionTimeoutMs: item?.connectionTimeoutMs ?? 15000, priority: item?.priority ?? 0, enabled: item?.enabled ?? true, favorite: item?.favorite ?? false, group: item?.group ?? "", tags: item?.tags.join(", ") ?? "", note: item?.note ?? "", autoStart: item?.autoStart ?? false, startMode: item?.startMode ?? "none", startCommand: item?.startCommand ?? "", startWorkingDirectory: item?.startWorkingDirectory ?? "", startUrl: item?.startUrl ?? "", startMethod: item?.startMethod ?? "POST", startBody: item?.startBody ?? "", startTimeoutSeconds: item?.startTimeoutSeconds ?? 120 });
}
function openInstance(item?: Instance) { resetInstanceForm(item); if (!item) applyInstancePreset("local"); instanceDialog.value = true; }
function applyInstancePreset(kind: "local" | "cloud" | "custom") {
  if (kind === "local") {
    Object.assign(instanceForm, { name: "Local ComfyUI", platformLabel: "Local", endpoint: "http://127.0.0.1:8188", websocketEndpoint: "", authMode: "none", token: "", allowPrivateNetwork: true, priority: 100, enabled: true, note: "本地 ComfyUI，工作流在「2. 工作流运行」中导入。", autoStart: false, startMode: "command", startTimeoutSeconds: 120 });
  } else if (kind === "cloud") {
    Object.assign(instanceForm, { name: "云端 ComfyUI", platformLabel: "云端镜像", endpoint: "", websocketEndpoint: "", authMode: "bearer", token: "", allowPrivateNetwork: false, enabled: true, note: "填写镜像控制台提供的 ComfyUI API 地址和 API Key。", autoStart: false, startMode: "http", startTimeoutSeconds: 180 });
  } else {
    Object.assign(instanceForm, { name: "", platformLabel: "", endpoint: "", websocketEndpoint: "", authMode: "none", token: "", allowPrivateNetwork: false, enabled: true, note: "", autoStart: false, startMode: "none", startTimeoutSeconds: 120 });
  }
}
function parseHeaders(value: string) {
  if (!value.trim()) return undefined;
  const parsed: unknown = JSON.parse(value);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || Object.values(parsed).some(item => typeof item !== "string")) throw new Error("自定义 Header 必须是字符串 JSON 对象");
  return parsed as Record<string, string>;
}
async function saveInstance() {
  if (savingInstance.value) return;
  savingInstance.value = true;
  try {
    if (instanceForm.autoStart && instanceForm.startMode === "command" && (!instanceForm.startCommand.trim() || !instanceForm.startWorkingDirectory.trim())) {
      throw new Error("启用自动启动时，必须填写启动命令和工作目录");
    }
    if (instanceForm.autoStart && instanceForm.startMode === "http" && !instanceForm.startUrl.trim()) {
      throw new Error("启用云端自动启动时，必须填写启动接口 URL");
    }
    await http<Instance>({ method: "PUT", url: "/api/comfyHub/instances/save", data: { ...instanceForm, id: instanceForm.id || undefined, token: instanceForm.authMode === "none" ? "" : instanceForm.token || undefined, customHeaders: parseHeaders(instanceForm.customHeaders), tags: instanceForm.tags.split(",").map(item => item.trim()).filter(Boolean), expectedRevision: instanceRevision.value } });
    instanceDialog.value = false;
    ElMessage.success("实例已保存");
    await loadInstances();
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "保存实例失败"); }
  finally { savingInstance.value = false; }
}
function isLoopbackEndpoint(value: string) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && ["127.0.0.1", "localhost", "::1", "[::1]"].includes(url.hostname);
  } catch { return false; }
}
function canLaunch(item: Instance) {
  return item.autoStart || (item.allowPrivateNetwork && isLoopbackEndpoint(item.endpoint));
}
async function activateInstance(item: Instance) {
  if (activatingId.value) return;
  activatingId.value = item.id;
  try {
    await http<Instance>({
      method: "PUT",
      url: "/api/comfyHub/instances/save",
      data: {
        id: item.id, name: item.name, platformLabel: item.platformLabel, endpoint: item.endpoint,
        websocketEndpoint: item.websocketEndpoint, authMode: item.authMode, authHeaderName: item.authHeaderName,
        allowPrivateNetwork: item.allowPrivateNetwork, connectionTimeoutMs: item.connectionTimeoutMs,
        priority: item.priority, enabled: true, favorite: item.favorite, group: item.group, tags: item.tags,
        note: item.note, autoStart: item.autoStart, startMode: item.startMode, startCommand: item.startCommand,
        startWorkingDirectory: item.startWorkingDirectory, startUrl: item.startUrl, startMethod: item.startMethod,
        startBody: item.startBody, startTimeoutSeconds: item.startTimeoutSeconds, expectedRevision: instanceRevision.value,
      },
    });
    ElMessage.success(`已切换到 ${item.name}`);
    setDefaultInstance(item.id);
    await loadInstances();
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : "切换 ComfyUI 通道失败");
  } finally {
    activatingId.value = "";
  }
}

async function test(id: string) {
  testingId.value = id;
  try {
    const target = instances.value.find(item => item.id === id);
    const timeout = target && canLaunch(target) ? (target.startTimeoutSeconds + 30) * 1000 : 25000;
    const result = await http<{ health: Health; nodeNames: string[]; features: string[]; launch?: LaunchState }>({ method: "POST", url: "/api/comfyHub/instances/test", data: { id }, timeout });
    details[id] = { nodeCount: result.nodeNames.length, health: result.health, features: result.features, launch: result.launch };
    if (result.health.status === "offline") ElMessage.error(result.launch?.message || result.health.error || "连接失败");
    else if (result.health.status === "degraded") ElMessage.warning("连接可用，但部分能力降级，已启用 HTTP 轮询回退");
    else ElMessage.success(result.launch?.started ? "实例已自动启动并连接" : "连接检测完成");
    await loadInstances();
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "连接检测失败"); }
  finally { testingId.value = ""; }
}

async function connectLocal() {
  if (connectingLocal.value) return;
  connectingLocal.value = true;
  try {
    const result = await http<{ instance: Instance; probe: { health: Health; nodeNames: string[]; features: string[]; launch?: LaunchState } }>({
      method: "POST", url: "/api/comfyHub/instances/connectLocal", data: {}, timeout: 180000,
    });
    details[result.instance.id] = { nodeCount: result.probe.nodeNames?.length ?? 0, health: result.probe.health, features: result.probe.features ?? [], launch: result.probe.launch };
    await loadInstances();
    ElMessage.success(result.probe.health.status === "online" ? (result.probe.launch?.started ? "本地 ComfyUI 已自动启动并连接" : "本地 ComfyUI 已连接") : "本地实例已创建，但当前未在线");
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "连接本地 ComfyUI 失败"); }
  finally { connectingLocal.value = false; }
}
async function removeInstance(item: Instance) {
  try {
    await ElMessageBox.confirm(`确定删除实例“${item.name}”？已有任务恢复信息将无法继续使用该实例。`, "删除实例", { type: "warning" });
    await http({ method: "DELETE", url: "/api/comfyHub/instances/delete", data: { id: item.id, expectedRevision: instanceRevision.value } });
    await loadInstances();
  } catch (error) { if (error !== "cancel" && error !== "close") ElMessage.error(error instanceof Error ? error.message : "删除实例失败"); }
}
function openDebug(item: Workflow) {
  debugWorkflowItem.value = item;
  debugForm.instanceId = "";
  debugForm.prompt = "";
  debugForm.negativePrompt = "";
  debugForm.seed = 0;
  debugForm.size = "";
  debugForm.ratio = "";
  debugForm.duration = 5;
  debugForm.timeoutMinutes = 10;
  debugImages.value = [];
  debugResult.value = undefined;
  debugError.value = "";
  debugDialog.value = true;
}

function readFileDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error(`读取 ${file.name} 失败`));
    reader.readAsDataURL(file);
  });
}

async function selectDebugImages(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []).slice(0, 16);
  input.value = "";
  const accepted = files.filter(file => ["image/png", "image/jpeg", "image/webp"].includes(file.type) && file.size <= 10 * 1024 * 1024);
  if (accepted.length !== files.length) ElMessage.warning("参考图仅支持 PNG、JPG、WebP，单张不超过 10 MB");
  try {
    debugImages.value = await Promise.all(accepted.map(async file => {
      const dataUrl = await readFileDataUrl(file);
      return { data: dataUrl.split(",")[1] ?? "", dataUrl, mimeType: file.type, name: file.name };
    }));
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "读取参考图失败"); }
}

async function runDebug() {
  if (!debugWorkflowItem.value || !debugForm.prompt.trim()) return;
  debugging.value = true;
  debugError.value = "";
  debugResult.value = undefined;
  try {
    debugResult.value = await http<DebugResult>({
      method: "POST",
      url: "/api/comfyHub/workflows/debug",
      data: {
        workflowId: debugWorkflowItem.value.id,
        instanceId: debugForm.instanceId || undefined,
        prompt: debugForm.prompt.trim(),
        negativePrompt: debugForm.negativePrompt.trim() || undefined,
        seed: debugForm.seed,
        size: debugForm.size.trim() || undefined,
        ratio: debugForm.ratio.trim() || undefined,
        duration: debugForm.duration,
        timeoutMinutes: debugForm.timeoutMinutes,
        images: debugImages.value.length ? debugImages.value.map(image => ({ data: image.data, mimeType: image.mimeType, name: image.name })) : undefined,
      },
      timeout: (debugForm.timeoutMinutes + 1) * 60 * 1000,
    });
  } catch (error) { debugError.value = error instanceof Error ? error.message : "工作流调试失败"; }
  finally { debugging.value = false; }
}
async function loadInstances() {
  loadingInstances.value = true;
  try {
    const value = await http<InstanceState>({ method: "GET", url: "/api/comfyHub/instances/list" });
    instances.value = value.items;
    instanceRevision.value = value.revision;
    restoreCompatibility();
    if (!value.items.length && !localAutoAttempted) {
      localAutoAttempted = true;
      await http({
        method: "PUT", url: "/api/comfyHub/instances/save",
        data: { id: undefined, name: "Local ComfyUI", platformLabel: "Local", endpoint: "http://127.0.0.1:8188", authMode: "none", allowPrivateNetwork: true, connectionTimeoutMs: 15000, priority: 100, enabled: true, favorite: true, tags: ["local"], note: "由 SoloDrama 自动创建的本地 ComfyUI 入口。", expectedRevision: value.revision },
      });
      const refreshed = await http<InstanceState>({ method: "GET", url: "/api/comfyHub/instances/list" });
      instances.value = refreshed.items;
      instanceRevision.value = refreshed.revision;
    }
  }
  catch (error) { ElMessage.error(error instanceof Error ? error.message : "读取实例失败"); }
  finally { loadingInstances.value = false; }
}

function resetWorkflowForm() { Object.assign(workflowForm, { id: "", name: "", description: "", category: "通用", type: "image", sourceType: "local", content: "", url: "", filePath: "", branch: "", mapping: "{}", requiredModels: "" }); }
function openWorkflowImport() { resetWorkflowForm(); workflowDialog.value = true; }
async function openWorkflowVersion(item: Workflow) {
  try {
    const current = await http<Workflow & { apiWorkflow: string }>({ method: "GET", url: "/api/comfyHub/workflows/get", params: { id: item.id } });
    Object.assign(workflowForm, { id: item.id, name: item.name, description: item.description, category: item.category, type: item.type, sourceType: "local", content: current.apiWorkflow, url: "", filePath: "", branch: "", mapping: current.mapping, requiredModels: item.requiredModels.join(", ") });
    workflowDialog.value = true;
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "读取工作流失败"); }
}
async function saveWorkflow() {
  if (savingWorkflow.value) return;
  savingWorkflow.value = true;
  try {
    const requiredModels = workflowForm.requiredModels.split(",").map(item => item.trim()).filter(Boolean);
    if (workflowForm.id) await http({ method: "PUT", url: "/api/comfyHub/workflows/save", data: { id: workflowForm.id, name: workflowForm.name, description: workflowForm.description, category: workflowForm.category, type: workflowForm.type, workflow: workflowForm.content, mapping: workflowForm.mapping, requiredModels, sourceType: "local", expectedRevision: workflowRevision.value } });
    else await http({ method: "POST", url: "/api/comfyHub/workflows/import", data: { name: workflowForm.name, description: workflowForm.description, category: workflowForm.category, type: workflowForm.type, sourceType: workflowForm.sourceType, content: workflowForm.sourceType === "local" ? workflowForm.content : undefined, url: workflowForm.sourceType === "local" ? undefined : workflowForm.url, filePath: workflowForm.filePath || undefined, branch: workflowForm.branch || undefined, mapping: workflowForm.mapping, requiredModels, expectedRevision: workflowRevision.value } });
    workflowDialog.value = false;
    ElMessage.success("工作流已保存");
    await loadWorkflows();
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "保存工作流失败"); }
  finally { savingWorkflow.value = false; }
}
async function verify(id: string) {
  const instanceId = verifyInstance[id];
  if (!instanceId) return ElMessage.warning("请先选择要检查的实例");
  try {
    const result = await http<{ compatible: boolean; missingNodes: string[]; missingModels: string[] }>({ method: "POST", url: "/api/comfyHub/workflows/verify", data: { workflowId: id, instanceId } });
    const workflow = workflows.value.find(item => item.id === id);
    const check: ComfyHubCompatibilityCheck = {
      instanceId,
      ...(workflow ? { workflowVersion: workflow.version } : {}),
      compatible: result.compatible,
      missingNodes: result.missingNodes ?? [],
      missingModels: result.missingModels ?? [],
      checkedAt: Date.now(),
    };
    compatibility[id] = check;
    updateGeneralSettings({
      comfyHubCompatibility: {
        ...generalSettings.value.comfyHubCompatibility,
        checks: { ...generalSettings.value.comfyHubCompatibility.checks, [id]: check },
      },
    });
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "兼容检测失败"); }
}
async function syncWorkflow(item: Workflow) {
  if (!item.sourceRef || item.sourceType === "local") return;
  syncingWorkflow.value = item.id;
  try {
    const config = item.sourceConfig ?? {};
    await http({ method: "POST", url: "/api/comfyHub/workflows/sync", data: { id: item.id, sourceType: item.sourceType, url: item.sourceRef, filePath: typeof config.filePath === "string" ? config.filePath : undefined, branch: typeof config.branch === "string" ? config.branch : undefined, expectedRevision: workflowRevision.value } });
    ElMessage.success("工作流来源已同步并创建新版本");
    await loadWorkflows();
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : "同步工作流失败"); }
  finally { syncingWorkflow.value = ""; }
}
async function removeWorkflow(item: Workflow) {
  try {
    await ElMessageBox.confirm(`确定删除工作流“${item.name}”及其本地版本历史？`, "删除工作流", { type: "warning" });
    await http({ method: "DELETE", url: "/api/comfyHub/workflows/delete", data: { id: item.id, expectedRevision: workflowRevision.value } });
    await loadWorkflows();
  } catch (error) { if (error !== "cancel" && error !== "close") ElMessage.error(error instanceof Error ? error.message : "删除工作流失败"); }
}
async function loadWorkflows() {
  loadingWorkflows.value = true;
  try { const value = await http<WorkflowState>({ method: "GET", url: "/api/comfyHub/workflows/list" }); workflows.value = value.items; workflowRevision.value = value.revision; restoreCompatibility(); }
  catch (error) { ElMessage.error(error instanceof Error ? error.message : "读取工作流失败"); }
  finally { loadingWorkflows.value = false; }
}
async function loadTasks() { loadingTasks.value = true; try { tasks.value = await http<HubTask[]>({ method: "GET", url: "/api/comfyHub/tasks/list" }); } catch (error) { ElMessage.error(error instanceof Error ? error.message : "读取任务失败"); } finally { loadingTasks.value = false; } }
function onTabChange(name: string | number) { if (name === "instances" && !instances.value.length) void loadInstances(); if (name === "workflows" && !workflows.value.length) void loadWorkflows(); if (name === "tasks") void loadTasks(); }
watch(() => generalSettings.value.comfyHubCompatibility, restoreCompatibility, { deep: true });
onMounted(() => { void loadInstances(); void loadWorkflows(); });
</script>

<style scoped lang="scss">
.cloudCompute { display: flex; flex-direction: column; gap: 18px; }
.hero { display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; padding: 18px 20px; border: 1px solid var(--el-border-color-lighter); border-radius: calc(var(--ui-radius) * 1.5); background: radial-gradient(circle at 85% 20%, color-mix(in srgb, var(--el-color-primary) 18%, transparent), transparent 35%), var(--el-fill-color-lighter); h3 { margin: 5px 0 7px; font-size: 20px; } p { max-width: 720px; margin: 0; color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.7; } } .heroActions { display: flex; flex: 0 0 auto; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.eyebrow { color: var(--el-color-primary); font-size: 10px; letter-spacing: .16em; }
.hubTabs { :deep(.el-tabs__content) { overflow: visible; } }
.toolbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 14px; }.workflowToolbarLeft { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.toolbarActions { display: flex; gap: 8px; }
.instanceGrid, .workflowGrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 12px; }
.instanceCard, .workflowCard, .addCard { min-width: 0; padding: 15px; border: 1px solid var(--el-border-color-lighter); border-radius: calc(var(--ui-radius) * 1.4); background: var(--el-bg-color-overlay); }
.instanceCard.disabled { opacity: .68; }
.cardTop { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; strong { display: block; font-size: 14px; } small { display: block; margin-top: 3px; color: var(--el-text-color-secondary); } }
.instanceIdentity { display: flex; gap: 10px; align-items: center; }
.instanceIcon { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 10px; color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.endpoint { display: block; overflow: hidden; margin: 13px 0 9px; color: var(--el-text-color-secondary); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.metaRow, .cardTags, .details, .requiredNodes, .verifyRow { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; }
.metaRow, .details { color: var(--el-text-color-secondary); font-size: 11px; }
.details { margin-top: 9px; padding-top: 9px; border-top: 1px solid var(--el-border-color-extra-light); }.details .failure { color: var(--el-color-danger); }.details .launchOk { color: var(--el-color-success); }
.cardActions { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 13px; }
.workflowCard p { min-height: 38px; margin: 12px 0; color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.6; }
.requiredNodes { margin: 10px 0; }
.verifyRow { margin-top: 12px; .el-select { flex: 1; min-width: 150px; } }
.compatibility { margin-top: 9px; padding: 8px 10px; border-radius: 7px; color: var(--el-color-danger); background: var(--el-color-danger-light-9); font-size: 11px; line-height: 1.6; &[data-ok="true"] { color: var(--el-color-success); background: var(--el-color-success-light-9); } }
.addCard { display: grid; place-items: center; min-height: 190px; gap: 8px; border-style: dashed; color: var(--el-text-color-secondary); background: transparent; font: inherit; cursor: pointer; &:hover { color: var(--el-color-primary); border-color: var(--el-color-primary); } }
.workflowAdd { min-height: 160px; }
.taskList { display: flex; flex-direction: column; gap: 8px; }
.taskRow { display: grid; grid-template-columns: minmax(240px, 1.4fr) auto repeat(3, minmax(90px, .7fr)) auto; align-items: center; gap: 12px; padding: 10px 12px; border: 1px solid var(--el-border-color-lighter); border-radius: 10px; font-size: 12px; code { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } small, span { color: var(--el-text-color-secondary); } div small { display: block; margin-top: 3px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } }
.guide { max-width: 820px; color: var(--el-text-color-regular); line-height: 1.8; h4 { margin: 0 0 8px; } p, li { color: var(--el-text-color-secondary); font-size: 13px; } }
.formGrid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 14px; &.three { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.switches { display: flex; flex-wrap: wrap; gap: 14px; }
.flowSteps { display: grid; grid-template-columns: minmax(0, 1fr) 70px minmax(0, 1fr); align-items: center; gap: 8px; }
.flowStep { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 14px; border: 1px solid var(--el-border-color-lighter); border-radius: calc(var(--ui-radius) * 1.2); color: var(--el-text-color-regular); background: var(--el-bg-color-overlay); font: inherit; text-align: left; cursor: pointer; }
.flowStep[data-active="true"] { border-color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.flowStep > span:last-child { display: grid; gap: 3px; }
.flowStep strong { font-size: 13px; }.flowStep small { color: var(--el-text-color-secondary); font-size: 11px; }
.stepNumber { display: grid; place-items: center; flex-shrink: 0; width: 34px; height: 34px; border-radius: 10px; color: var(--el-color-primary); background: var(--el-color-primary-light-9); font-size: 11px; font-weight: 700; }
.flowLine { height: 1px; background: var(--el-border-color); }
.stageHint { margin-top: 10px; }
.quickPresetRow { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; margin-bottom: 10px; }
.quickPresetRow > span { color: var(--el-text-color-secondary); font-size: 11px; }
.quickPresetRow button { padding: 5px 9px; border: 1px solid var(--el-border-color-light); border-radius: 7px; color: var(--el-text-color-regular); background: var(--el-fill-color-lighter); font: inherit; font-size: 11px; cursor: pointer; }
.quickPresetRow button:hover { border-color: var(--el-color-primary-light-5); color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.instanceHint { margin-bottom: 14px; }
.advancedInstanceSettings { margin: 8px 0 14px; border-top: 1px solid var(--el-border-color-lighter); }
.advancedInstanceSettings :deep(.el-collapse-item__header) { color: var(--el-text-color-secondary); font-size: 12px; }.startService { display: grid; gap: 10px; margin: 4px 0 16px; padding: 12px; border: 1px solid var(--el-border-color-lighter); border-radius: 10px; background: var(--el-fill-color-lighter); }.startServiceHeader { display: flex; align-items: center; justify-content: space-between; gap: 12px; }.startServiceHeader .el-select { width: 160px; }.startService > p { margin: 0; color: var(--el-text-color-secondary); font-size: 11px; line-height: 1.6; }
.debugNotice { margin-bottom: 14px; }
.debugReference { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; margin-bottom: 14px; color: var(--el-text-color-secondary); font-size: 12px; }
.debugResult { margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--el-border-color-lighter); }
.debugMeta { display: flex; flex-wrap: wrap; gap: 10px; margin: 10px 0; color: var(--el-text-color-secondary); font-size: 11px; }
.debugAssets { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 10px; }
.debugAsset { display: grid; gap: 6px; padding: 8px; border: 1px solid var(--el-border-color-lighter); border-radius: 10px; background: var(--el-fill-color-lighter); }
.debugAsset img, .debugAsset video { width: 100%; aspect-ratio: 1; object-fit: contain; border-radius: 7px; background: var(--el-fill-color); }
.debugAsset small { overflow: hidden; color: var(--el-text-color-secondary); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.debugAssetFallback { display: grid; min-height: 120px; place-content: center; gap: 5px; padding: 8px; border-radius: 7px; background: var(--el-fill-color); text-align: center; }
@media (max-width: 760px) { .flowSteps { grid-template-columns: 1fr; }.flowLine { display: none; } .taskRow { grid-template-columns: minmax(0, 1fr) auto; } .hero { align-items: flex-start; flex-direction: column; } .formGrid, .formGrid.three { grid-template-columns: minmax(0, 1fr); } .toolbar { align-items: flex-start; flex-direction: column; } .heroActions { justify-content: flex-start; } .startServiceHeader { align-items: flex-start; flex-direction: column; } .startServiceHeader .el-select { width: 100%; } }
</style>
