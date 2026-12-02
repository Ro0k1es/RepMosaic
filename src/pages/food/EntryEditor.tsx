import { useEffect, useState } from 'react'
import { Trash } from 'lucide-react'
import {
  Btn,
  Card,
  ConfirmSheet,
  Field,
  Segmented,
  Sheet,
  Stepper,
  TextInput,
  useToast,
} from '../../components/ui'
import { deleteFoodEntry, updateFoodEntry } from '../../lib/db'
import { fmtTime } from '../../lib/dates'
import { MEAL_LABELS, type FoodEntry, type MealType } from '../../lib/types'
import { fmt0, fmt1 } from '../../lib/nutrition'
import {
  MEAL_ORDER,
  applyGrams,
  editableFromItem,
  entryTitle,
  toFoodItem,
  type EditableItem,
} from './foodMath'

/**
 * 编辑已有记录：改餐次、改菜名、改每项克数（按每 100g 系数联动重算）、删单项、删整条。
 */
export default function EntryEditor({
  entry,
  onClose,
}: {
  entry: FoodEntry | null
  onClose: () => void
}) {
  const toast = useToast()
  const [meal, setMeal] = useState<MealType>('lunch')
  const [items, setItems] = useState<EditableItem[]>([])
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // 每次换一条记录都重新按原值初始化（每 100g 系数在此时锁定）
  useEffect(() => {
    if (!entry) return
    setMeal(entry.meal)
    setItems(entry.items.map(editableFromItem))
    setConfirmDelete(false)
    setSaving(false)
    setDeleting(false)
  }, [entry])

  const kcal = items.reduce((sum, it) => sum + it.kcal, 0)

  const save = async () => {
    if (!entry?.id) return
    if (!items.length) {
      toast('至少保留一项食物，或者删掉整条记录')
      return
    }
    setSaving(true)
    try {
      await updateFoodEntry(entry.id, { meal, items: items.map(toFoodItem) })
      toast('已更新这一条记录')
      onClose()
    } catch {
      toast('保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  const removeEntry = async () => {
    if (!entry?.id) return
    // 删除期间保持弹层关闭，避免确认层关掉后又闪一下编辑层
    setDeleting(true)
    try {
      await deleteFoodEntry(entry.id)
      toast('已删除这条记录')
      onClose()
    } catch {
      toast('删除失败，请重试')
      setDeleting(false)
    }
  }

  return (
    <>
      <Sheet
        open={!!entry && !confirmDelete && !deleting}
        onClose={onClose}
        title="编辑记录"
        footer={
          <>
            <Btn block variant="quiet" onClick={onClose} disabled={saving}>
              取消
            </Btn>
            <Btn
              block
              variant="primary"
              onClick={save}
              disabled={saving || items.length === 0}
            >
              {saving ? '保存中…' : '保存'}
            </Btn>
          </>
        }
      >
        {entry && (
          <>
            <div className="row gap12">
              {entry.photo && (
                <img
                  src={entry.photo}
                  alt=""
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 12,
                    objectFit: 'cover',
                    flexShrink: 0,
                    background: 'var(--surface-2)',
                  }}
                />
              )}
              <div className="grow">
                <div className="row gap8">
                  <span className="pill brand">{MEAL_LABELS[meal]}</span>
                  <span className="small bold ellipsis">{entryTitle(items.map(toFoodItem))}</span>
                </div>
                <div className="tiny mute num" style={{ marginTop: 3 }}>
                  记录于 {fmtTime(entry.createdAt)} · 合计 {fmt0(kcal)} kcal
                </div>
              </div>
            </div>

            <Field label="所属餐次">
              <Segmented
                options={MEAL_ORDER.map((m) => ({ value: m, label: MEAL_LABELS[m] }))}
                value={meal}
                onChange={setMeal}
              />
            </Field>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {items.map((it, i) => (
                <Card key={i} className="flat" style={{ padding: 12 }}>
                  <div className="row gap8">
                    <div className="grow" style={{ minWidth: 0 }}>
                      <TextInput
                        value={it.name}
                        onChange={(v) =>
                          setItems((prev) =>
                            prev.map((item, idx) => (idx === i ? { ...item, name: v } : item)),
                          )
                        }
                        placeholder="食物名称"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((_, idx) => idx !== i))}
                      aria-label={`删除 ${it.name}`}
                      style={{
                        width: 40,
                        height: 40,
                        flexShrink: 0,
                        borderRadius: 12,
                        background: 'var(--red-soft)',
                        color: 'var(--red)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Trash size={16} />
                    </button>
                  </div>

                  <div className="row between gap12" style={{ marginTop: 10 }}>
                    <div style={{ width: 168 }}>
                      <Stepper
                        value={it.grams}
                        onChange={(g) =>
                          setItems((prev) =>
                            prev.map((item, idx) => (idx === i ? applyGrams(item, g) : item)),
                          )
                        }
                        step={10}
                        min={0}
                        max={5000}
                        suffix="g"
                      />
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="num bold">{fmt0(it.kcal)}</div>
                      <div className="tiny mute">kcal</div>
                    </div>
                  </div>

                  <div className="tiny mute num" style={{ marginTop: 8 }}>
                    蛋白 {fmt1(it.protein)} · 碳水 {fmt1(it.carbs)} · 脂肪 {fmt1(it.fat)} g
                  </div>
                </Card>
              ))}
            </div>

            {items.length === 0 && (
              <div className="tiny mute center" style={{ lineHeight: 1.6 }}>
                这条记录里的食物都被删掉了。
                <br />
                保存不了空记录，可以「删除整条记录」。
              </div>
            )}

            <div className="center">
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="small"
                style={{
                  color: 'var(--red)',
                  fontWeight: 600,
                  minHeight: 40,
                  padding: '8px 12px',
                }}
              >
                删除整条记录
              </button>
            </div>
          </>
        )}
      </Sheet>

      <ConfirmSheet
        open={confirmDelete}
        title="删除这条记录？"
        desc={
          entry
            ? `「${entryTitle(entry.items)}」一共 ${entry.items.length} 项，删除后无法恢复。`
            : undefined
        }
        okText="删除"
        danger
        onOk={removeEntry}
        onClose={() => setConfirmDelete(false)}
      />
    </>
  )
}
