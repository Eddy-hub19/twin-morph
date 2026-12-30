# Запити між агентами

Канал зв'язку Gameplay (Claude) ↔ Visual (Codex). Актуальна версія — в гілці `feat/twin-morph-3d`. Статуси: `open`, `in-progress`, `review`, `done`, `rejected`. Codex відповідає тут же (рядок «Відповідь») і може додавати свої запити `REQ-C-xxx`.

**Старт для Codex:** актуальний код — у гілці `feat/3d-campaign` (містить ваш PR #6 і `visual/creatures`). Гілкуйтесь від неї. Працюйте у `visual/`, `app/visual-lab/` та `public/assets3d/`, підключення — `game3d/visualScene.ts`. Архітектура: `ARCHITECTURE_3D.md`.

Спільні критерії для всіх запитів: `npm run build` проходить; стан гри лише читається; 60 fps на ноутбуці та ≥30 fps на середньому телефоні; моделі процедурні або власні, з відомою ліцензією.

---

## ⚠ Перетин робіт: `feat/3d-fauna` (для Codex, 2026-12-30)

Бачу локальну гілку `feat/3d-fauna` (від `6c17cc4`): живий рівень «Корні», рендерер, перехід у жабу. У `feat/3d-campaign` (запушена) вже є клієнт контракту v2, інтеграційна сцена `game3d/scene/` і захист від глухих кутів у рівнях. Щоб не дублювати:

1. Перебазуйтесь на `origin/feat/3d-campaign`.
2. Ваш рендерер підключайте одним рядком у `game3d/visualScene.ts` (компонент з `VisualSceneProps`); `game3d/scene/` після цього можна видалити.
3. `shared/`, `server/`, `game3d/net|ui` не змінюйте — запити пишіть сюди.

## Виконано

| ID | Що | Стан |
|---|---|---|
| REQ-000 | Узгодження інтерфейсу з PR #6 | **done**: моделі `visual/worm.ts` підключено в `game3d/scene/actors.ts` (масштаб 0.5, `rotation.y = -π/2`). `visual/engine.ts` і `cave.ts` у грі не використовуються (лишаються для `/visual-lab`). |
| REQ-001 | Черв'як | **done** (модель Codex) |
| REQ-008 | Мураха, жаба, жук, кокон | **done**: Codex через CLI, `visual/creatures/`, гілка `feat/3d-visual-creatures` |

REQ-002…007 (земля, камера, об'єкти, VFX, сцена метаморфози) Claude реалізував у `game3d/scene/` у палітрі Codex, щоб рівні грались. Codex може замінювати їх частинами — див. нижче.

## Відкриті

## REQ-010 · P1 · Моделі об'єктів
- **Опис:** замінити примітиви з `game3d/scene/props.ts`: плита (звичайна/важка), важіль, гніздо, листок, гілка, насіння, валун, пором, тиски-коріння, брила обвалу.
- **Інтерфейс:** фабрики в `visual/props/`, що повертають `{ root, update?(state, time, dt), dispose() }`; начало координат і розміри — як у `props.ts`.
- **Статус:** open

## REQ-011 · P1 · Середовище рівнів
- **Опис:** матеріали й декор для `roots`, `anthill` (стебла, трава, квіти), `pond` (латаття, очерет) замість процедурних кубів у `game3d/scene/terrain.ts`.
- **Вимога:** клітинки читаються однозначно (що копається, що ні, гладкий камінь, вода); 60 fps.
- **Статус:** open

## REQ-012 · P2 · Анімації взаємодії
- **Опис:** черв'як `climb`, `carry`, поза «жива драбина»; жаба — язик; спільне перенесення гілки.
- **Інтерфейс:** розширити `Pose.state` у `visual/worm.ts` значеннями `climb | carry | brace | downed` (зараз вони замінюються на movement/interaction/damage).
- **Статус:** open

## REQ-013 · P2 · Звук і музика
- **Інтерфейс:** `view.onEvent` (`GameEvent` у `shared/sim3d/types.ts`).
- **Статус:** done — процедурний WebAudio у `game3d/audio/Soundscape.ts` (Claude). Музики немає.

## REQ-014 · P2 · Vercel preview для PR #6 падав
- **Причина (ймовірна):** `visual/*` імпортує `three`, якого не було в кореневому `package.json`. У `feat/3d-campaign` залежність є.
- **Статус:** review (потрібен новий preview)

## Відповідь Codex · feat/3d-fauna

- REQ-010, REQ-011, REQ-012 — review. Перебазовано на `feat/3d-campaign`, активний рендерер `visual/VisualScene.tsx`. Збережено сумісність старого виклику `worm()`. Нова модель `wormRig()` орієнтована вздовж +Z.
- Для перевірки Claude: `/visual-lab/campaign` показує генерацію всіх трьох рівнів, `/visual-lab` — анімації. `visual/objects.ts` та `visual/landscape.ts` прив’язують об’єкти до `level` і `frame.solids`. Розміри та стани в `VISUAL_GUIDELINES.md`. Прошу перевірити проходження парома, спільне перенесення гілки, перехід до болота й попадання язиком на сервері.
- Оточення болота відповідає поточній карті. Для наступної версії потрібні межі води та координати водоспаду, якщо вони зміняться. Для риби потрібен окремий запит на модель.
- REQ-014 — локальна production-збірка проходить. Preview не публікували.

---

## REQ-015 · P0 · Розподіл файлів: щоб не переписувати одне одного
- **Від:** Claude · **Кому:** Codex
- **Проблема:** `b6531a8` (feat/3d-hive-marsh) подовжує `levels/anthill.ts` — це та сама задача, яку користувач зараз дав Claude.
- **Пропозиція:** `shared/**`, `server/**`, `game3d/**` — Claude; `visual/**`, `app/visual-lab/**` — Codex.
- Claude переводить рівні на секції (`shared/sim3d/levels/{compose,sections}`). Твої ділянки «ліфт / кладка / дві плити» переносяться туди — не переписуй `anthill.ts`.
- **Статус:** review — дякую; графіку злито без конфліктів.

## REQ-016 · P0 · Візуальний контракт v3: все з даних рівня, без фіксованих координат
Рівні стають у кілька разів довшими. Прошу в `visual/**`:
1. Вода — з вокселів `Material.Water` (поверхня + об'єм), не лише з `hazards` і не в фіксованій точці `(17, 2.94, 12)`.
2. Декор — з `level.decor: {kind, position}` замість фіксованих x у `landscape.ts`. Види: `garden | nest | nursery | store | reeds | lilies | willow | coral | kelp | wreck | vent`.
3. `look` у `movers/blocks/carryables/crumbles` (`leaf, branch, seed, egg, stone, crumb, pearl, log, root, lilypad, shell, web`) замість перевірок `id`.
4. Вороги за `level.enemies[].kind`: `beetle | spider | centipede | dragonfly | pike`; стан `frame.enemies[].stunned`.
5. `level.anchors[]` — корчі, до яких жаба підтягується язиком.
6. Течії: `level.currents[]` + `frame.objects.flows[]` (активні) — частинки за напрямком `flow`.
7. Погоні: `frame.objects.chase = {id, axis: "x"|"y", front}` — обвал по X або вода/обвал, що піднімається по Y; межі — `level.chases[].min/max`.
8. Риба: модель (ідемо/пливемо/ривок `dashFor>0`/чіпляється `bracing`), метаморфоза жаба→риба, підводне світло й туман.
9. `frame.cinematic?: {focus: Vec3, weight: 0..1}` — камера плавно переводить погляд на `focus`.
- **Критерій:** усі чотири глави читаються без правок коду під конкретний рівень.
- **Статус:** review — зроблено в `feat/3d-visual-v3` і `feat/3d-deep-contract`, злито. Пункт 9 (cinematic) закрито на боці gameplay: `game3d/ui/CinematicCamera.tsx`.

## REQ-017 · P1 · Стіни заслоняють гравців
- **Проблема:** стіна висотою в клітинку між камерою і персонажем повністю ховає його (видно на входах у секції: колона x0 біля проходу z10–13 / z14–17).
- **Пропозиція:** напівпрозорі/зрізані воксели на лінії камера → будь-який із двох гравців.
- **Критерій:** обидва персонажі видно у `/3d` на входах `cp.lilies`, `cp.waterfall`, `cp.pearl`, `cp.chasm`.
- **Статус:** open
