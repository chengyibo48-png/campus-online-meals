# 郑大吃什么

郑州大学校园选餐饭本。按餐次和口味挑一餐，收藏喜欢的菜，再把吃过的那一餐记进饭本。

[公开体验](https://dd9uz8xl.qwenwork.host/) · [完整界面演示](docs/DEMO.md) · [发布与验收](PUBLIC-RELEASE.md)

当前仓库版本为 **票边翻面版**。公开站版本以发布记录为准。

## 界面预览

<table>
  <tr>
    <th>选一餐</th>
    <th>逛菜单</th>
    <th>找餐厅</th>
    <th>今日饭本</th>
  </tr>
  <tr>
    <td><img src="docs/demo/mobile-draw.png" width="195" alt="手机选餐页，可切换餐次、筛选并抽一餐"></td>
    <td><img src="docs/demo/mobile-menu.png" width="195" alt="手机菜单页，显示分类和菜品卡片"></td>
    <td><img src="docs/demo/mobile-restaurants.png" width="195" alt="手机餐厅页，可按生活区浏览地点"></td>
    <td><img src="docs/demo/mobile-book.png" width="195" alt="使用合成饭本展示今日用餐状态"></td>
  </tr>
</table>

![饭票从起票、翻面到餐盘落稳的五个画面](docs/demo/ticket-sequence.png)

[观看原速抽餐录屏](docs/demo/ticket-demo.mp4)。完整演示还包含桌面界面、菜品详情、一周计划和双面饭票近景。

## 能做什么

| 场景 | 功能 |
| --- | --- |
| 选一餐 | 按餐次、菜名、口味、分类与收藏筛选，选择稳妥或尝新。一次抽出一道主餐，尽量避开最近三次推荐。 |
| 逛菜单 | 浏览 260 条菜品灵感、252 个不同菜名组。每条配独立示意图，每批展示 24 条。 |
| 找餐厅 | 查看郑州大学主校区四个生活区、六家餐厅和荷园商业街的位置及资料来源。 |
| 我的饭本 | 收藏分组、安排周计划、评分、查看用餐月历及导入导出 JSON。确认吃过后才写入用餐历史。 |
| 饮食参考 | 查看有来源的参考配方及能量估算。可选身体资料与规则建议保存在本机。 |
| 动效与离线 | 纸票翻面揭晓，支持键盘与减少动态效果。弱网可先用同菜缩略图或占位，并支持有限离线访问。 |

## 本地运行

需要 Node.js 22 或更新版本。预览、构建及测试使用 Node.js 内置模块。

```bash
npm run preview
```

打开 `http://127.0.0.1:8765/`。可通过环境变量 `PORT` 修改端口。

| 命令 | 用途 |
| --- | --- |
| `npm test` | 测试推荐、用户状态、导入、图片与部署包。 |
| `npm run build` | 校验菜库、重建运行时数据及离线资源清单。 |
| `npm run assets:check` | 校验餐图大小、透明度和哈希，需要 Python 3 与 Pillow。 |
| `npm run menu:workbench` | 生成本地菜单维护工作台。 |

## 构建与目录

```bash
node scripts/build-domestic.mjs --out /absolute/path/to/release
```

输出路径使用新的绝对目录。部署时，以生成目录的 `index.html` 为入口，并保留相对路径、HTTPS、JS 与 WebP MIME 类型和 Service Worker 作用域。

| 路径 | 内容 |
| --- | --- |
| `dist/` | 可运行界面、菜库、图标和餐图。 |
| `dist/data/menu.json` | 结构化菜库，含稳定 ID、编辑建议及证据状态。 |
| `scripts/`、`tests/` | 本地预览、构建、打包、维护与合成测试。 |
| `tools/menu-workbench/` | 菜单维护工作台源码。 |
| [菜品灵感与素材清单](review/INSPIRATION-CATALOG.md) | 逐条记录、餐次和图片状态。 |
| [演示资料](docs/DEMO.md) | 来自最新版的手机和桌面截图。 |

## 数据与使用边界

- **供应**　菜品是选餐灵感。餐图为独立生成的示意图，实际供应、价格和配料以窗口为准。
- **营养**　145 条记录有参考配方，其中 130 条可计算参考热量。数据来自 [USDA FoodData Central 来源记录](review/nutrition-sources.json)，以编辑估算为用途。
- **隐私**　饭本与可选身体资料保存在当前浏览器和网址。导出默认排除身体资料。换网址时，可以导出、预览并导入。
- **许可**　产品方向及验收由项目主导者决定，代码和示意素材由 AI 辅助制作。第三方素材和算法沿用各自许可，纸纹生成算法的 MIT 许可见[来源说明](review/ticket-paper-license.txt)。项目其余代码和素材未额外授予开源许可。
