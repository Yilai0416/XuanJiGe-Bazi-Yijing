# 玄机阁 · 生辰八字与易经占卜

纯前端、可离线运行的个人命理推演网页：传统子平八字排盘 + 《周易》卦爻占卜。

作者：[GitHub-Yilai0416](https://github.com/Yilai0416)

## 功能

- **八字命理**：以公历或农历生辰入局，按节气立四柱、定十神、排大运，给出五行旺衰与命理解读
- **易经占卜**：起卦问事（六爻/时间起卦等），自动排出本卦、变卦与爻辞解读
- **六十四卦速查**：内置完整六十四卦卦辞、爻辞，可弹窗查阅
- **排盘依据与数据说明**：在「说明」页列出排盘规则与数据来源
- 全部计算在浏览器本地完成，不联网、不上传任何个人信息

## 使用方法

双击 `index.html` 用浏览器打开即可使用。

也可以在线使用（GitHub Pages）：https://yilai0416.github.io/XuanJiGe-Bazi-Yijing/

## 目录结构

```
├── index.html
└── assets/
    ├── style.css      界面样式
    ├── data.js        命理解读文本库与基础常量
    ├── hexagrams.js   六十四卦数据
    ├── app.js         排盘与解读引擎
    └── vendor/
        └── lunar.js   农历/节气库 lunar-javascript v1.7.9
```

## 第三方库

- [lunar-javascript](https://github.com/6tail/lunar-javascript) v1.7.9（MIT License），用于农历、节气与干支换算。

## 免责声明

本项目仅供传统文化研究与娱乐用途，不构成任何专业建议。
