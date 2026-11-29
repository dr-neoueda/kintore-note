# データモデル

保存先は端末内の IndexedDB（Dexie 経由）。スキーマ定義は `src/data/db.ts`。

## テーブル

### 同梱している食品データ（DB ではない）

| ファイル | 件数 | 出典 |
|---|---|---|
| `src/data/foodComposition.json` | 2,538 | 日本食品標準成分表（八訂）増補2023年（文部科学省）|
| `src/data/storeFoods.json` | 169 | Open Food Facts（ODbL）・業務スーパー |
| `src/domain/derivedFoods.ts` | 1 | 成分表に無い調理法の見積もり（元の食品番号 + 変化率）|
| `src/data/dishes.json` | 174 | 外食の料理。成分表の食材から積み上げて見積もる（scripts/buildDishes.py）|

どれも読み取り専用で、バックアップには含めない（アプリに入っているため）。
記録する側は、記録した時点の栄養価を焼き付けて持つ。

見積もり食品は `<元の食品番号>y` のような id を持ち、`estimateNote` に導出根拠を入れる。
料理は `dish-<名前>` の id を持つ。どちらも成分表そのままの値と混ざらないよう、画面でも断りを出す。

料理の栄養価は数値を直接書かず、レシピ（scripts/dishRecipes.py）から計算する。
あとから「なぜこの値か」を追えるようにするため。汁物は水を材料に含めないと
100gあたりが原液のような値になるので、`{"water": True}` で重さだけを足す。

### exercises（種目マスタ）

| 項目 | 型 | 説明 |
|---|---|---|
| id | number | 自動採番 |
| name | string | 種目名。**重複不可** |
| muscleGroup | MuscleGroup | chest / back / shoulders / arms / legs / core / other |
| equipment | EquipmentType | dumbbell / bodyweight / other |
| dumbbellCount | 1 \| 2 | 同時に使うダンベルの数。片手ずつか両手に1個ずつかの区別 |
| muscleArchitecture | 'parallel' \| 'pennate' | 平行筋／羽状筋。既定の回数レンジの根拠 |
| target | ProgressionTarget | `{ repsMin, repsMax, sets }`。重量を上げる基準 |
| restSec | number | この種目のセット間休憩の目安（秒） |
| referenceUrl | string \| null | フォーム確認用の参照先。null なら種目名での YouTube 検索 |
| isArchived | boolean | 一覧から隠しているか |
| createdAt | string | ISO 8601 |

索引: `++id, &name, muscleGroup`

`isArchived` は索引に含めない。IndexedDB は boolean をキーにできないため。

### workouts（1日のセッション）

| 項目 | 型 | 説明 |
|---|---|---|
| id | number | 自動採番 |
| date | string | `YYYY-MM-DD`（ローカル日付）。**重複不可** |
| note | string | その日のメモ |
| bodyWeightKg | number \| null | v8 より前の体重。以後は measurements に持つ（互換のため残置）|
| startedAt | string | ISO 8601 |
| finishedAt | string \| null | 現状は未使用（将来の拡張用） |

索引: `++id, &date`

`date` を一意にすることで「1日1ワークアウト」を保証している。

### sets（1セットの記録）

| 項目 | 型 | 説明 |
|---|---|---|
| id | number | 自動採番 |
| workoutId | number | 所属するワークアウト |
| exerciseId | number | 種目 |
| order | number | ワークアウト内での並び順（1 始まりの連番） |
| weightKg | number | **ダンベル片手あたり**の重量。自重種目は 0 |
| reps | number | 回数（1 以上の整数） |
| rpe | number \| null | 1〜10。未入力は null |
| restSec | number \| null | 直前のセットからの休憩秒数（実測） |
| restTargetSec | number \| null | このセットの後に取る休憩の目安。null なら種目の設定を使う |
| isWarmup | boolean | ウォームアップか |
| recordedAt | string | ISO 8601 |

索引: `++id, workoutId, exerciseId, [workoutId+order], [exerciseId+recordedAt]`

### templates（メニュー）

| 項目 | 型 | 説明 |
|---|---|---|
| id | number | 自動採番 |
| name | string | メニュー名 |
| note | string | メモ |
| order | number | 並び順 |
| items | TemplateItem[] | 種目の構成（ドキュメント内に埋め込み） |

`TemplateItem` = `{ exerciseId, targetSets, targetReps, targetWeightKg }`

件数が少なく単独で検索する必要もないため、別テーブルにせず埋め込んでいる。

索引: `++id, order`

### meals（食事の記録）

