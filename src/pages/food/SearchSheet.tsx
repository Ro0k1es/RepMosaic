import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, Search } from 'lucide-react'
import {
  Btn,
  Card,
  Empty,
  Field,
  Segmented,
  Sheet,
  Stepper,
  TextInput,
  useToast,
} from '../../components/ui'
import { addFoodEntry } from '../../lib/db'
import { fmt0, fmt1 } from '../../lib/nutrition'
import { MEAL_LABELS, type FoodItem, type MealType } from '../../lib/types'
import {
  FOOD_CATEGORIES,
  FOOD_CATEGORY_COUNTS,
  FOOD_DB_META,
  FOOD_SOURCE_LABELS,
  countFoods,
  searchFoods,
  type FoodCategory,
  type FoodRecord,
} from '../../data/fooddb'
import { MEAL_ORDER, guessMeal, scalePer100 } from './foodMath'

const SOURCE_NOTES = {
  cfct6: '来源：《中国食物成分表》标准版（第 6 版）。带骨或带壳食材按可食部分称重。',
  curated: '来源：常见食物库。烹调用油、糖和份量会影响实际数值。',
  everyday: '来源：每日食光开源菜谱。按该做法估算每 100g 成品，份量可按实称重量调整。',
}

/**
 * 搜索食物库：
 * 输入即时搜索 → 选一条 → 设份量（每 100g 系数换算）→ 选餐次 → 保存。
 */
