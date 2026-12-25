import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { listMeasurements, saveMeasurement } from '@/data/repositories/measurementRepository'
import { getSettings, updateSettings } from '@/data/repositories/settingsRepository'
import type { DateKey } from '@/domain/date'
import type { BodyMeasurement } from '@/domain/types'
import { formatWeightKg } from '@/domain/weight'
import { useTodayKey } from '@/hooks/useTodayKey'
import { BodyMeasurementSheet } from './BodyMeasurementSheet'
import styles from './BodyMeasurementButton.module.css'

interface BodyMeasurementButtonProps {
  /** 記録する日。ホームなら今日、履歴ならその日。 */
  readonly date: DateKey
  /** その日に測った記録。測っていなければ undefined。 */
  readonly measurement: BodyMeasurement | undefined
}

/**
 * その日の体組成を出し、押すと記録シートを開くボタン。
 * ホームと履歴の詳細で、日付だけを差し替えて使う。
 */
export function BodyMeasurementButton({ date, measurement }: BodyMeasurementButtonProps) {
  const todayKey = useTodayKey()
  const [isOpen, setIsOpen] = useState(false)

  const settings = useLiveQuery(() => getSettings(), [])
  const measurements = useLiveQuery(() => listMeasurements(), [])
  const measuredDates = useMemo(
    () => new Set<DateKey>((measurements ?? []).map((entry) => entry.date)),
    [measurements],
  )

  return (
    <>
      <button
        type="button"
        className={styles.button}
        aria-label="体組成を記録"
        onClick={() => setIsOpen(true)}
      >
        {measurement === undefined ? (
          '体組成を記録'
        ) : (
          <span className={styles.value}>
            {formatWeightKg(measurement.weightKg)} kg
            {measurement.bodyFatPercent !== null && ` · ${measurement.bodyFatPercent}%`}
          </span>
        )}
      </button>

      <BodyMeasurementSheet
        isOpen={isOpen}
        initialDate={date}
        todayKey={todayKey}
        measurement={measurement}
        heightCm={settings?.heightCm ?? null}
        recordedDates={measuredDates}
        onClose={() => setIsOpen(false)}
        onSubmit={(selectedDate, values) =>
          saveMeasurement(selectedDate, values, new Date().toISOString())
        }
        onChangeHeightCm={async (heightCm) => {
          await updateSettings({ heightCm })
        }}
      />
    </>
  )
}
