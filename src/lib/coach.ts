import type {
  AdviceItem,
  BodyMetric,
  CoachReport,
  FoodEntry,
  Profile,
  ScorePart,
  Workout,
} from './types'
import { lastNDates, addDays, diffDays, startOfWeek, todayStr, weekdayCN } from './dates'
import {
  calcTargets,
  dayTotals,
  entryTotals,
  totalVolume,
  weeklyRate,
  workingSets,
} from './nutrition'
import { EXERCISES } from '../data/exercises'

/* ═══════════════════════════ 输入 ═══════════════════════════ */

export interface CoachInput {
  profile: Profile
  food: FoodEntry[] // 建议传最近 14 天
  workouts: Workout[] // 建议传最近 28 天
  metrics: BodyMetric[] // 建议传最近 60 天
  today?: string
}

export interface PlanExercise {
  exerciseId: string
  name: string
  sets: number
  reps: string
  muscle: string
}

export interface PlanDay {
  day: string // 周一 / 周二 …
  title: string // 推（胸肩三头）
  type: 'strength' | 'cardio' | 'rest'
  exercises: PlanExercise[]
  cardio?: { name: string; minutes: number }
  note?: string
}

/* ═══════════════════════════ 主分析 ═══════════════════════════ */

export function analyze(input: CoachInput): CoachReport {
  const today = input.today ?? todayStr()
  const { profile, food, workouts, metrics } = input
  const targets = calcTargets(profile)

  const last7 = lastNDates(7, today)
  const last14 = lastNDates(14, today)

  /* ── 饮食 ── */
  const foodByDate = groupBy(food, (e) => e.date)
  const loggedDays = last14.filter((d) => (foodByDate[d]?.length ?? 0) > 0)
  const kcalByDay = last14.map((d) => dayTotals(foodByDate[d] ?? []).kcal)
  const proteinByDay = last14.map((d) => dayTotals(foodByDate[d] ?? []).protein)
  const loggedKcal = last14.map((d, i) => ({ d, kcal: kcalByDay[i], ok: (foodByDate[d]?.length ?? 0) > 0 }))
  const activeDays = loggedKcal.filter((x) => x.ok)
  const avgKcal = activeDays.length
    ? activeDays.reduce((s, x) => s + x.kcal, 0) / activeDays.length
    : 0
  const avgProtein = loggedDays.length
    ? loggedDays.reduce((s, d) => s + dayTotals(foodByDate[d]).protein, 0) / loggedDays.length
    : 0
  const kcalHitDays = activeDays.filter(
    (x) => targets.kcal > 0 && Math.abs(x.kcal - targets.kcal) <= targets.kcal * 0.12,
  ).length
  const proteinHitDays = loggedDays.filter(
    (d) => targets.protein > 0 && dayTotals(foodByDate[d]).protein >= targets.protein * 0.85,
  ).length

  /* ── 训练 ── */
  const workByDate = groupBy(workouts, (w) => w.date)
  const trainDays7 = last7.filter((d) => (workByDate[d]?.length ?? 0) > 0).length
  const weekStart = startOfWeek(today)
  const weekWorkouts = workouts.filter((w) => w.date >= weekStart && w.date <= today).length
  const last14d = lastNDates(14, today)
  const workouts14 = workouts.filter((w) => last14d.includes(w.date))
  const strengthSessions = workouts14.filter((w) => w.type === 'strength')
  const cardioSessions = workouts14.filter((w) => w.type === 'cardio')
  const cardioMinutes = cardioSessions.reduce((s, w) => s + (w.cardio?.durationMin ?? 0), 0)
  const volume14 = strengthSessions.reduce((s, w) => s + totalVolume(w.exercises), 0)
  // 肌群组数（近 14 天）
  const muscleSets: Record<string, number> = {}
  for (const w of strengthSessions) {
    for (const ex of w.exercises) {
      const n = ex.sets.filter((s) => s.done).length
      muscleSets[ex.muscle] = (muscleSets[ex.muscle] ?? 0) + n
    }
  }

  /* ── 体重 ── */
  const sorted = [...metrics].filter((m) => m.weightKg).sort((a, b) => a.date.localeCompare(b.date))
  const first = sorted[0]
  const latest = sorted[sorted.length - 1]
  const weightDelta =
    first && latest && first !== latest ? (latest.weightKg as number) - (first.weightKg as number) : null
  const spanDays = first && latest ? Math.max(1, diffDays(latest.date, first.date)) : 0
  const weeklyChange = weightDelta != null && spanDays >= 3 ? (weightDelta / spanDays) * 7 : null

  /* ── 连续记录天数 ── */
  let streak = 0
  for (let i = 0; i < 60; i++) {
    const d = addDays(today, -i)
    const has = (foodByDate[d]?.length ?? 0) > 0 || (workByDate[d]?.length ?? 0) > 0
    if (has) streak++
    else if (i > 0) break
  }

  /* ── 四项评分 ── */
  const kcalRatioScore =
    targets.kcal > 0
      ? clamp01(1 - Math.abs(avgKcal - targets.kcal) / (targets.kcal * 0.25)) * 30
      : 0
  const proteinRatioScore =
    targets.protein > 0 ? clamp01(avgProtein / targets.protein) * 25 : 0

  const parts: ScorePart[] = [
    {
      id: 'diet',
      label: '饮食',
      score: Math.round(
        // 记录完整度 45% + 热量贴合度 30%（日均 vs 目标，偏差 25% 归零）+ 蛋白达标 25%
        clamp01(activeDays.length / 7) * 45 + kcalRatioScore + proteinRatioScore,
      ),
      hint:
        activeDays.length === 0
          ? '最近两周还没有饮食记录'
          : `${activeDays.length} 天有记录 · 日均 ${Math.round(avgKcal)} kcal`,
    },
    {
      id: 'training',
      label: '训练',
      score: Math.round(
        clamp01(trainDays7 / Math.max(2, profile.weeklyTarget)) * 70 +
          clamp01(Math.min(1, volume14 / 20000)) * 30,
      ),
      hint: `本周 ${trainDays7} 练，目标 ${profile.weeklyTarget} 练`,
    },
    {
      id: 'body',
      label: '体重',
      score: weightScore(weeklyChange, profile, weightDelta),
      hint:
        weeklyChange == null
          ? '多记几次体重才能看趋势'
          : `每周 ${weeklyChange > 0 ? '+' : ''}${weeklyChange.toFixed(2)} kg`,
    },
    {
      id: 'habit',
      label: '坚持',
      score: Math.round(clamp01(streak / 14) * 100),
      hint: streak >= 1 ? `已连续记录 ${streak} 天` : '今天还没记录',
    },
  ]
  const score = Math.round(parts.reduce((s, p) => s + p.score, 0) / parts.length)

  /* ── 建议 ── */
  const advice = buildAdvice({
    profile,
    targets,
    activeDays: activeDays.length,
    avgKcal,
    avgProtein,
    kcalHitDays,
    proteinHitDays,
    streak,
    trainDays7,
    strengthSessions: strengthSessions.length,
    cardioSessions: cardioSessions.length,
    cardioMinutes,
    volume14,
    muscleSets,
    weeklyChange,
    weightDelta,
    loggedDays: loggedDays.length,
  })

  return {
    score,
    parts,
    advice,
    stats: {
      daysLogged: loggedDays.length,
      workouts: workouts14.length,
      weekWorkouts,
      avgKcal: Math.round(avgKcal),
      avgProtein: Math.round(avgProtein),
      weightDelta,
      streak,
    },
  }
}

