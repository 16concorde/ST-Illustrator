# 鱿鱿绘接口手册

这份手册供维护者和编码 Agent 按任务查找现成的实现。表中的函数名可直接在仓库中搜索。相对链接指向实现；写有“入口内”的函数位于 `bootstrap()` 的作用域内，由入口组装后交给调用方。其它模块需要这项能力时，优先接收已有实例或回调。直接导入扩展入口会启动插件。

| 想做什么 | 从哪里开始 |
| --- | --- |
| 加设置项、处理写入失败或跨页冲突 | [启动与设置](#启动与设置) |
| 改内置提示词、运行时名单、消息标签 | [提示词与捕捉](#提示词与捕捉) |
| 加画师串字段、配置文件、例图 | [画师串与配置](#画师串与配置) |
| 读写角色资料、聊天开关或还原历史绑定 | [角色与聊天身份](#角色与聊天身份) |
| 发送生图、重绘或扩展模型支持 | [生成与连接](#生成与连接) |
| 导入、查重、编码或导出 Vibe | [Vibe](#vibe) |
| 从其他扩展导入选定配置和编码 | [画师串与 Vibe 迁移](#画师串与-vibe-迁移) |
| 查图、保存图片、显示版本、删除或下载 | [图片与聊天记录](#图片与聊天记录) |
| 首页角色绑定统计 | `management.cardBindingCounts(signal?)` 返回 `{bound,total}`。分母为宿主角色卡数，分子为至少含一条绑定记录的角色卡数（含归档绑定）。只读当前或旧版档案，离开首页可取消。[管理服务](../src/profiles/character-bindings-management.js) |
| 新增面板页面、弹窗、状态提示或资源操作 | [界面与宿主资源](#界面与宿主资源) |
| 调整云端排队、服务端协议或部署 | [云队列](#云队列) |
| 检查一个名字改动会影响哪些读写方 | [持久化与事件名称](#持久化与事件名称) |

## 启动与设置

宿主按清单载入 JS 和 CSS。`bootstrap()` 等待宿主设置就绪、取得当前账户、装配服务，再绑定聊天及界面事件。设置来自 `extension_settings.ika`。内存中没有这个键时，入口先核对当前账户已保存的设置。首次安装单独初始化，旧 `miao_nai_image` 设置仅用于兼容读取和显式导入。面板草稿、运行中生效的值、服务器已确认的值可能处于三个不同状态。[扩展清单](../manifest.json) · [装配与真实调用](../index.js)

| 操作 | 调用契约 |
| --- | --- |
| 等待宿主 | `await waitForHostSettingsReady({isReady, source, event, signal, timeoutMs})`。过早读取设置可能将旧账户识别成新安装。支持超时与取消。[宿主就绪](../src/platform/settings-ready.js) |
| 保存面板设置 | `createSettingsPanelSession({settings, persist, onState})` 返回会话。编辑 `session.view`，用 `request()` 提交，`flush()` 等待，失败后可 `retry()`。入口内的 `savePanelSettingsPatch(patch, base)` 负责与远端合并、写入和核验。账户外观保存在 `uiTheme`，支持 `splatoon3`、`splatoon2`、`splatoon1` 和 `tavern`。入口注入的 `initializeUiTheme()` 通过当前页面的写入队列核对宿主，首次将喷3与 `uiThemeMigrationVersion: 1` 一并写入并核验。外观选择复用会话草稿与重试。聊天图片操作布局保存在 `imageControlsLayout`，`flat`（默认或缺省）在原图下显示按钮，`overlay` 在原图内显示。[面板会话](../src/ui/settings-panel-session.js) · [入口](../index.js) |
| 比较与合并 | `configPatch(before, after)` 返回 `{path, value}[]`，`undefined` 表示删除。`applyConfigPatch` 返回新对象。`mergePromptChanges(base, remote, local, patcher?)` 遇到同路径或父子路径的不相容改动会抛出 `status: 'conflicted'`。提示词数组按整项替换；`panelSettingsPatch` 允许 ID 顺序未变的数组逐项更新。[提示词补丁](../src/prompts/prompt-patches.js) · [面板补丁](../src/platform/panel-settings-patches.js) |
| 确认写入 | 复用入口持有的 `createSettingsSaveCoordinator(...)` 实例。其 `submit({key, prepare, verifyPersisted, onConfirmed, isCurrent})` 返回 Promise。宿主更新事件触发核验；`verifyPersistedSettings({fetchSettings,id,select,expected})` 只比较选定字段。区分 `failed`、`unconfirmed`、`superseded`、`cancelled`；超时后宿主仍可能完成写入。入口内的 `save()` 只调度普通延迟保存。[保存协调器](../src/platform/settings-save.js) |
| 宿主请求与错误 | `hostFetch(url, options, {fetchImpl, timeoutMs})` 返回 Response，为宿主桥接请求设时限。`checkedFetch(source, url, options, deps)` 检查响应并形成带来源的错误。`redactErrorText`、`errorTitle` 供展示使用。通用 ID 和哈希由 `randomId`、`sha256`、`sha256Sync` 提供。[宿主请求](../src/platform/host-fetch.js) · [错误处理](../src/platform/request-errors.js) · [浏览器加密基础函数](../src/platform/browser-crypto.js) |

## 提示词与捕捉

| 操作 | 调用契约 |
| --- | --- |
| 初始化或升级配置 | `initialPromptConfig(settings)` 读取已保存配置及旧捕捉设置；没有配置时按旧世界书选择或内置默认初始化。默认彩蛋标记为 `/meow_FM`。`defaultTreeSettings()`、`migrateTreeSettings(config)`、`validateTreeSettings(config)` 是创建、升级、校验入口。目前为 `version: 2, treeRevision: 5`，未知版本抛错。[初始化](../src/prompts/prompt-settings.js) · [树设置](../src/prompts/tree-settings.js) · [旧版本转换](../src/prompts/tree-migration.js) |
| 编辑条目、参数或开关 | 节点按 `nodeId` 和 `prefix/body/suffix` 定位。`treeText(config,id,slot)` 读当前预设，`withTreeText(config,id,values)` 返回修改后的配置。角色重心用 `character`，电影分镜用 `cinematic`，覆盖文本分别保存。`savedEnabled` 读用户开关，`effectiveEnabled` 再考虑父节点、模式和互斥条件。张数和彩蛋位置通过 `promptParameters`、`updatePromptParameters` 读写。[树结构与默认正文](../src/prompts/tree-defaults.js) · [电影分镜正文](../src/prompts/cinematic-defaults.js) · [树设置](../src/prompts/tree-settings.js) |
| 组合文字 | `composePrompt(config, activation?) → string`。两套预设共用遍历顺序、互斥和运行时替换。可传 `capture`、`nsfwMatched`、`bindingRoster`、`imageLayoutAI`。外部来源返回空串；绑定名单由运行时传入。预览和实际发布需使用相同激活条件。[组合入口](../src/prompts/prompt-composer.js) · [组合规则](../src/prompts/tree-composer.js) · [槽位渲染](../src/prompts/prompt-runtime-renderer.js) · [关键词判定](../src/prompts/nsfw-trigger.js) |
| 发布到对话 | `createPromptInjection({context,settings,bindings,…})` 返回 `begin/update/clear/reset/reload` 等方法。`bindPromptInjection` 接宿主事件；生成开始时处理草稿和绑定准备。`publishPrompt(host,id,text,{depth})` 调用宿主并核对可见槽位。外部模式清空本插件的注入槽，捕捉和出图继续使用消息中的 Tag。[注入生命周期](../src/platform/prompt-injection.js) · [宿主位置](../src/platform/prompt-placement.js) |
| 保存编辑 | UI 使用入口提供的 `savePromptConfig(next,options)`。底层 `savePromptCandidate(next,{persist,commit,isCurrent})` 冻结候选值，确认后才让运行配置生效；异常携带阶段。修改选项时可用 `intendedConfigPatch` 标明实际编辑路径。[候选值保存](../src/prompts/prompt-config-save.js) · [差异合并](../src/prompts/prompt-patches.js) |
| 在消息中定位或编辑 Tag | `delimiterPattern(start,end)` 构造捕捉规则，`parseBodyBlocks(text,pattern,format)` 排除推理内容，返回带原文偏移的 `{raw,start,prompt,index,bodyIndex,…}[]`。已有同一原文的屏蔽结果时，可用 `visibleBodyBlocks(original,visible,pattern)` 保留原文偏移。只需决定自动出图及彩蛋时用 `parseGenerationBody` 再用 `generationCandidates`。编辑时 `editedTag(...)` 返回 `{text,block}`，会检查相邻 Tag 是否被改写；消息保存由调用方执行。[解析](../src/core/core.js) · [彩蛋与流式末图](../src/profiles/easter-egg-selection.js) · [Tag 编辑](../src/prompts/tag-edit.js) |
| 布局、多角色与翻译 | `parseImageLayout`、`resolveImageDimensions` 和 `imageBlockIdentity` 管构图与历史块身份。`parseNAICharacterSegments` 处理管道分隔、模型人数限制；含绑定时使用 `resolveBindingPrompt`。`createPromptTranslator({getHeaders,…})` 返回异步翻译函数，处理分段、进度和缓存。[构图](../src/prompts/image-layout.js) · [多角色](../src/prompts/multi-character.js) · [绑定解析](../src/prompts/character-binding-prompt.js) · [翻译](../src/prompts/translation.js) |

## 画师串与配置

画师串是 `settings.profiles[]` 里的生成配置，和控制对话注入的 `settings.promptConfig` 有不同的结构与导入入口。

| 操作 | 调用契约 |
| --- | --- |
| 规范化、选取或调整配置 | `normalizeProfile(profile)` 返回补足默认值、合入旧画师字段的对象。`ensureProfileIds(profiles)` 就地补齐身份；`moveProfile(settings,id,offset)` 按非零整数偏移移动到目标位置，同时保留当前配置；`planProfileRemoval(settings,ids)` 返回候选列表与新下标。`reconcileProfileSelection(settings)` 修正失效选项并返回警告。`selectGenerationProfile(settings,{egg,random})` 返回 `{profile,profileId,profileName,source}`，其中 profile 是快照。[默认与规范化](../src/core/core.js) · [配置操作](../src/profiles/profile-previews.js) · [单选、随机和彩蛋选取](../src/profiles/profile-selection.js) |
| 读写画师串文件 | `promptFileData(profile,preview?)` 导出单串，`promptBundleData(items)` 组包。单串文件名由 `promptFilename(name)` 清理串名后追加 .json，多串包使用“配置包-N串.json”。`await readPromptFiles(file,profiles,{restorePreview})` 同时支持单串和包，总是返回配置数组；先验证全包，再调用可能写图的例图恢复回调。对已有 JS 对象可用 `importPromptData(data,profiles)`。用配置字段白名单，新条目关闭 Vibe、绑定数组为空；导入完整账户配置需要另外处理关系。[格式与限额](../src/prompts/prompt-files.js) · [例图传输](../src/prompts/prompt-preview-transfer.js) |
| 生成或刷新例图 | `createProfilePreviews({profiles,library,enqueue,generate,saveImage,persist,…})` 提供 `state(profile)` 和 `refresh(profile,{ifChanged,scope})`。`sampleSignature` 标识例图请求是否过期。`resolveSamplePrompt(saved)` 将缺省值或完整匹配的旧内置例图提示词更新为当前默认值，保留自定义文本。比较完整配置时还要考虑随机列表、关联资源等数据。[例图服务](../src/profiles/profile-previews.js) |

## 角色与聊天身份

| 操作 | 调用契约 |
| --- | --- |
| 定位归属与编辑资料 | `createCharacterBindingHost({context,persona,account,…})` 适配角色卡和用户设定、账户范围、宿主能力与重命名事件。`createCharacterBindingsManagement({storage,host,locks})` 的 `open(target,{fresh,create})` 返回带 archive、hash、target、record 的条目；首次认领、恢复和旧档升级可能写入。用 `editBinding(archive,changes,id?)` 产生新档案，再 `await management.save(entry,archive)`，保留旧条目用于并发校验。[宿主定位](../src/platform/character-binding-host.js) · [管理服务](../src/profiles/character-bindings-management.js) · [档案规则](../src/profiles/character-bindings.js) |
| 核验持久身份 | 优先复用现有 owner 索引、绑定 UUID、短 ID 分配及演进检查。`validateOwnerIndex`、`assertArchiveEvolution` 定义身份边界；旧定位歧义由 `assertLegacyLocatorUnique` 检查。`createCharacterBindingStorage` 封装账户范围、文件白名单、预期哈希及写入；搜索与缓存使用 `searchOwners`、`createBindingLRU`。[身份索引](../src/profiles/character-owner-identity.js) · [旧格式](../src/profiles/character-bindings-migration.js) · [文件存储](../src/platform/character-bindings-storage.js) · [搜索与缓存](../src/profiles/character-bindings-index.js) |
| 读写单聊天开关 | `createBindingChatSettings({host,management})` 提供 `list(target)`、`read(ref)`、`rows(state)`、`save(state,values)`。保存使用读出的状态，支持布尔覆盖和 `inherit`。宿主能力决定使用定向元数据、当前聊天或独立记录。独立记录按卡 owner、文件名和 integrity 定位聊天 UUID；遇到归属歧义会拒绝写入。跨聊天读取已有有界读取器 `readBindingChatObjects`。[聊天开关](../src/chat/character-binding-chat-settings.js) · [聊天身份及独立记录](../src/platform/character-binding-chat-store.js) |
| 注入名单和还原历史 | `createCharacterBindingsSession(...)` 提供 `prepare()`、`roster()`、`accept(message,block)`、`resolve(message,block)`、`resolveLatest(message,block)`。依次用于准备身份、提供运行时文字、记录历史快照、按快照还原或明确使用最新资料。快照与消息 ID、swipe、块和前文校验关联。草稿另由按账户隔离的 `createBindingDraftStore` 暂存。[绑定会话](../src/profiles/character-bindings-session.js) · [设备草稿](../src/platform/character-binding-drafts.js) |

## 生成与连接

| 操作 | 调用契约 |
| --- | --- |
| 构造请求 | `buildRequest(profile,prompt,bindings=[],options={}) → request`，组合全局正反面、模型预设、布局、角色并校验参数。返回含实际 seed、宽高和模型的请求；`bindings` 是角色绑定，Vibe 选择单独传递。官方模型预设查 `novelAIPresets`、`applyNovelAIPresets`。[请求构造](../src/core/core.js) · [模型预设](../src/novelai/novelai-presets.js) |
| 安排任务或历史重绘 | `generationOptions(settings)` 取任务快照；`runGenerationTask({scope,generate,queueOptions,retryOptions,canContinue,onStatus})` 选择排队或本地策略。`captureGenerationTag` / `resolveGenerationTag` 在消息变动后重新定位，歧义时返回 null。 `regenerateHistoricalSeed` 用于沿用历史参数的重绘。[任务与重绘](../src/generation/generation-options.js) · [目标定位](../src/generation/generation-target.js) |
| 准备和发送 | 入口内 `requestImage(request,task,canContinue)` 是聊天、例图等路径共用的调度入口。`prepareGeneration(run,options)` 完成密钥读取等准备；`sendPrepared(prepared,controls)` 在发送边界检查租约与目标，接收响应后再后处理。`waitForGeneration` 处理发送前等待，`retryGeneration` 依据明确的可重试错误决定重试，`withGenerationTimeout` 控制超时。新增按钮应走同一调度链，避免绕过排队或重复发送。[生命周期](../src/generation/generation-lifecycle.js) · [等待](../src/generation/generation-delay.js) · [重试](../src/generation/generation-retry.js) · [超时](../src/generation/generation-timeout.js) |
| 选择连接与密钥 | `connectionSnapshot` 和 `assertConnection` 核对操作范围，`resolveCustomEndpoints` 解析自定义地址。`usesDirectGeneration` 根据模式、宿主、Vibe、多角色及 rescale 决定直连或酒馆路由。`createKeyVault(scope)` 提供设备凭证操作；`createAccountKeyVault({device,readHost,writeHost,getHash,fingerprint,assertUser})` 的 get 优先读取宿主，其次使用指纹匹配的设备副本，set 保存到对应酒馆凭证槽和设备。`createSettingsPanel` 的 saveKey、saveCustomConnection 显式保存，readConnectionKey 按当前连接回显明文。[连接](../src/novelai/nai-connection.js) · [凭证](../src/novelai/direct-key.js) |
| NovelAI 原生调用 | `createDirectClient({settings,save,getHeaders,getKey,…})` 的 `prepareGenerate` / `prepareEncode` 为调度器准备操作，`generate` / `encode` 直接执行。`naiPayload(request,references)` 构造原生请求体；`parseNAIImage(bytes,{unzipPNG,secrets})` 支持 PNG/ZIP，返回图片 Base64。二进制内容用平台层的 `bytesBase64(bytes: Uint8Array)` 转 Base64，文本由调用方先编码为 UTF-8。[字节编码](../src/platform/byte-encoding.js) 诊断仅传脱敏摘要。普通酒馆生图路由为 `POST /api/novelai/generate-image`。[原生客户端](../src/novelai/direct-client.js) · [响应](../src/novelai/nai-response.js) · [诊断](../src/novelai/nai-diagnostics.js) |

## Vibe

| 操作 | 调用契约 |
| --- | --- |
| 导入前读取文件 | `await readVibeFiles(files,{intent})` 返回准备好预览的条目数组。`finished` 要求已编码内容；`image` 读待编码原图。解析普通 JS 数据用 `importVibeData(data,fallbackName)`；返回经筛选的 `{name,encodings,image,thumbnail}[]`，不分配库 ID。`createVibePackage(items)` 返回含 blob 和文件名“vibe-N个.zip”的对象。文件验证、PNG 内嵌编码提取和预览生成已有独立入口。[文件与 ZIP](../src/vibe/vibe-files.js) · [格式适配](../src/vibe/vibe-adapters.js) · [图片预览](../src/vibe/vibe-image.js) · [数据结构](../src/vibe/vibe.js) |
| 枚举、读取和保存 | 入口已装配 direct 实例。`list()` 返回设置中的摘要副本，完整内容保存在每个 Vibe 的 JSON 文件。`export(ids)` 按输入顺序返回可移植内容，结果无库 ID；需要关联时同时保留输入 ID。`import({data})` 分配新 ID、写文件并更新索引，批量失败可能已写入部分条目。通过 `pending()` / `retry()` 检查和重试待确认写入。`preview(id)` 可能回写缩略图，纯读取场景优先使用 `export(ids)`。[库的实际读写](../src/novelai/direct-client.js) |
| 选择、匹配或编码 | `selectVibes(profile,library,random?)` 从配置挑选绑定；`resolveVibes(model,bindings,library)` 需要含编码正文的条目，返回 NovelAI 的 reference 数组，缺少模型变体时抛错。`direct.findEncoding({image,model,information})` 查找可复用的编码；显式编码使用 `prepareEncode` / `encode`，可能发起付费请求。`createVibePackage(items)` 只打包已有内容并返回 `{blob,name}`。[选择和匹配](../src/vibe/vibe.js) · [编码与查找](../src/novelai/direct-client.js) · [导出包](../src/vibe/vibe-files.js) |

## 图片与聊天记录

| 操作 | 调用契约 |
| --- | --- |
| 保存原图、缩略图、元数据 | `createImageStorage({folder,browser,userId,activeUser,warn})` 创建每账户实例。`await storage.save(data,{location,format,folder,archive},name,record?,upload?) → ref`。name 为无扩展名的文件名；ref 为酒馆 URL 或浏览器引用。格式准备先提取生成元数据，再转换图像。酒馆端用伴随 JSON 文件保存记录，浏览器端在同一 IndexedDB 事务中写入。酒馆端缩略图失败可单独补建。[统一入口](../src/images/image-storage.js) · [保存格式](../src/images/image-storage-format.js) · [酒馆目录](../src/images/image-storage-folder.js) · [浏览器库](../src/images/image-storage-browser.js) |
| 列举、读取和显示 | `await storage.list(directory,source='all')` 读取指定目录；可选 `browser/folder/all`，双源模式允许一路失败并告警。入口内 `listImages()` 调用 `galleryInventory({current,legacy,listDirectories,listNames,listBrowser?,exists,origin,directory?}) → {items,issues}`，枚举实际存在的鱿鱿角色目录、专项目录、喵喵旧目录与索引，以及两套浏览器库，刷新列表只读。传 directory 时只列举该目录并核验该目录的索引记录，省略 listBrowser 时只读文件夹。图库删除使用 `canonicalImageRef(url,base)` 保留两代浏览器引用，并将本站文件引用转换为本地路径。旧目录先确认存在再列举，只有索引的历史路径须核实原图；读取异常通过 issues 报告。`getBlob(ref)` 读取原图，`getMetadata(ref)` 读取记录。显示优先使用 `createImagePresentation(storage).bind(img,ref,{lazy,thumbnail})`，负责释放对象 URL。[存储](../src/images/image-storage.js) · [展示](../src/images/image-presentation.js) · [图库盘点](../src/images/gallery-inventory.js) |
| 分类和浏览 | `archiveContext(ctx) → {cardId,cardName,chatId}`，当前单聊卡取头像文件名，群聊取群 ID，chatId 取宿主当前聊天标识。`rememberImage(catalog,url,context,origin)` 对合法酒馆图片就地更新索引，返回是否变动；`archiveItems(images,catalog)` 为文件夹条目补归属；`browseArchive(images,selection) → {items,children,crumbs}` 只组织浏览层级。浏览器项在入库时携带归属。酒馆聊天原图按任务快照写入角色的一级目录，仍可读取历史嵌套 URL。[归档](../src/images/image-archives.js) · [宿主目录适配](../src/images/image-storage-folder.js) |
| 聊天关联与历史版本 | `readSwipeImage(message,swipe,slot,…)` 合并读取两套账本与镜像，浏览不改写消息；`writeSwipeImage` 同步主账本及适用的 extra 镜像，宿主聊天保存由调用方执行。`swipeImageRecords` 枚举记录；`imageVersions(record)` 兼容旧单图，`appendImageVersion` 返回新记录，`selectImageVersion` 与 `markImageVersionsDeleted` 就地更新现有记录。[swipe 账本](../src/chat/swipe-history.js) · [图片版本](../src/images/image-history.js) |
| 读取参数、缩略图与导出 | `readGenerationMetadata(blob)` 读取 PNG 文本和支持的隐藏元数据；`generationInfo(metadata,savedRecord)` 整理展示字段。`createThumbnails` 用路径哈希定位缩略图。`thumbnailFolder(url,base?)` 按原图文件名前缀选目录，ika- 原图使用「鱿鱿-缩略图」，旧原图使用 miao-nai-thumbnails。`prepareImageExport(blob,name,format)` 返回 `{blob,name}`；`downloadImageSelection(images,{getFile,saveBlob})` 逐个交付；批量 UI 另有 ZIP/分享交互。[元数据](../src/images/image-metadata.js) · [缩略图](../src/images/image-thumbnails.js) · [导出格式](../src/images/image-export.js) · [下载](../src/images/downloads.js) · [批量导出](../src/ui/image-batch-export.js) |
| 删除图库条目 | 界面调用入口提供的 `deleteImages(folder,names,{parent})`，names 在此处是图片引用。它重查列表并请求确认，只对已成功移除的项清理索引、当前聊天版本及配置例图。`storage.remove(ref)` 按引用选择酒馆或浏览器存储执行删除，单独使用会跳过上述关联维护。[图库删除与保存](../index.js) · [存储适配](../src/images/image-storage.js) |

## 画师串与 Vibe 迁移

| 入口 | 读写约定 |
| --- | --- |
| `readMigrationSource(source,settings,deps)` | 第二个参数是该来源自己的设置对象。只解析所选源的快照和索引所引用的 Vibe 正文，返回 {found, profiles, vibes, issues}。来源为 `miao_nai_image`、`baibai_image` 或 `st-chatu8`。[来源适配](../src/profiles/migration-sources.js) |
| `compareMigration(source,input,profiles,library,index)`、`commitMigration({source,input,choice,profiles,library,index,stage,commit,check})` | 按模型、提取量和完整编码比较变体，返回差异与依赖。确认后 `stageMigrationVibe` 校验目标正文，回读成功才提交所选配置和摘要。来源、当前配置选择及凭证保持独立。[配置迁移](../src/profiles/profile-migration.js) · [迁移界面](../src/ui/migration-view.js) |
| 设置内的「迁移画师串」折叠区与提交 | `createMigrationView({preview,confirm,refreshSettings})` 返回 element、back、settled、dispose。点击来源后比对并直接进入选择页，返回键回到来源列表。入口的 `migrationPreview(source)` 读取来源与目标快照，给视图返回差异和 `commit(choice)`。choice.profiles 选来源配置下标，choice.vibes 选 Vibe ID。预览用 `direct.readMigrationVibe(id)` 读取目标索引引用的正文。提交通过当前页面的写入队列重新检查目标配置和库摘要，重读目标正文后重新比对，再按需调用 `direct.stageMigrationVibe(item,base)` 写入并核对目标文件，最后提交配置与库摘要。失败重试可复用已写入且内容相同的正文。图库按原地址读取，图片文件不参与该提交。[入口](../index.js) · [正文存储](../src/novelai/direct-client.js) · [页面](../src/ui/migration-view.js) |

## 界面与宿主资源

| 操作 | 调用契约 |
| --- | --- |
| 新增面板页面 | `createSettingsPanel({...callbacks})` 返回根元素。顶层导航、当前页、保存状态和离页处理在这里接线；根元素提供 `flush()`、`hasPending()` 等方法。业务读写由入口注入，复用已有会话。confirmAction(question,title,{confirmLabel}) 返回确认结果，由角色聊天管理和关键词编辑视图共用。设置分区为 `preferences`。`uiThemes` 提供外观选项及显示名称，`accountUiTheme(settings)` 解析已确认的外观，缺失标记或无效值回退喷3。面板和所属 dialog 以 `data-ika-ui-theme` 同步草稿外观。宿主对话框的尺寸及关闭交互交给 `bindSettingsShell`，返回解除绑定函数。[设置面板](../src/ui/ui.js) · [外壳](../src/ui/settings-shell.js) · [样式](../style.css) |
| 界面节点 | `uiNode(tag,text?,cls?,ownerDocument=document)` 在指定文档创建元素，text 可传空串或数值。[节点构造](../src/ui/dom.js) |
| 子页与弹层 | 已有对话框内替换内容并支持返回，用 `showPanelPage(content,{parent,kind,onOpen})`；独立或嵌套遮罩用 `showPagePopup(content,{parent,uiTheme,onOpen,onClosing})`。两者都返回等待关闭的 Promise。页面遮罩优先采用所属面板外观，独立遮罩可传入 uiTheme。目录选择用 `showArchivePicker`；图标使用 `showFloatingIconPicker`、`uiIcon` 等宿主图标接口。扩展菜单固定使用 Brands 的 octopus-deploy。悬浮入口 `createFloatingEntry` 自行加载本地占地图标，Font Awesome 模式读取账户选项，默认使用 octopus-deploy。[面板子页](../src/ui/panel-page.js) · [覆盖弹层](../src/ui/page-popup.js) · [图库选择器](../src/ui/archive-picker.js) · [图标选择](../src/ui/icon-picker.js) · [图标库](../src/ui/fontawesome-icons.js) |
| 基础参数页 | `createPromptParametersView({read,save,onError})` 返回 element、refresh、commit、retry、dispose。参数读取复用 `promptParameters(config) → {version:2,parameters}`，修改通过 `updatePromptParameters(config,values)` 返回校验过的候选配置。[参数模型](../src/prompts/prompt-settings.js) 视图调用 `save(values,expected)` 提交变动字段。入口的 `savePromptParameters(values,expected?)` 可校验旧值，再按 params 下的字段路径保存；当前面板包装回调只转发 values。读回结果用于刷新参数和条目视图。[参数页](../src/ui/prompt-parameters-view.js) · [调用方](../src/ui/ui.js) · [保存](../index.js) |
| 编辑与自动保存 | 提示词模块、长文本编辑器、关键词、参数分别有独立视图。会修改的输入使用 `createPromptAutosave({run,onError,…})` 的 `schedule/flush/retry/dispose` 及输入法组合事件；选择项意图可复用 `createChoiceIntent`。父视图在关闭或切换时等待保存。[模块](../src/ui/prompt-modules-view.js) · [编辑器](../src/ui/prompt-editor.js) · [关键词](../src/ui/nsfw-keywords-view.js) · [参数](../src/ui/prompt-parameters-view.js) · [自动保存](../src/ui/prompt-autosave.js) · [选择意图](../src/ui/prompt-choice-intent.js) |
| 角色与 Vibe 页面 | 角色页由 `createCharacterBindingsView` 串联选择器、所属编辑和聊天覆盖；可复用分页、头像、异步按钮和开关。编码页 `createVibeEncodingView` 注入查缓存、编码与重试回调，返回含 element、flush、dispose 的对象。[角色页](../src/ui/character-bindings-view.js) · [选择器](../src/ui/character-binding-selector.js) · [所属编辑](../src/ui/character-binding-editor.js) · [聊天编辑](../src/ui/character-binding-chat-view.js) · [角色控件](../src/ui/character-binding-controls.js) · [编码页](../src/ui/vibe-encoding-view.js) |
| 输入交互与通知 | `bindButtonPress` 统一按钮激活；图片点击、重绘、缩放与悬浮入口分别用 `bindImageGesture`、`bindImageZoom`、`createFloatingEntry`。`createNotifications` 遵循用户通知设置；`createErrorNotifier` 对错误脱敏并去重。[按钮](../src/ui/button-press.js) · [图片交互](../src/ui/interactions.js) · [通知](../src/ui/notifications.js) |
| 初装或重新导入内置正则 | 入口内 `installDefaults({manual})` 读静态资源、提供宿主全局规则读写及确认回调。`installBundledRegex(rules,{read,write,confirmReplace}) → Promise<boolean>`，取消返回 false；确认后重读再合并。纯函数 `mergeRegexRules(existing,incoming)` 按 ID、脚本名和受支持的旧名称族识别，保留无关规则。首次安装仅补齐缺少的规则，保留已装规则及启用状态。[安装逻辑](../src/resources/resources.js) · [正则](../assets/regex.json) |
| 检查与安装扩展更新 | `createExtensionUpdater({moduleURL,getGlobal,getHeaders,…})` 按实际安装目录确定宿主扩展名。`check(force?)` 合并并发检查并缓存，`install()` 请求宿主更新。入口传根模块 URL。[扩展更新](../src/platform/updates.js) |

## 云队列

前端使用 `runWithQueue({url,keyHash,generate,…})`；常规生图通过上层 `runGenerationTask` 进入。注入的 `generate(controls,attempt)` 需把发送前与接收后回调交给发送生命周期。网络层 `createQueueTransport` 返回 JSON 请求函数，优先直连，在允许且探测到支持时经宿主转接。队列只处理调度信息；NovelAI 凭证、提示词、图片和 Vibe 正文留在生成链路。[队列客户端](../src/queue/cloud-queue.js) · [传输](../src/queue/queue-network.js) · [连接诊断](../src/queue/queue-diagnostics.js)

| HTTP 操作 | 对应实现与调用约定 |
| --- | --- |
| `GET /ping` | 返回 ready、version、capabilities；维护模式停止接收新入队。前端按能力协商，两阶段协议版本与能力串集中在共享模块。[协议常量](../shared/queue-protocol.js) |
| `POST /join-queue`、`POST /my-turn` | 对应 `LeaseQueue.join/turn`。身份字段为 key_hash、user_id、task_id；查看结果用 your_turn、status、position，获得占用时还含租约信息。同一次排队操作复用身份。[状态机](../queue-service/queue.mjs) |
| `POST /begin-generation`、`POST /retry-generation` | 对应 `begin/retry`。按协商协议携带租约、尝试编号及必要的拒绝状态；以服务端发回的剩余时间和本地经过时间决定是否允许发送。重试和冷却的期限由租约策略定义。[状态机](../queue-service/queue.mjs) · [租约策略](../queue-service/lease-policy.mjs) |
| `POST /finish`、`POST /complete`、`POST /leave-queue` | 对应 `finish/release`。两阶段完成上报 outcome；已占用与等待中取消使用不同凭据。让队列客户端处理已发送、结果未知和释放失败的路径。[客户端收尾](../src/queue/cloud-queue.js) · [服务端收尾](../queue-service/queue.mjs) |
| `GET /relay` | Cloudflare 的可选转接，以 relay_status 和 body 封装结果；Node 服务提供普通队列路由。两种服务共用 LeaseQueue。协议变化需核对客户端、两端路由、Worker 转接字段和持久化。[Worker 与 Durable Object](../cloudflare/worker.js) · [Node 服务](../queue-service/service.mjs) |

部署入口见 [Worker 配置](../wrangler.jsonc)、[Node 服务部署配置](../render.yaml)、[容器构建](../Dockerfile.queue)。运维脚本读取离线快照并通过 `assessQueueDrain` 判定排空状态。[快照评估](../queue-service/drain-status.mjs) · [命令行入口](../scripts/queue-drain-check.mjs) · [部署说明](QUEUE.md)

## 持久化与事件名称

修改下列字符串时要分别核对生产者、消费者和旧数据读取路径。仅改变视觉样式时，实际依赖同一选择器的 JS 也要同步检查。

| 范围 | 当前名称和读写方 |
| --- | --- |
| 设置、档案与文件格式 | 新版账户设置键为 `ika`，其中 `profiles`、`active`、`vibeLibrary` 各自在该账户保存。新导出使用 `ika-prompts` v2、`ika-prompt-bundle` v1，单串接受 `ika-prompts` 或 `miao-nai-prompts` 的 v1/v2，旧串缺少 positiveSuffix 时补空串。配置包接受 `ika-prompt-bundle` 或 `miao-nai-prompt-bundle` 的 v1，并逐项校验单串。Vibe 文件使用 `ika-vibe-<id>.json`，手动迁移按旧索引读 `miao-vibe-<id>.json`。[入口](../index.js) · [配置格式](../src/prompts/prompt-files.js) · [Vibe 格式](../src/vibe/vibe.js) · [Vibe 文件](../src/novelai/direct-client.js) |
| 注入、捕捉与消息 | 注入槽为 `ika`。新消息记录使用 `ika_image_id`、`ika_image_swipes`、`extra.ika`、`ika_capture_by_swipe`、`ika_display_only` 和 `ikaCharacterSnapshots`。`imageMessageId` 兼读 `miao_nai_image_id`。两套账本逐槽解析。`snapshotField(message,slot)` 与 `captureField(extra,swipe)` 优先选择已含该键的字段，同键并存时优先新版；仅有旧容器时沿用旧容器。[消息字段](../src/chat/message-fields.js) `@miao-layout-v1:` 保持块身份稳定。[注入](../src/platform/prompt-injection.js) · [聊天账本](../src/chat/swipe-history.js) · [快照](../src/profiles/character-bindings-session.js) · [块身份](../src/prompts/image-layout.js) · [捕捉协议](../index.js) |
| 角色与聊天开关 | 新卡扩展字段为 `ika_t2i`，聊天为 `ika_t2i_bindings`，角色开关使用 `ikaCharacterSwitchOverrides`，新文件使用 `ika-character-*`。`ownerField(extensions)`、`bindingNamespace(metadata)`、`switchField(metadata)` 分别兼读 meow_t2i、meow_t2i_bindings、miaoCharacterSwitchOverrides。只有旧字段存在时沿用旧字段，两个字段同时存在时选择新版。角色文件按新文件名优先读取，缺失时回读对应的 miao-character-*；publish 对命中的实际文件校验哈希并原位写回。新索引名为 `ika-character-owner-index-v2.json`。[角色宿主](../src/platform/character-binding-host.js) · [档案](../src/profiles/character-bindings.js) · [索引](../src/profiles/character-owner-identity.js) · [存储](../src/platform/character-bindings-storage.js) |
| 跨页协调 | 面板、提示词、画师串迁移和图片目录登记在同一页面内共用写入队列。保存仍会核对宿主当前设置并回读结果，同时写入的不同页面之间没有互斥。角色资料按范围使用广播频道 `meow-bindings:<scope>`。[设置写入](../index.js) · [角色存储与广播](../src/platform/character-bindings-storage.js) |
| 酒馆图片 | `roleFolderRequest(context,archive)` 捕获角色名、卡文件和可用的创建时间；`chooseRoleFolder(request,owners,existing?)` 优先沿用该角色与当前名字的已登记目录，同名时优先取宿主卡文件数字后缀，跳过已占目录。`ika.imageFolderOwners` 按目录名记录归属键。聊天原图写入「鱿鱿_角色名」，群聊使用「鱿鱿_群聊_群名」，无归属使用「鱿鱿_未分类」。例图与缩略图使用「鱿鱿-例图」「鱿鱿-缩略图」。[目录选择](../src/images/role-folders.js) 伴随文件为 `ika-image-<hash>.json`。原有图片继续按其实际目录、原文件名和哈希算法读取。[文件名规则](../src/core/core.js) · [归档 URL](../src/images/image-archives.js) · [目录适配](../src/images/image-storage-folder.js) |
| 设备库访问 | `openDeviceDatabase(factory,name,createStores?)` 在只读探测缺库时返回 null。`deviceRecord(factory,database,storeName,key,operation,value?)` 默认 get，缺库返回 undefined；只有 put 允许建库。图片适配器通过前者开启多仓事务，草稿和凭证使用后者。[设备库](../src/platform/device-database.js) · [草稿](../src/platform/character-binding-drafts.js) · [凭证](../src/novelai/direct-key.js) |
| 浏览器数据 | 图片库为 `ika-images-v1:<账户>`，引用为 `ika-local://<UUID>`，保存位置为 `ika-image-location:<账户>`。草稿库为 `ika-character-drafts-v2`，凭证库为 `ika-novelai-direct-key`。旧 `miao-local://` 引用定位到 `meow-images-v1:<账户>`，新图片写新库，列表合并两库。位置偏好缺失时回读 `meow-image-location:<账户>`，更改位置只写新键。草稿与凭证按当前 scope 先查新库，再查 `meow-character-drafts-v2` 或 `miao-nai-direct-key`；更新写入命中的库，首次写入用新库。关闭记住密钥会删除两库该 scope 的持久记录并保留会话值，clear 同时清空会话。[图片库](../src/images/image-storage-browser.js) · [引用与偏好](../src/images/image-storage.js) · [草稿](../src/platform/character-binding-drafts.js) · [凭证](../src/novelai/direct-key.js) |
| 界面 | 业务选择器使用 `.ika-settings`、`.ika-image-card`、`data-ika-original-url`，主题变量使用 `--ika-*`。扩展样式类统一使用 `ika-*`；自定义 CSS 请选择对应的新类名。兼容数据属性和变量仍可读取。`setThemeSize` 写旧尺寸变量并让新变量引用它。面板接受 `ika-key-changed`、`ika-open-section`、`ika-profile-previews`、`ika-prompt-external`、`ika-binding-save-state`。这五种事件的 `miao-` 名称在根元素上单向转发为 `ika-`，保留 detail。设置面板、菜单和悬浮按钮的 ID 分别为 `ika-settings`、`ika-menu`、`ika-floating`。[主题名](../src/ui/theme-names.js) [面板](../src/ui/ui.js) · [样式](../style.css) · [装配](../index.js) · [角色页](../src/ui/character-bindings-view.js) · [图片观察器](../src/images/image-presentation.js) |

## 复用示例

**读取一份画师串 JSON 中的正反面和生成参数。** 已解析的单串对象可直接传给纯数据接口。返回候选配置，调用方决定何时入库。若入口收到 File 或配置包，改用上文的 readPromptFiles。

```js
import { importPromptData } from './src/prompts/prompt-files.js';

const candidate = importPromptData(parsedFile, settings.profiles);
```

**按当前图库浏览角色和聊天。** 下面在入口作用域使用传给设置面板的 listImages 回调；顶层传空数组。children 和 crumbs 与实际磁盘目录彼此独立。

```js
import { browseArchive } from './src/images/image-archives.js';

const images = await listImages();
const { children } = browseArchive(images, []);
const first = children[0];
const items = first ? browseArchive(images, first.path).items : [];
```

**预览两个 Vibe 的完整内容。** 从摘要挑选 ID，再一并取回文件内容。这里用输入顺序关联源身份，调用链只读取已有数据。

```js
const summaries = await direct.list();
const ids = summaries.slice(0, 2).map(item => item.id);
const contents = ids.length ? await direct.export(ids) : [];
const entries = contents.map((content, i) => ({ id: ids[i], content }));
```

示例中的相对导入路径以仓库根目录中的调用模块为基准。新增功能时优先查表，再到实现里搜索符号，并检查入口如何注入依赖、等待保存或处理错误。

## 如何随代码维护

- 一项操作占一行，写清“谁调用、在哪个模块、输入与返回、读取或改写什么、失败如何识别”。只有入口内部可用时写明如何取得回调。可影响用户数据的读取也要注明，例如读取时升级旧消息或补存索引。
- 新建、移动、改名时，同步修改条目、相对链接、调用示例及受影响的名称表。删除时检查调用方；仍用于读取旧文件、旧消息的入口，保留其适用范围。功能完全移除后直接删去条目。
- 以当前工作树实现和正常调用方为准。待开发的功能放在计划里。若已有模块只覆盖一半需求，说明已有的边界，避免把拟新增的行为写成现有能力。