| 項目 | 型 | 説明 |
|---|---|---|
| id | number | 自動採番 |
| date | string | 'YYYY-MM-DD' |
| mealType | MealType | breakfast / lunch / dinner / snack |
| foodId | string | 成分表の食品番号、または 'custom:&lt;id&gt;' |
| foodName | string | 記録時点の食品名 |
| grams | number | 食べた量 |
| nutrition | Nutrition | **食べた量ぶんの栄養価**。記録時点の値を焼き付ける |
| order | number | 同じ日・同じ区分での並び順 |
| recordedAt | string | ISO 8601 |

索引: `++id, date, [date+mealType]`

### skippedMeals（食べなかった食事）

| 項目 | 型 | 説明 |
|---|---|---|
| id | number | 自動採番 |
| date | string | 'YYYY-MM-DD' |
| mealType | MainMealType | breakfast / lunch / dinner（間食は持たない） |
| recordedAt | string | ISO 8601 |

索引: `++id, date, &[date+mealType]`

1日・1区分に1件。記録が無いのが「食べなかった」のか「書き忘れ」なのかを区別するために持つ。
同じ区分に食べた記録（meals）がある状態は作らない。`addMealEntry` は同じ区分の行を消してから記録し、
`markMealSkipped` は食べた記録がある区分を拒む。万一同居していたら、集計では食べた方を採る。

朝昼夕すべてが meals か skippedMeals で埋まっている日を「そろった日」とし、
グラフの分析はそろった日だけで行う（`src/features/meals/mealDays.ts`）。

### customFoods（マイ食品）

| 項目 | 型 | 説明 |
|---|---|---|
| id | number | 自動採番 |
| name | string | 食品名。**重複不可** |
| basisGrams | number | nutrition が何 g 分の値か（例: 1食30g当たりなら 30） |
| nutrition | Nutrition | 基準量あたりの栄養価 |
| isArchived | boolean | 一覧から隠しているか |
| createdAt | string | ISO 8601 |

索引: `++id, &name`

### measurements（体組成）

| 項目 | 型 | 説明 |
|---|---|---|
| id | number | 自動採番 |
| date | string | 'YYYY-MM-DD'。**重複不可**（1日1件） |
| weightKg | number | 体重 |
| bodyFatPercent | number \| null | 体脂肪率 |
| muscleMassKg | number \| null | 筋肉量 |
| visceralFatLevel | number \| null | 内臓脂肪レベル |
| basalMetabolicRateKcal | number \| null | 基礎代謝量。収支の計算に使う |
| recordedAt | string | ISO 8601 |

索引: `++id, &date`

### cardioSessions（有酸素運動）

| 項目 | 型 | 説明 |
|---|---|---|
| id | number | 自動採番 |
| date | string | 'YYYY-MM-DD'。時計の記録は走り始めた場所の現地の日付 |
| activity | CardioActivity | running / walking / cycling / calisthenics |
| distanceKm | number | 距離（自重トレは 0） |
| durationSec | number | 所要時間。時計の記録は止めていた時間を除いたタイマー時間 |
| intensity | CardioIntensity \| null | 自重トレの強度。距離のある運動では null |
| note | string | メモ |
| recordedAt | string | ISO 8601 |
| device | DeviceRunSummary \| null | 時計の FIT から読み込んだ要約。手で入れた記録は null |

索引: `++id, date, device.startedAt`（開始時刻で同じランの二重の読み込みを見分ける）

`DeviceRunSummary`（`src/domain/run/runTypes.ts`）:

| 項目 | 型 | 説明 |
|---|---|---|
| startedAt | string | 開始時刻（UTC の ISO 8601） |
| elapsedSec | number | 止めていた時間も含めた経過時間 |
| deviceName | string \| null | 機種名（例: Suunto Run） |
| kcal | number \| null | 時計の消費エネルギー。収支ではこちらを優先する |
| avgHeartRate / maxHeartRate | number \| null | 平均・最高心拍 |
| ascentM | number \| null | 獲得標高 |
| trainingEffect | number \| null | Suunto のトレーニング効果（PTE、1〜5） |
| recoveryTimeSec | number \| null | 回復時間 |
| vo2max | number \| null | 推定 VO2max |
| feeling | number \| null | 気分（1 最悪〜5 最高） |
| hrZoneSec | number[] \| null | 心拍ゾーン1〜5の時間（秒） |
| metersPerBeat | number \| null | 1拍あたりの距離（取り込み時に計算） |
| bestEfforts | { '1k', '5k', '10k': number \| null } | そのランの中の最速区間（秒。取り込み時に1秒の分解能で計算） |

### runDetails（時計のランの詳細）

| 項目 | 型 | 説明 |
|---|---|---|
| sessionId | number | 対応する cardioSessions の id（主キー） |
| splits | RunSplit[] | 1 km ごとの区間 `{ distanceM, timerSec, avgHeartRate }`。最後は端数 |
| laps | RunLap[] | 時計のラップ `{ distanceM, timerSec, avgHeartRate, trigger }` |
| samples | RunSample[] | 5秒ごとに間引いた点 `{ timerSec, distanceM, speedMps, heartRate, altitudeM }`。速度は直近30秒の平均 |
| route | RoutePoint[] | 5秒ごとの位置 `{ latDeg, lonDeg }`（小数5桁） |