/* ═══════════════════════════ 建议规则 ═══════════════════════════ */

interface AdviceCtx {
  profile: Profile
  targets: ReturnType<typeof calcTargets>
  activeDays: number
  avgKcal: number
  avgProtein: number
  kcalHitDays: number
  proteinHitDays: number
  streak: number
  trainDays7: number
  strengthSessions: number
  cardioSessions: number
  cardioMinutes: number
  volume14: number
  muscleSets: Record<string, number>
  weeklyChange: number | null
  weightDelta: number | null
  loggedDays: number
}

function buildAdvice(c: AdviceCtx): AdviceItem[] {
  const out: AdviceItem[] = []
  const { profile, targets } = c
  const rate = weeklyRate(profile.goal, profile.weightKg)

  /* 1. 数据不足 */
  if (c.activeDays < 3) {
    out.push({
      id: 'need-data',
      level: 'info',
      icon: 'ClipboardList',
      title: '先把记录记满 3 天',
      body: '数据太少，暂时给不出靠谱判断。连续记 3 天饮食 + 1 次训练，我就能开始给你算趋势了。',
      action: { label: '去记录饮食', tab: 'food' },
    })
  }

  /* 2. 热量缺口方向 */
  if (c.activeDays >= 3 && c.avgKcal > 0 && targets.kcal > 0) {
    const diff = c.avgKcal - targets.kcal
    const pctDiff = diff / targets.kcal
    if (profile.goal === 'lose') {
      if (pctDiff > 0.1) {
        out.push({
          id: 'kcal-over',
          level: 'warn',
          icon: 'Flame',
          title: `平均每天多吃 ${Math.round(diff)} 千卡`,
          body: `近两周平均摄入 ${Math.round(c.avgKcal)} kcal，目标是 ${targets.kcal}。按这个节奏，减脂会明显变慢。建议先减掉一份主食或一勺油，而不是硬饿。`,
          action: { label: '看饮食记录', tab: 'food' },
        })
      } else if (pctDiff < -0.2) {
        out.push({
          id: 'kcal-too-low',
          level: 'bad',
          icon: 'TriangleAlert',
          title: '吃得太少了，容易掉肌肉',
          body: `平均只有 ${Math.round(c.avgKcal)} kcal，比目标低 ${Math.abs(Math.round(pctDiff * 100))}%。长期大幅缺口会降低代谢、掉肌肉，还会影响训练状态。建议每天至少吃到 ${Math.round(targets.bmr * 1.1)} kcal。`,
        })
      } else {
        out.push({
          id: 'kcal-good',
          level: 'good',
          icon: 'CircleCheck',
          title: '热量控制得不错',
          body: `近两周日均 ${Math.round(c.avgKcal)} kcal，和目标 ${targets.kcal} 差 ${Math.abs(Math.round(diff))} kcal。保持这个节奏，配合每周 ${rate.toFixed(2)}kg 左右的下降是健康的。`,
        })
      }
    } else if (profile.goal === 'gain') {
      if (pctDiff < -0.05) {
        out.push({
          id: 'kcal-under-gain',
          level: 'warn',
          icon: 'Flame',
          title: '增肌期吃不够',
          body: `平均 ${Math.round(c.avgKcal)} kcal，低于目标 ${targets.kcal}。增肌需要热量盈余，建议每天加一份主食 + 一份蛋白（约 300 kcal）。`,
        })
      } else if (pctDiff > 0.2) {
        out.push({
          id: 'kcal-over-gain',
          level: 'warn',
          icon: 'Flame',
          title: '盈余过大，容易涨脂肪',
          body: `比目标多 ${Math.round(diff)} kcal/天。增肌期盈余控制在 10~15%（约 ${Math.round(targets.tdee * 0.12)} kcal）就够，多出来的部分大多是脂肪。`,
        })
      }
    }
  }

  /* 3. 蛋白质 */
  if (c.activeDays >= 2) {
    if (c.avgProtein < targets.protein * 0.8) {
      out.push({
        id: 'protein-low',
        level: 'warn',
        icon: 'Beef',
        title: `蛋白质差 ${Math.round(targets.protein - c.avgProtein)}g`,
        body: `目标 ${targets.protein}g，最近平均只有 ${Math.round(c.avgProtein)}g。加 2 个鸡蛋 + 200g 鸡胸 + 一杯牛奶，基本就能补齐；减脂期蛋白质不够最容易掉肌肉。`,
      })
    } else if (c.proteinHitDays >= 5) {
      out.push({
        id: 'protein-good',
        level: 'good',
        icon: 'Beef',
        title: '蛋白质吃得很到位',
        body: `近两周有 ${c.proteinHitDays} 天达到目标 85% 以上（目标 ${targets.protein}g），肌肉合成条件很好，保持。`,
      })
    }
  }

  /* 4. 训练频率 */
  if (c.trainDays7 === 0) {
    out.push({
      id: 'no-training',
      level: 'bad',
      icon: 'Dumbbell',
      title: '本周还一次没练',
      body: `目标是每周 ${profile.weeklyTarget} 练。哪怕今天只做 20 分钟（3 个动作 × 3 组），也能保住训练习惯。`,
      action: { label: '开始训练', tab: 'training' },
    })
  } else if (c.trainDays7 < profile.weeklyTarget) {
    out.push({
      id: 'training-gap',
      level: 'warn',
      icon: 'Dumbbell',
      title: `本周 ${c.trainDays7}/${profile.weeklyTarget} 练，还差 ${profile.weeklyTarget - c.trainDays7} 次`,
      body: profile.goal === 'lose'
        ? '减脂期力量训练是保住肌肉的关键，剩下几天哪怕每次 30 分钟也值得。'
        : '增肌靠的是周总训练量，把剩下几次补齐比单次练到力竭更有效。',
      action: { label: '去训练', tab: 'training' },
    })
  } else {
    out.push({
      id: 'training-good',
      level: 'good',
      icon: 'Dumbbell',
      title: `本周 ${c.trainDays7} 练，达标了`,
      body: `近两周力量 ${c.strengthSessions} 次、有氧 ${c.cardioSessions} 次，总容量 ${Math.round(c.volume14 / 1000)} 吨。训练量在正轨上。`,
    })
  }

  /* 5. 肌群覆盖 */
  const muscleEntries = Object.entries(c.muscleSets).sort((a, b) => b[1] - a[1])
  if (muscleEntries.length >= 2 && c.strengthSessions >= 2) {
    const top = muscleEntries[0]
    const totalSets = muscleEntries.reduce((s, [, n]) => s + n, 0)
    const topShare = top[1] / totalSets
    if (topShare > 0.5 && totalSets >= 12) {
      out.push({
        id: 'muscle-imbalance',
        level: 'warn',
        icon: 'Scale',
        title: `训练偏向「${MUSCLE_CN[top[0]] ?? top[0]}」`,
        body: `近两周 ${Math.round(topShare * 100)}% 的组数都练在同一个部位。长期偏科容易体态失衡，建议把 ${weakestMuscle(c.muscleSets)} 的组数补到每周 10 组以上。`,
      })
    }
  }

  /* 6. 有氧 */
  if (profile.goal === 'lose') {
    if (c.cardioMinutes < 30 && c.strengthSessions >= 2) {
      out.push({
        id: 'cardio-low',
        level: 'info',
        icon: 'HeartPulse',
        title: '有氧偏少',
        body: `近两周有氧只有 ${c.cardioMinutes} 分钟。减脂建议每周 150 分钟中等强度有氧（快走/慢跑），可以放在力量训练之后做 20~30 分钟。`,
      })
    } else if (c.cardioMinutes > 300 && c.strengthSessions <= 2) {
      out.push({
        id: 'cardio-high',
        level: 'warn',
        icon: 'HeartPulse',
        title: '有氧偏多，力量训练被挤压',
        body: `有氧 ${c.cardioMinutes} 分钟但力量只有 ${c.strengthSessions} 次。减脂期建议「力量优先、有氧辅助」，否则容易掉肌肉、代谢下降。`,
      })
    }
  }

  /* 7. 体重趋势 */
  if (c.weeklyChange != null && c.weightDelta != null) {
    const wc = c.weeklyChange
    if (profile.goal === 'lose') {
      if (wc > -rate * 0.3) {
        out.push({
          id: 'weight-stall',
          level: 'warn',
          icon: 'TrendingDown',
          title: wc >= 0 ? '体重没有下降' : '体重下降太慢',
          body: `近期每周变化 ${wc > 0 ? '+' : ''}${wc.toFixed(2)}kg，目标是 -${rate.toFixed(2)}kg/周。先确认记录是否准确（尤其油、调料、外卖份量），再考虑减少 150~200 kcal 或增加 2 次有氧。`,
        })
      } else if (wc < -rate * 1.8) {
        out.push({
          id: 'weight-fast',
          level: 'warn',
          icon: 'TrendingDown',
          title: '掉秤太快了',
          body: `每周 -${Math.abs(wc).toFixed(2)}kg，超健康区间（-${rate.toFixed(2)}kg）不少。掉太快大概率是水和肌肉，建议把热量目标提高 200 kcal。`,
        })
      } else {
        out.push({
          id: 'weight-good',
          level: 'good',
          icon: 'TrendingDown',
          title: '减脂速度刚好',
          body: `每周 -${Math.abs(wc).toFixed(2)}kg，在健康区间内。按这个速度，${weeksToGoal(profile, wc)} 周左右能到目标 ${profile.goalWeightKg}kg。`,
        })
      }
    } else if (profile.goal === 'gain') {
      if (wc < rate * 0.3) {
        out.push({
          id: 'gain-slow',
          level: 'warn',
          icon: 'TrendingUp',
          title: '体重涨得太慢',
          body: `每周 +${wc.toFixed(2)}kg，低于增肌目标 +${rate.toFixed(2)}kg。每天加 200~300 kcal（一碗米饭 + 一杯牛奶）会更容易。`,
        })
      } else if (wc > rate * 2.2) {
        out.push({
          id: 'gain-fast',
          level: 'warn',
          icon: 'TrendingUp',
          title: '涨太快，脂肪比例偏高',
          body: `每周 +${wc.toFixed(2)}kg，建议把盈余收窄到每天 200 kcal 左右，多出来的部分是脂肪。`,
        })
      } else {
        out.push({
          id: 'gain-good',
          level: 'good',
          icon: 'TrendingUp',
          title: '增肌速度合理',
          body: `每周 +${wc.toFixed(2)}kg，脂肪增长可控。继续保持训练量，重量每周加一点。`,
        })
      }
    }
  }

  /* 8. 记录习惯 */
  if (c.streak >= 7) {
    out.push({
      id: 'streak',
      level: 'good',
      icon: 'Flame',
      title: `连续记录 ${c.streak} 天`,
      body: '记录本身就是最有用的能力，坚持住。',
    })
  } else if (c.activeDays >= 3 && c.activeDays < 7) {
    out.push({
      id: 'logging',
      level: 'info',
      icon: 'NotebookPen',
      title: '记录不太连续',
      body: `近 14 天记了 ${c.activeDays} 天。漏记的日子往往正是吃多的日子，尽量睡前补一张照片。`,
    })
  }

  /* 9. 上限 */
  const order = { bad: 0, warn: 1, info: 2, good: 3 } as const
  return out
    .sort((a, b) => order[a.level] - order[b.level])
    .slice(0, 6)
}

