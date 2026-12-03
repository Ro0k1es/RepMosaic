# 食物营养数据快照

这里是 RepMosaic 食物库中「标准食材」部分的数据来源与处理说明。App 运行时不会联网拉取食物数据；`src/data/cfct6.json` 由本目录的快照离线生成。

## 每日食光开源食谱

快照取自每日食光提交 `02a54789f23bad9790d5c66b8cc10916e084afa8` 的 `public/data/meals.json`。上游以 MIT 授权自有菜谱及数据，另有源自 Unlicense 和公共领域的菜谱。版权声明随应用一并发布。 [上游快照](https://github.com/Jiayu-zheng1/EveryDay_Food/tree/02a54789f23bad9790d5c66b8cc10916e084afa8) · [MIT 许可](../../public/licenses/everyday-food.txt)

- 选取家常、小吃和烘焙分类。仅接收明确以克为单位且通过能量及营养数值一致性检查的菜谱，把每份热量按克数换算成每 100g。
- 1,500 条上游食谱中有 1,159 条满足导入条件，按名称与现有食物及别名去重后新增 1,084 条。
- 只提取菜名、原始 ID、份量及营养数值。烹饪油、调味料和成品水分会影响实际热量，App 中将这些条目标为「食谱估算」。

```bash
python3 -m pip install pypinyin==0.55.0
python3 scripts/build_everyday_food_db.py path/to/meals.json
```

## 中国食物成分表第 6 版

## 文件

| 文件 | 说明 |
|---|---|
| `fooddb.js` | 1,629 条 `[名称, 千卡, 蛋白质, 碳水, 脂肪]`，每 100g 可食部 |
| `LICENSE` | 上游数据仓库的 MIT 许可证 |
| `../../scripts/build_food_db.py` | 解析、清洗、分类并生成 `src/data/cfct6.json` 与拼音映射 |

## 来源

- 快照来源：[Lyylovelove/diet-ai](https://github.com/Lyylovelove/diet-ai) 的 `app/src/main/assets/fooddb.js`，commit `9cff9c3`（2026-10-27），MIT License。
- 该文件在注释中标注，其数据整理自 [Sanotsu/china-food-composition-data](https://github.com/Sanotsu/china-food-composition-data)，即《中国食物成分表标准版（第 6 版）》「能量和食物一般营养成分」部分。
- 原书作者/版权方：杨月欣教授与中国疾病预防控制中心营养与健康所相关出版方。**原书版权不因上游仓库的 MIT 许可而改变**；本仓库仅在个人、非商业使用场景下引用该快照。若要商业分发，请先向原书权利人取得授权。

## 处理规则

`scripts/build_food_db.py` 会：

1. 按原表顺序为每条数据映射 App 的 13 个分类（谷薯→主食、肉/禽/蛋→肉蛋、鱼虾蟹贝→水产、干豆→豆制品、乳→奶制品、蔬菜/菌藻→蔬菜等）。
2. 剔除「其他类」中的药食同源/非日常食材（蜂蛹、阿胶、珍珠等）、人乳与婴幼儿食品。
3. 剔除品牌样品（名称含「牌」）和奶类中带多个品牌/口味变体的长尾条目；保留「代表值」和通用条目。
4. 把 `［别名］` 拆成搜索别名，去掉「（代表值）」并展开 `fat9g` 这类标注。
5. 与 App 手写家常菜库按名称去重；重名时以手写库为准（份量、别名更友好）。
6. 重新生成 `src/data/cfct6.json`（1,456 条进入运行时，去重后 1,325 条）和 `pinyin_extra.json`。

更新命令：

```bash
python3 -m pip install pypinyin  # 仅重新生成拼音映射时需要
npm run data:food
npm test
```

## 数据边界

- 可在中国疾控中心营养与健康所的[食物营养成分查询平台](https://nlc.chinanutri.cn/fq/)查阅食物营养数据。对照不同 App 的数值时，请先确认食物名称、生熟和烹饪方式，并换算为相同的可食重量。
- 标准表数值是**每 100g 可食部**的参考值，不等于你手里那份菜的实际值。带骨、带壳、带包装的食材请先按可食部分称重。
- 品种、产地、季节、部位、品牌和烹饪方式都会造成差异；家常菜/外卖部分本来就是一个估算区间。
- 原表部分条目存在水分/灰分之和超过 100、能量与 4/4/9 系数不完全一致等情况，这是原书数据特征，本项目不擅自改写；只做格式、分类和去重处理。
- 本项目不提供医疗、营养治疗或疾病管理建议。
