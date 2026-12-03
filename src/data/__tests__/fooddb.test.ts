import { describe, expect, it } from 'vitest'
import {
  FOOD_CATEGORIES,
  FOOD_CATEGORY_COUNTS,
  FOOD_DB,
  FOOD_DB_META,
  countFoods,
  featuredFoods,
  searchFoods,
} from '../fooddb'

describe('food database integration', () => {
  it('ships a large, structurally valid standard + curated database', () => {
    expect(FOOD_DB_META.total).toBeGreaterThanOrEqual(1600)
    expect(FOOD_DB_META.standard).toBeGreaterThanOrEqual(1300)
    expect(FOOD_DB_META.curated).toBe(339)
    expect(FOOD_DB).toHaveLength(FOOD_DB_META.total)
    expect(FOOD_DB.filter((food) => food.source === 'cfct6')).toHaveLength(FOOD_DB_META.standard)

    const ids = new Set<string>()
    for (const food of FOOD_DB) {
      expect(food.id).toBeTruthy()
      expect(ids.has(food.id)).toBe(false)
      ids.add(food.id)
      expect(food.name.trim()).not.toBe('')
      expect(FOOD_CATEGORIES).toContain(food.category)
      expect(Number.isFinite(food.per100g.kcal)).toBe(true)
      expect(food.per100g.kcal).toBeGreaterThanOrEqual(0)
      expect(food.per100g.kcal).toBeLessThanOrEqual(900)
      for (const value of [food.per100g.protein, food.per100g.carbs, food.per100g.fat]) {
        expect(Number.isFinite(value)).toBe(true)
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThanOrEqual(100)
      }
    }
  })

  it('has no duplicate display names', () => {
    const names = FOOD_DB.map((food) => food.name)
    expect(new Set(names).size).toBe(names.length)
  })

  it('finds added everyday dishes by name and pinyin with gram-based servings', () => {
    const dish = searchFoods('豆角焖面', 1, '主食')[0]
    expect(dish).toMatchObject({
      name: '豆角焖面',
      source: 'everyday',
      serving: { grams: 400 },
      per100g: { kcal: 140.5 },
    })
    expect(searchFoods('djmm', 5, '主食')).toContain(dish)
    expect(searchFoods('红烧肉', 1)[0].source).toBe('curated')
    expect(FOOD_DB_META.everyday).toBe(1084)
    expect(FOOD_DB_META.total).toBe(2748)
  })

  it('category counts add up and cover every category', () => {
    let sum = 0
    for (const category of FOOD_CATEGORIES) {
      expect(FOOD_CATEGORY_COUNTS[category]).toBeGreaterThan(0)
      sum += FOOD_CATEGORY_COUNTS[category]
    }
    expect(sum).toBe(FOOD_DB_META.total)
  })

  it('finds common Chinese foods and aliases', () => {
    expect(searchFoods('鸡胸肉', 5)[0].name).toContain('鸡胸')
    expect(searchFoods('米饭', 5).some((food) => food.name.includes('米饭'))).toBe(true)
    expect(searchFoods('西兰花', 5).some((food) => food.name.includes('西兰花'))).toBe(true)
    expect(searchFoods('西红柿', 5).some((food) => food.name.includes('番茄'))).toBe(true)
    expect(searchFoods('鲈鱼', 5).some((food) => food.name.includes('鲈鱼'))).toBe(true)
    expect(searchFoods('燕麦', 5).some((food) => food.name.includes('燕麦'))).toBe(true)
  })

  it('supports pinyin initials for new standard entries', () => {
    expect(searchFoods('jxr', 5)[0].name).toContain('鸡胸')
    expect(searchFoods('ly', 20).some((food) => food.name.includes('鲈鱼'))).toBe(true)
  })

  it('filters by category and reports accurate result counts', () => {
    const results = searchFoods('', 40, '水产')
    expect(results.length).toBeGreaterThan(10)
    expect(results.every((food) => food.category === '水产')).toBe(true)
    expect(countFoods('', '水产')).toBe(FOOD_CATEGORY_COUNTS['水产'])

    const milkCount = countFoods('牛奶')
    expect(milkCount).toBeGreaterThan(5)
    expect(searchFoods('牛奶', 40, '奶制品').every((food) => food.category === '奶制品')).toBe(true)
    expect(countFoods('绝对不存在的食物xyz')).toBe(0)
    expect(searchFoods('绝对不存在的食物xyz')).toEqual([])
  })

  it('returns a varied featured list instead of the first 30 rows', () => {
    const featured = featuredFoods(30)
    expect(featured).toHaveLength(30)
    expect(new Set(featured.map((food) => food.category)).size).toBeGreaterThanOrEqual(6)
  })

  it('keeps curated values for common foods and standard values for reference entries', () => {
    const rice = FOOD_DB.find((food) => food.name === '米饭（熟）')
    expect(rice?.source).toBe('curated')
    expect(rice?.per100g.kcal).toBe(116)

    const rawRice = searchFoods('稻米', 5)[0]
    expect(rawRice.source).toBe('cfct6')
    expect(rawRice.per100g.kcal).toBe(346)
  })
})