const MUSCLE_CN: Record<string, string> = {
  chest: '胸',
  back: '背',
  legs: '腿',
  glutes: '臀',
  shoulders: '肩',
  arms: '手臂',
  core: '核心',
  fullbody: '全身',
}

function weakestMuscle(m: Record<string, number>): string {
  const all = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core']
  const sorted = all.sort((a, b) => (m[a] ?? 0) - (m[b] ?? 0))
  return MUSCLE_CN[sorted[0]] ?? '薄弱部位'
}

function weeksToGoal(p: Profile, weeklyChange: number): number {
  if (!weeklyChange || p.goal !== 'lose') return 0
  const diff = p.weightKg - p.goalWeightKg
  if (diff <= 0) return 0
  return Math.max(1, Math.round(diff / Math.abs(weeklyChange)))
}

/* ═══════════════════════════ 周计划生成 ═══════════════════════════ */

const SCHEDULES: Record<number, string[]> = {
  2: ['周二', '周五'],
  3: ['周一', '周三', '周五'],
  4: ['周一', '周二', '周四', '周五'],
  5: ['周一', '周二', '周三', '周五', '周六'],
  6: ['周一', '周二', '周三', '周四', '周五', '周六'],
}

const SPLITS: Record<number, { title: string; focus: string[] }[]> = {
  2: [
    { title: '全身 A', focus: ['legs', 'chest', 'back', 'core'] },
    { title: '全身 B', focus: ['glutes', 'shoulders', 'back', 'arms'] },
  ],
  3: [
    { title: '推 · 胸肩三头', focus: ['chest', 'shoulders', 'arms'] },
    { title: '拉 · 背二头', focus: ['back', 'arms'] },
    { title: '腿 · 下肢核心', focus: ['legs', 'glutes', 'core'] },
  ],
  4: [
    { title: '上肢 A', focus: ['chest', 'back'] },
    { title: '下肢 A', focus: ['legs', 'glutes'] },
    { title: '上肢 B', focus: ['shoulders', 'arms'] },
    { title: '下肢 B', focus: ['legs', 'glutes', 'core'] },
  ],
  5: [
    { title: '胸 + 三头', focus: ['chest', 'arms'] },
    { title: '背 + 二头', focus: ['back', 'arms'] },
    { title: '腿 + 臀', focus: ['legs', 'glutes'] },
    { title: '肩 + 核心', focus: ['shoulders', 'core'] },
    { title: '全身 + 有氧', focus: ['fullbody'] },
  ],
  6: [
    { title: '推 A', focus: ['chest', 'shoulders', 'arms'] },
    { title: '拉 A', focus: ['back', 'arms'] },
    { title: '腿 A', focus: ['legs', 'glutes'] },
    { title: '推 B', focus: ['chest', 'shoulders'] },
    { title: '拉 B', focus: ['back', 'arms'] },
    { title: '腿 B', focus: ['legs', 'core'] },
  ],
}

