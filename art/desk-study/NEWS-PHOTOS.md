# 桌面新闻、东京天气与照片

本文记录当前本地实现及运行边界；浏览器交互和全部画风的视觉验收由主任务另行完成。

## 新闻：每 6 小时

右侧竖屏提供世界 AI、中国 AI、建筑、微博热点、日本新闻五个标签，每类目标为 10 条。条目保留来源、原文链接和来源提供的发布时间；微博聚合只提供抓取时间，不把抓取时间当作发帖时间。来源不足时显示实际数量，抓取失败时保留上次成功内容并标记过期。

- 接口：`GET /api/desk-news`；手动更新：`GET /api/desk-news?refresh=1`。服务端限制连续强制刷新间隔为 30 秒。
- 缓存与常规更新间隔：`21600` 秒，即 **6 小时**。
- 已配置当前 Codex 任务的每 6 小时 heartbeat，调用 `scripts/update-desk-news.mjs` 更新快照。
- 本地服务运行时也有每 6 小时的缓存更新定时器；前端请求复用缓存，避免重复访问上游。
- 快照：`dist/data/desk-news.json`。CLI 原子替换快照后，运行中的服务会在下一次请求识别并读取较新的数据，无需重启。
- 命令：`node scripts/update-desk-news.mjs`。需要可用 Node.js 和网络。

本地服务的定时器依赖服务进程运行；Codex heartbeat 依赖任务所在主机和应用可执行任务。已保存快照可用于临时离线显示，不能保证设备休眠或离线期间仍取得新内容。

新闻来源、筛选窗口、微博聚合验证和测试细节见 [NEWS-SOURCES.md](NEWS-SOURCES.md)。当前微博官方接口不可用时使用公开的 **60s 聚合**，界面和数据均保留该来源说明。该列表反映微博热门话题，不等同于对社交帖子内容的事实核查。

## 东京时间与天气：时钟实时，天气每 30 分钟

小桌面钟使用 `Asia/Tokyo` 时区显示当前时间。时间由访问设备时钟取得，前端每秒更新。天气使用东京坐标 `35.6762, 139.6503` 的 Open-Meteo 公开预报 API，与新闻的 6 小时周期独立。

- 接口：`GET /api/desk-weather`；手动更新：`GET /api/desk-weather?refresh=1`。
- 天气缓存：`1800` 秒，即 **30 分钟**；同一轮并发请求合并，单次上游请求最多等待 8 秒。
- 数据：当前温度、体感、湿度、风速、降水、天气码；今日高低温、日出日落、降雨概率；未来 24 个小时和近日预报。
- 当前天气属于**模型估算**，日内和逐小时数据属于预报，不声称是气象站实测。天气有效时间与抓取更新时间分别保留。
- 来源：[Open-Meteo](https://open-meteo.com/)，许可：[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。
- 快照：`dist/data/desk-weather.json`；命令：`node scripts/update-desk-weather.mjs`。
- 请求失败时返回上次成功数据并标记 `stale`，无旧数据时为 `unavailable`；缺失数值使用空值，不伪造为零。

字段与服务说明见 [WEATHER-SERVICE.md](WEATHER-SERVICE.md)。日期按东京本地日期处理，天气服务跨午夜会请求新日期数据；界面应在东京日期改变时发起请求。

## 相机与本地相册

点击桌面的尼康相机打开相册；可多选添加或向相册拖入照片，再点击缩略图查看大图。支持 JPG、PNG、WEBP、GIF、AVIF，每张最多 20 MB。文件必须能被浏览器解码，重复的名称、类型、大小和修改时间组合会被跳过。

照片以 Blob 保存在当前浏览器、当前站点来源的 IndexedDB：数据库 `desk-photo-album`，对象库 `photos`。该功能没有上传接口，也不向外部相册服务发送照片。刷新后可重新读取；换浏览器、换站点来源或清除浏览器数据不会保留同一份相册。浏览器禁用持久存储时，界面明确提示照片只在本次打开期间可用。

移除照片后可在 45 秒内撤销；配额不足或保存失败会显示错误，不声称已保存。前端实现为 `dist/desk-photos.js`，存储与大图操作仍以实际浏览器验收结果为准。

## 物件和画风资源

十种画风保持同一桌面物件布局：显示器上的蜘蛛头用于切换画风，桌面杂志为用户提供的《新建築》封面，左侧相机用于进入相册。托盘、手机、充电宝和耳机盒已从此前指定的物件方案移除。

蜘蛛头、杂志和相机有可编辑 Blender 模型及生成脚本。网页加载透明背景的预渲染 PNG，再与桌面画面、接触阴影和交互热点合成；浏览器中的视角运动是场景平移、缩放与透视交互，不是实时渲染 Blender 网格。

| 物件 | 可编辑源文件 / 脚本 | 网页资源 |
| --- | --- | --- |
| 蜘蛛头 | `spider-sculpture-v2.blend`、`spider-sculpture-v3.blend`；`sculpt_spider_v2.py`、`sculpt_spider_v3.py` | `dist/assets/desk-universes/sculpture-3d-v2/`；未来画风使用 `sculpture-3d-v3/future.png` |
| 《新建築》杂志 | `shinkenchiku-magazine.blend`；`build_magazine.py` | `dist/assets/desk-universes/magazine-3d/` |
| 尼康相机 | `nikon-d5600-desk.blend`；`build_nikon_camera.py` | `dist/assets/desk-universes/nikon-camera/` |

上述可编辑模型和脚本位于 `art/desk-study/`。画风与资源映射见 `dist/desk-universes.js`。

## 本轮验证范围

- 后端测试：新闻 14 项、天气 8 项通过，覆盖解析、超时/失败回退、缓存边界、并发合并及 CLI 快照同步。
- 2026-10-11 读取运行中的 `/api/desk-news`，返回 `refreshIntervalSeconds: 21600`，五类各 10 条、状态均为 `live`；微博明确标注 60s 聚合。该状态仅表示当次抓取成功。
- Open-Meteo 实际接口返回东京时区、所需天气字段、24 个未来逐小时时间点及 3 日预报，并已保存快照。
- 本文不代替相册上传/删除/刷新恢复、移动端布局、天气弹窗和十种画风切换的最终浏览器验收记录。
