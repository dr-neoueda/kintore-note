import { PlusIcon } from '@/components/icons'
import { sumNutrition } from '@/domain/nutrition'
import { MEAL_TYPE_LABELS, isMainMealType, type MealEntry, type MealType } from '@/domain/types'
import styles from './MealSection.module.css'

interface MealSectionProps {
  readonly mealType: MealType
  readonly entries: readonly MealEntry[]
  /** 「食べなかった」と記録済みか。 */
  readonly isSkipped: boolean
  readonly onOpenEntry: (entry: MealEntry) => void
  readonly onAdd: () => void
  readonly onSkip: () => void
  readonly onUnskip: () => void
}

/**
 * 朝食・昼食などの1区分。
 *
 * 朝・昼・夕は「食べなかった」も選べる。記録が無いだけでは書き忘れと区別できず、
 * グラフの集計から外れてしまうため。間食は食べない日が普通なので出さない。
 */
export function MealSection({
  mealType,
  entries,
  isSkipped,
  onOpenEntry,
  onAdd,
  onSkip,
  onUnskip,
}: MealSectionProps) {
  const label = MEAL_TYPE_LABELS[mealType]
  const total = sumNutrition(entries.map((entry) => entry.nutrition))
  const canSkip = isMainMealType(mealType) && entries.length === 0 && !isSkipped

  return (
    <section className={styles.section} aria-label={label}>
      <div className={styles.header}>
        <h2 className={styles.title}>{label}</h2>
        <span className={styles.kcal}>{total.kcal} kcal</span>
      </div>

      {entries.map((entry) => (
        <button
          key={entry.id}
          type="button"
          className={styles.entry}
          onClick={() => onOpenEntry(entry)}
          aria-label={`${entry.foodName}の記録を編集`}
        >
          <span className={styles.entryName}>{entry.foodName}</span>
          <span className={styles.entryMeta}>
            {entry.grams} g · {entry.nutrition.kcal} kcal
          </span>
        </button>
      ))}

      {isSkipped && (
        <div className={styles.skipped}>
          <span className={styles.skippedLabel}>食べなかった</span>
          <button
            type="button"
            className={styles.undoButton}
            onClick={onUnskip}
            aria-label={`${label}の「食べなかった」を取り消す`}
          >
            取り消す
          </button>
        </div>
      )}

      <div className={styles.actions}>
        <button type="button" className={styles.addButton} onClick={onAdd}>
          <PlusIcon size={18} />
          {label}に追加
        </button>

        {canSkip && (
          <button
            type="button"
            className={styles.skipButton}
            onClick={onSkip}
            aria-label={`${label}は食べなかった`}
          >
            食べなかった
          </button>
        )}
      </div>
    </section>
  )
}