export function buildWeeklyPlan(profile: Profile): PlanDay[] {
  const n = Math.max(2, Math.min(6, profile.weeklyTarget || 3))
  const days = SCHEDULES[n]
  const split = SPLITS[n]
  const plan: PlanDay[] = []
  // 记录整周已选动作，让 4 练（上下肢 A/B）和 6 练（推拉腿 A/B）优先轮换不同动作
  const usedWeek = new Set<string>()

  days.forEach((day, i) => {
    const s = split[i % split.length]
    const exercises: PlanExercise[] = []
    const usedDay = new Set<string>()
    for (const muscle of s.focus) {
      const need = muscle === 'core' || muscle === 'arms' ? 1 : 2
      const freshCompound = EXERCISES.filter(
        (e) =>
          e.muscle === muscle &&
          !usedDay.has(e.id) &&
          !usedWeek.has(e.id) &&
          (e.compound || s.focus.length <= 2),
      )
      const freshAny = EXERCISES.filter(
        (e) => e.muscle === muscle && !usedDay.has(e.id) && !usedWeek.has(e.id),
      )
      const fallback = EXERCISES.filter((e) => e.muscle === muscle && !usedDay.has(e.id))

      const pool: typeof EXERCISES = [...freshCompound]
      for (const item of freshAny) {
        if (!pool.some((x) => x.id === item.id)) pool.push(item)
      }
      for (const item of fallback) {
        if (!pool.some((x) => x.id === item.id)) pool.push(item)
      }

      const picks = pool.slice(0, need)
      for (const p of picks) {
        if (usedDay.has(p.id)) continue
        usedDay.add(p.id)
        usedWeek.add(p.id)
        exercises.push({
          exerciseId: p.id,
          name: p.name,
          sets: p.defaultSets,
          reps: String(p.defaultReps),
          muscle: MUSCLE_CN[p.muscle] ?? p.muscle,
        })
      }
    }
    plan.push({
      day,
      title: s.title,
      type: 'strength',
      exercises: exercises.slice(0, 6),
      note:
        i === 0
          ? '每次在能完成次数的前提下，尝试比上次多 2.5kg 或多做 1 次'
          : undefined,
    })
  })

  // 减脂目标：优先在非力量训练日补最多 2 天有氧
  if (profile.goal === 'lose') {
    const cardioDays = ['周三', '周日', '周六', '周四', '周二'].filter((d) => !days.includes(d))
    for (const d of cardioDays.slice(0, 2)) {
      plan.push({
        day: d,
        title: '有氧 · 恢复',
        type: 'cardio',
        exercises: [],
        cardio: { name: '慢跑 / 快走', minutes: 30 },
        note: '中等强度，能说话但微喘；放在力量训练之后更好',
      })
    }
  }

  // 休息日
  const allDays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
  for (const d of allDays) {
    if (!plan.some((p) => p.day === d)) {
      plan.push({ day: d, title: '休息 / 散步', type: 'rest', exercises: [] })
    }
  }
  const order = (p: PlanDay) => allDays.indexOf(p.day)
  return plan.sort((a, b) => order(a) - order(b))
}

