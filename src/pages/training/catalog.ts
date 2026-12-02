/**
 * 训练页数据源统一出口。
 * 动作库 / 有氧项目库由 src/data/exercises.ts 提供，页面组件只从这里引用，
 * 后续若数据源调整（拆包、远程下发），只需改这一处。
 */
export {
  CARDIO_ACTIVITIES,
  EQUIPMENT_LABELS,
  EXERCISES,
  MUSCLE_LABELS,
  searchExercises,
} from '../../data/exercises'

export type {
  CardioActivity,
  Equipment,
  Exercise,
  MuscleGroup,
} from '../../data/exercises'