索引: `sessionId`

点の量が多いので記録とは別のテーブルに置き、一覧の読み込みを軽く保つ。
記録を消すと同じトランザクションで詳細も消える。1秒ごとの生データと元の FIT は保存しない
（1回あたり 50〜100 KB に収める。元のファイルは Suunto アプリからいつでも書き出せる）。

### mealTemplates（献立）

| 項目 | 型 | 説明 |
|---|---|---|
| id | number | 自動採番 |
| name | string | 献立の名前 |
| order | number | 並び順 |
| items | MealTemplateItem[] | `{ foodId, foodName, grams, nutrition }`。件数が少ないため埋め込む |

索引: `++id, order`

### backupTargets（書き出し先・単一レコード）

| 項目 | 型 | 説明 |
|---|---|---|
| id | 1 | 固定値 |
| handle | FileSystemFileHandle | 覚えている書き出し先 |

索引: `id`

端末とブラウザに紐づき JSON にできないため、**バックアップの中身には含めない**。

### settings（設定・単一レコード）

| 項目 | 型 | 説明 |
|---|---|---|
| id | 1 | 固定値 |
| dumbbellStepsKg | number[] | 設定できる重量の段階（昇順・重複なし） |
| lastBackupAt | string \| null | 最終バックアップ日時 |
| backupReminderDays | number | この日数を超えたら警告する |
| restSecByMuscleGroup | Record<MuscleGroup, number> | 部位ごとの既定の休憩秒数。新規種目の初期値 |
| isRestAlarmEnabled | boolean | 休憩終了を音で知らせるか。有効な間は休憩中の画面点灯も行う |
| restAlarmDurationSec | number | アラームを鳴らし続ける長さ（秒）|
| nutritionTarget | NutritionTarget | 1日の目標（kcal / P / F / C） |
| heightCm | number \| null | 身長。BMI に使う。日々変わらないので測定ごとには持たない |

索引: `id`

## スキーマのバージョン

| version | 変更内容 |
|---|---|
| 1 | 初版 |
| 2 | 種目に `target`（重量を上げる基準）を追加。既存レコードは移行時に既定値 8〜12回×3セット で埋める |
| 3 | 種目に `muscleArchitecture` と `restSec` を追加。分類は種目名から解決し、回数レンジは**利用者が変更していない場合のみ**構造別の既定値へ置き換える |
| 4 | 種目に `referenceUrl` を追加。既存レコードは null（＝検索にフォールバック） |
| 12 | `skippedMeals`（食べなかった食事）を追加。既存のテーブルは変えていない |
| 13 | `cardioSessions` に `device`（時計の要約）と `device.startedAt` の索引、`runDetails`（時計のランの詳細）を追加。既存の記録は `device: null` |

設定は項目を増やしても移行を書かず、`getSettings` が既定値で欠けを補う。

## 層の分け方

```
src/domain/       純粋なロジックと型。永続化を知らない。テストの主対象
src/data/         Dexie スキーマとリポジトリ。ドメイン型を読み書きする
src/features/     画面。リポジトリを呼び、ドメインのロジックで計算する
                  workout/ は日付を問わない編集の共通部品（useWorkoutEditor ほか）
                  today/ はそれに休憩タイマーとアラームを足した今日の画面
src/components/   画面をまたいで使う UI 部品
src/hooks/        画面をまたいで使うデータ購読・状態
```

依存の向きは `features → data → domain` の一方向。`domain` は何にも依存しない。
例外は `src/domain/fit/decodeFit.ts` だけで、FIT を読むために公式 SDK（`@garmin/fitsdk`）を使う
（バイト列を読むだけの純粋な処理）。SDK は大きいので、画面からは読み込むときだけ動的に import する。

## バックアップ形式

`src/domain/backup.ts`。JSON で全テーブルをそのまま書き出す。

```json
{
  "app": "kintore-note",
  "version": 1,
  "exportedAt": "2026-08-02T10:00:00.000Z",
  "data": { "exercises": [], "workouts": [], "sets": [], "templates": [], "settings": {} }
}
```

`runDetails`（時計のランの詳細）も書き出す。v13 より前のファイルには `device` も `runDetails` も無く、
読み込むと手で入れた記録（`device: null`）・詳細なしとして扱う。
詳細は対応する記録の id が無ければ捨て、要約と点は FIT の読み込みと同じ範囲で検査する。

読み込み時は `parseBackup` で全項目を検証してから取り込む。
ID の整合性が壊れないよう、部分取り込みはせず**全消去してから入れ直す**。