/** 今天的计划 */
export function todayPlan(plan: PlanDay[], date = todayStr()): PlanDay | undefined {
  const wd = weekdayCN(date)
  return plan.find((p) => p.day === wd)
}

/* ═══════════════════════════ 给大模型的上下文 ═══════════════════════════ */

export function buildCoachContext(input: CoachInput): string {
  const r = analyze(input)
  const t = calcTargets(input.profile)
  const p = input.profile
  return [
    `性别：${p.sex === 'male' ? '男' : '女'}，年龄 ${p.age}，身高 ${p.heightCm}cm，体重 ${p.weightKg}kg，目标 ${p.goal === 'lose' ? '减脂' : p.goal === 'gain' ? '增肌' : '维持'}（目标体重 ${p.goalWeightKg}kg）`,
    `BMR ${t.bmr}kcal，TDEE ${t.tdee}kcal，每日目标 ${t.kcal}kcal（蛋白 ${t.protein}g / 碳水 ${t.carbs}g / 脂肪 ${t.fat}g）`,
    `近 14 天记录 ${r.stats.daysLogged} 天，平均摄入 ${r.stats.avgKcal}kcal、蛋白 ${r.stats.avgProtein}g`,
    `近 14 天训练 ${r.stats.workouts} 次，本周 ${r.parts[1].hint}`,
    r.stats.weightDelta != null ? `体重变化 ${r.stats.weightDelta > 0 ? '+' : ''}${r.stats.weightDelta.toFixed(1)}kg` : '体重记录不足',
    `连续记录 ${r.stats.streak} 天`,
  ].join('\n')
}

/* ═══════════════════════════ 工具 ═══════════════════════════ */

function groupBy<T>(list: T[], key: (t: T) => string): Record<string, T[]> {
  const out: Record<string, T[]> = {}
  for (const item of list) {
    const k = key(item)
    ;(out[k] ||= []).push(item)
  }
  return out
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n))
}

function weightScore(
  weeklyChange: number | null,
  profile: Profile,
  delta: number | null,
): number {
  if (weeklyChange == null) return 45
  if (profile.goal === 'maintain') return Math.abs(weeklyChange) < 0.3 ? 90 : 55
  const target = weeklyRate(profile.goal, profile.weightKg) * (profile.goal === 'lose' ? -1 : 1)
  const err = Math.abs(weeklyChange - target)
  if (err < 0.15) return 95
  if (err < 0.4) return 75
  if (err < 0.8) return 55
  void delta
  return 30
}

export { entryTotals, workingSets }
