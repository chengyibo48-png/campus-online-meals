# 郑大吃什么 · 界面演示

[返回项目主页](../README.md) · [发布与验收](../PUBLIC-RELEASE.md) · [体验 V11](https://dd9uz8xl.qwenwork.host/releases/campus-cn-1171899b2527/#/journey)

## 托盘与校园导览

从[初始托盘](demo/v11/tray.webp)开始拖动，可以[停在半拉位置](demo/v11/tray-half.webp)。展开后阅读校园示意，并点选生活区查看对应资料。

![校园总览](demo/v11/campus.webp)

[点选建筑后的近景](demo/v11/building.webp)

## 开窗、出签与落盘

关窗时可以先选餐次和筛选条件。出签画面提示推荐正在揭晓，落盘后可以查看详情、换一餐或点击「就吃这个」。

| 开窗前 | 出签过程 |
| --- | --- |
| ![门板关闭时的选餐窗口](demo/v11/window-closed.webp) | ![窗口送出写有餐次的纸签](demo/v11/printing.webp) |

![窗口落盘后的菜品与操作](demo/v11/served.webp)

[食堂窗口](demo/v11/window.webp) · [手机开窗](demo/v11/mobile-window.webp) · [同一道菜的手机详情](demo/v11/mobile-detail.webp)

## 筛选、对照与查餐厅

菜单支持按菜名查找和按条件缩小候选。打开详情可查看菜品说明，拿不定主意时可并排对照两道菜。

| 菜品详情 | 两道菜对照 |
| --- | --- |
| ![菜品图、说明及确认操作](demo/v11/dish-detail.webp) | ![两道菜的分类、口味与用餐参考并排展示](demo/v11/dish-compare.webp) |

| 菜单筛选 | 餐厅与商业街资料 |
| --- | --- |
| ![菜单筛选后的菜品结果](demo/v11/menu.webp) | ![按生活区浏览校内餐厅和商业街](demo/v11/restaurants.webp) |

## 从确认这餐到一周计划

「就吃这个」保存当前餐次的决定，「我吃过了」写入用餐历史。周计划用于提前安排餐次。截图中的饭票和计划使用测试数据。

| 饭票已决定 | 一周计划 |
| --- | --- |
| ![标记为已决定的今日饭票](demo/v11/receipt-decided.webp) | ![按日期和餐次查看一周计划](demo/v11/weekly-plan.webp) |

[查看已用餐饭票](demo/v11/receipt.webp)

## V6 演示归档

截图采自票边翻面版本地部署，移动端视口为 390×844，桌面为 1440×1000。饭本和周计划使用隔离浏览器内的合成数据。

### 挑一餐

在首页选餐次和筛选条件，再换个灵感或决定这餐。换个灵感和就吃这个都位于菜名下方。

[手机选餐页](demo/mobile-draw.png) · [桌面选餐页](demo/desktop-draw.png)

![桌面选餐页的饭票舞台、餐图和操作区](demo/desktop-draw.png)

### 浏览菜品与配方参考

菜单展示分类、口味和主餐角色。进入菜品详情可以查看搭配建议、参考配方和来源。

<table>
  <tr><th>菜单</th><th>菜品详情</th></tr>
  <tr>
    <td><img src="demo/mobile-menu.png" width="240" alt="手机菜单页"></td>
    <td><img src="demo/mobile-detail.png" width="240" alt="手机端菜品详情"></td>
  </tr>
</table>

[桌面菜单完整截图](demo/desktop-menu.png)

### 查找校园餐厅

按生活区查看餐厅和荷园商业街，展开卡片可查看位置资料的来源。

[手机餐厅页](demo/mobile-restaurants.png) · [桌面餐厅页](demo/desktop-restaurants.png)

### 从决定到记饭

今日饭票展示已决定和已记录的餐次。一周计划可以生成候选并锁定餐次，实际吃过后再单独记录。

[手机饭本](demo/mobile-book.png) · [桌面今日饭本](demo/desktop-book.png)

![桌面一周计划演示，计划记录为合成数据](demo/desktop-plan.png)

### 精制饭票动效

起票、过轴、扫光、纸屑和落盘构成一次揭晓。弱网时保持菜名与图片对应，键盘操作会保留焦点。

![饭票揭晓的五帧序列](demo/ticket-sequence.png)

[手机端票背](demo/ticket-reverse-mobile.png) · [桌面端票背](demo/ticket-reverse-desktop.png) · [原速录屏](demo/ticket-demo.mp4)