export default function SearchSheet({
  open,
  date,
  defaultMeal,
  onClose,
  onManual,
}: {
  open: boolean
  date: string
  defaultMeal?: MealType | null
  onClose: () => void
  onManual: () => void
}) {
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<FoodCategory | '全部'>('全部')
  const [picked, setPicked] = useState<FoodRecord | null>(null)
  const [grams, setGrams] = useState(100)
  const [meal, setMeal] = useState<MealType>(defaultMeal ?? guessMeal())
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setCategory('全部')
    setPicked(null)
    setGrams(100)
    setSaving(false)
    setMeal(defaultMeal ?? guessMeal())
  }, [open, defaultMeal])

  const activeCategory = category === '全部' ? undefined : category
  const results = useMemo(
    () => searchFoods(query, 40, activeCategory),
    [query, activeCategory],
  )
  const total = useMemo(() => countFoods(query, activeCategory), [query, activeCategory])
  const browsing = query.trim().length === 0

  /** 当前份量对应的营养值（每 100g 系数 × 克数 / 100） */
  const values = useMemo(
    () => (picked ? scalePer100(picked.per100g, grams) : null),
    [picked, grams],
  )

  /** 快捷份量：优先用食物自带的「1 碗 / 1 个」，再给几个整数克数 */
  const quickOptions = useMemo(() => {
    const options: { label: string; grams: number }[] = []
    if (picked?.serving) options.push({ label: `${picked.serving.label}`, grams: picked.serving.grams })
    for (const g of [100, 150, 200, 300]) {
      if (!options.some((o) => o.grams === g)) options.push({ label: `${g} g`, grams: g })
    }
    return options
  }, [picked])

  const choose = (food: FoodRecord) => {
    setPicked(food)
    setGrams(food.serving?.grams ?? 100)
  }

  const save = async () => {
    if (!picked || !values) return
    setSaving(true)
    try {
      const item: FoodItem = {
        name: picked.name,
        grams,
        kcal: values.kcal,
        protein: values.protein,
        carbs: values.carbs,
        fat: values.fat,
      }
      if (values.fiber != null) item.fiber = values.fiber
      await addFoodEntry({
        date,
        meal,
        items: [item],
        photo: null,
        source: 'search',
        createdAt: Date.now(),
      })
      toast(`已记到${MEAL_LABELS[meal]}：${picked.name}`)
      onClose()
    } catch {
      toast('保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={picked ? '设置份量' : '搜索食物库'}
      footer={
        picked ? (
          <>
            <Btn block variant="quiet" onClick={onClose} disabled={saving}>
              取消
            </Btn>
            <Btn block variant="primary" onClick={save} disabled={saving || grams <= 0}>
              {saving ? '保存中…' : '保存'}
            </Btn>
          </>
        ) : (
          <Btn block variant="quiet" onClick={onClose}>
            取消
          </Btn>
        )
      }
    >
      {!picked && (
        <>
          <TextInput
            value={query}
            onChange={setQuery}
            placeholder="搜食物，如 鸡胸肉 / 米饭 / jxr"
            icon={<Search size={17} style={{ color: 'var(--text-mute)', flexShrink: 0 }} />}
            autoFocus
          />
          <div className="row between" style={{ alignItems: 'flex-start', gap: 8 }}>
            <div className="tiny mute" style={{ lineHeight: 1.55 }}>
              {browsing
                ? category === '全部'
                  ? '常用食物'
                  : `${category} · ${total} 条`
                : `找到 ${total} 条`}
              {total > results.length ? ` · 显示前 ${results.length} 条` : ''}
              {' · '}库内共 {FOOD_DB_META.total.toLocaleString('zh-CN')} 条
            </div>
            <span className="pill blue tiny" style={{ flexShrink: 0 }}>
              成分表第6版
            </span>
          </div>

          <div className="chip-scroll" style={{ margin: '0 -2px' }}>
            <button
              type="button"
              className={`chip ${category === '全部' ? 'active' : ''}`}
              onClick={() => setCategory('全部')}
              aria-pressed={category === '全部'}
            >
              全部
            </button>
            {FOOD_CATEGORIES.map((item) => (
              <button
                key={item}
                type="button"
                className={`chip ${category === item ? 'active' : ''}`}
                onClick={() => setCategory(item)}
                aria-pressed={category === item}
                title={`${item} ${FOOD_CATEGORY_COUNTS[item]} 条`}
              >
                {item}
                <span style={{ fontSize: 11, opacity: 0.55 }}>{FOOD_CATEGORY_COUNTS[item]}</span>
              </button>
            ))}
          </div>

          {results.length > 0 ? (
            <div className="list" style={{ maxHeight: '42vh', overflowY: 'auto' }}>
              {results.map((food) => (
                <button
                  key={food.id}
                  type="button"
                  className="list-row"
                  onClick={() => choose(food)}
                  style={{ width: '100%', textAlign: 'left' }}
                >
                  <div className="row-main">
                    <div className="row-title">{food.name}</div>
                    <div className="row-sub">
                      {food.category} · {FOOD_SOURCE_LABELS[food.source]}
                      {food.serving ? ` · ${food.serving.label} ${food.serving.grams}g` : ''}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div className="num bold small">{fmt0(food.per100g.kcal)}</div>
                    <div className="tiny mute">kcal/100g</div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <Empty
              icon={<Search size={22} />}
              title="没找到这个食物"
              desc="换个叫法，或切换分类看看；也可以手动填热量和三大营养素"
              action={
                <Btn variant="quiet" onClick={onManual}>
                  改成手动记录
                </Btn>
              }
            />
          )}

          <div className="tiny mute" style={{ lineHeight: 1.55 }}>
            标准库按每 100g 可食部计；家常菜、外卖按常见做法估算。带骨/带壳食材请按可食部分称重。
          </div>
        </>
      )}

      {picked && values && (
        <>
          <button
            type="button"
            className="row gap6 tiny"
            onClick={() => setPicked(null)}
            style={{ color: 'var(--brand)', fontWeight: 600, padding: '2px 0', minHeight: 40 }}
          >
            <ChevronLeft size={14} />
            重新搜索
          </button>

          <div>
            <div className="row wrap gap8">
              <span className="bold" style={{ fontSize: 17 }}>
                {picked.name}
              </span>
              <span className="pill">{picked.category}</span>
              <span className={`pill ${picked.source === 'cfct6' ? 'blue' : 'brand'}`}>
                {FOOD_SOURCE_LABELS[picked.source]}
              </span>
            </div>
            <div className="tiny mute num" style={{ marginTop: 3 }}>
              每 100g{picked.source === 'cfct6' ? ' 可食部' : ''}：{fmt0(picked.per100g.kcal)} kcal ·
              蛋白 {fmt1(picked.per100g.protein)} · 碳水 {fmt1(picked.per100g.carbs)} · 脂肪{' '}
              {fmt1(picked.per100g.fat)} g
            </div>
            <div
              className="tiny mute"
              style={{
                marginTop: 7,
                padding: '8px 10px',
                borderRadius: 10,
                background: 'var(--surface-2)',
                lineHeight: 1.55,
              }}
            >
              {SOURCE_NOTES[picked.source]}
            </div>
          </div>

          <Field
            label="份量"
            hint={
              picked.source === 'cfct6'
                ? '按可食部重量填写，热量和三大营养素会自动换算'
                : '按实际吃的量调整，热量和三大营养素会自动跟着算'
            }
          >
            <Stepper
              value={grams}
              onChange={setGrams}
              step={10}
              min={0}
              max={5000}
              suffix="g"
            />
          </Field>

          <div className="row wrap gap8">
            {quickOptions.map((option) => (
              <button
                key={option.grams}
                type="button"
                className={`chip ${grams === option.grams ? 'active' : ''}`}
                onClick={() => setGrams(option.grams)}
                style={{ height: 40 }}
              >
                {option.label}
              </button>
            ))}
          </div>

          <Card className="card-glow" style={{ padding: 14 }}>
            <div className="row between">
              <div>
                <div className="tiny mute">这一份 {fmt0(grams)} g</div>
                <div className="row" style={{ alignItems: 'baseline', gap: 5 }}>
                  <span className="num" style={{ fontSize: 30, fontWeight: 800, letterSpacing: -1 }}>
                    {fmt0(values.kcal)}
                  </span>
                  <span className="small mute">千卡</span>
                </div>
              </div>
              <div className="tiny num" style={{ textAlign: 'right', lineHeight: 1.7 }}>
                <div>
                  <span className="mute">蛋白 </span>
                  <b>{fmt1(values.protein)}</b> g
                </div>
                <div>
                  <span className="mute">碳水 </span>
                  <b>{fmt1(values.carbs)}</b> g
                </div>
                <div>
                  <span className="mute">脂肪 </span>
                  <b>{fmt1(values.fat)}</b> g
                </div>
              </div>
            </div>
          </Card>

          <Field label="记到哪一餐">
            <Segmented
              options={MEAL_ORDER.map((m) => ({ value: m, label: MEAL_LABELS[m] }))}
              value={meal}
              onChange={setMeal}
            />
          </Field>
        </>
      )}
    </Sheet>
  )
}
