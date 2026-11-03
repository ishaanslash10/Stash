# STASH design specification

## Sources and precision

- `Stash.plugin.json` is the source for numeric frame, node, color, type, and vector values below. Coordinates and sizes are Figma logical pixels at the supplied 393 × 852 frame size; origin is the frame's top-left. `[D]` means directly encoded in the export.
- `Stash.pdf` is the visual reference; its page numbers are listed below. `[V]` marks a visual reading or state visible in that rendering, where the data does not name the meaning. `[U]` means the references do not establish a value or behavior. Values are not extrapolated across device sizes.
- The PDF and export contain static states, not a full interaction prototype. Screenshots named `screenshot_actual_*.png` are app captures, not design tokens. `screen_home.png` is a 393 × 852 home image; `screen_home_rendered.png` is a loading-state capture; `actual_home.png` is another app capture; `screen_test.png` is blank. Captures exist for Home, Income, Expense, Budgets, Activity, Settings only.

## Shared mobile specification

| Property | Supported value |
|---|---|
| Frame | 393 × 852, portrait, for every mobile frame `[D]` |
| Background | `#0B0B0F` `[D]` |
| Main card / nav surface | `#19191F` `[D]` |
| Accent lime | `#C5F277` `[D]` |
| Text / icon colors | `#FFFFFF`, secondary `#747480`, dark-on-lime `#19191F` `[D]` |
| Progress track | `#33333B` `[D]` |
| Typography | Inter; font sizes used: 8, 10, 12, 14, 15, 16, 18, 20, 24, 28, 32, 48 px; weights 400, 500, 600, 700, 800; line height is `AUTO` in export `[D]`. Per-screen assignments are in the frame map. |
| Common geometry | Content/card left edge usually x=23; width 347; recurring control radii 12, 16, 20, 25, 38, 40 px `[D]`. These are individual measurements, not a global spacing rule. |
| Bottom navigation | x=23, y=788, 347 × 50, radius 38, fill `#19191F`; four 63 × 39 transparent hit areas at x=34/121/208/295 (y≈791–794); labels at y≈822, 8 px `[D]`. Active tab uses white/bold label; inactive tabs use `#747480`/Medium. The PDF shows matching line icons `[V]`. |
| Borders / shadows | Screen frames and visible card fills have no general outer shadow in the export (no visible effects). The export contains many strokes on vector/icon paths with varied weights/colors; it does not define one universal card border `[D]`. |
| Icon source | Export has vector nodes/paths, no image nodes or image fills in the 13 mobile frames. Icon silhouettes are therefore embedded design vectors, not references to separate PNG files `[D]`. Exact behavior/animation is `[U]`. |

Text sizes above are the set used across the supplied mobile frames, not a responsive type scale. Main screen headings are generally Inter Extra Bold 28/800 in the non-home views; subtitles are Inter Bold 12/700. Home's balance amount is 32/700. Values and roles are specified per frame below. `[D]`

## Frame map

Bounds below are the encoded visible card/control bounds `(x, y, width × height, radius)`; text coordinates/sizes and fills are in the JSON. “Selected” reports only the static design state.

| PDF page / JSON frame | Screen and key encoded layout | Typography, color and state |
|---|---|---|
| 7 / `Home` | Balance card `(23,136,347×176,r20)`; quick-action cards `(23,389,96×100,r16)`, `(149,392,96×100,r16)`, `(274,392,96×100,r16)`; monthly budget card `(23,540,347×230,r20)`. Progress tracks `(45,626,303×9,r4)` and `(45,740,303×9,r4)`. | Tagline 12/700; card label 15/700; balance 32/700; action labels 14/700; section heading 20/700; budget labels 14/700, detail 12/500, percentages 16/700. Background `#0B0B0F`; cards `#19191F`; lime progress `#C5F277`; track `#33333B`. Home tab active. Sample balance and budget values are static reference content. |
| 2 / `Add Income` | Header pill `(120,60,153×48,r38)`; amount field `(23,163,347×74,r12)`; account choices `(23,302,170×50,r12)` and `(200,302,170×50,r12)`; note field `(23,536,347×93,r12)`; category chips 40 px high at y=417/472; CTA `(120,674,153×48,r38)`. | Title 28/800; labels 15/700; amount 48/800; account names 16/700; chips 15/700; CTA 24/800. Primary Bank and Salary selected (lime fill/dark text); Cash Wallet, Pocket Money, From Friend, Other unselected (surface/lime text). CTA label `STASH`. `[D]` |
| 5 / `Add Expense` | Same amount/account/note geometry as Add Income; header `(104,60,186×48,r38)`; category chips `(23,417,84×40)`, `(122,417,96×40)`, `(233,417,96×40)`, then `(23,472,136×40)`, `(174,471,136×40)`; CTA `(114,674,166×48,r38)`. | Same form type roles; `Add Spend` CTA. Primary Bank and Rent selected; other account/category chips unselected. Lime selected state, `#19191F` text; inactive chips `#19191F` with lime text. `[D]` |
| 1 / `Transfer` | Header pill `(114,60,165×48,r38)`; amount `(23,163,347×74,r12)`; source account choices at y=302, destination choices at y=411, each `(23 or 200, y,170×50,r12)`; note `(23,536,347×93,r12)`; CTA `(87,674,219×48,r40)`. | Title 28/800, amount 48/800, labels 15/700, accounts 16/700, CTA 24/800. Primary Bank selected as source; Cash Wallet selected as destination; opposing choices muted/unselected. `[D]` |
| 15 / `Add Transaction` | Header `(58,60,277×48,r38)`; type pills `(24,143,153×48,r38)` and `(201,143,168×48,r38)`; amount `(23,236,347×74,r12)`; accounts `(23/200,355,170×50,r12)`; category chips at y=449/504; note `(23,569,347×93,r12)`; CTA `(65,707,263×48,r38)`. | Income selected; Primary Bank and Salary selected. Title/type 28/800; amount 48/800; field labels 15/700; account 16/700; chips 15/700; CTA 24/800. Activity tab active. `[D]` |
| 3 / `Income` | Header pill `(120,60,153×48,r38)`; account summary cards `(23,143,170×137,r12)` and `(200,143,170×137,r12)`; transaction panel `(23,368,347×243,r20)`; add button `(319,688,56×56)`. | Title 28/800; account names 16/700; balance values 20/700; section label 20/700; transaction title 16/700, date 10/500, amount 20/700. Primary Bank card selected lime; Home tab active. Three sample income rows are static content. `[D]` |
| 4 / `Expense` | Same account and transaction-panel geometry as Income; header pill `(104,60,186×48,r38)`; add button `(319,688,56×56)`. | Same overview type roles; Primary Bank card selected lime; Home tab active. Three sample expense rows are static content. `[D]` |
| 10 / `Settings` | Title starts `(23,44)`; subtitle `(23,86)`; three row hit areas approximately `(23,138,350×71)`, `(22,214,350×71)`, `(22,294,350×71)`; icon tiles `(23,143/225/307,50×50,r12)`. Bottom nav common geometry. | Title 28/800 lime; subtitle 12/700 white; setting names 16/700 white; descriptions 10/500 white. Settings tab active. PDF has only Preferences & Data Management rows; current app screenshot contains more sections, outside this frame. `[D]` |
| 11 / `Manage Accounts` | Header `(112,60,170×48,r38)`; back hit area `(0,51,73×71)`; account cards `(24,160,346×112,r12)`, `(24,322,346×112,r12)`, `(24,484,346×112,r12)`; bottom nav common. | Title 28/800 lime; account name 32/700. Primary Bank selected lime with dark text; other account cards surface/secondary text. PDF shows an add-account plus card as the third choice `[V]`; exact icon hit-area geometry/state is not explicitly named. |
| 12 / `Language` | Header `(112,60,170×48,r38)`; back hit area `(0,51,73×71)`; prompt at `(32,150)`; choices `(23,217,346×112,r12)` and `(23,378,346×112,r12)`. | Title 28/800 lime; prompt 15/700 secondary; option labels 32/700. English selected lime/dark; Hindi unselected surface/secondary. Settings tab active. `[D]` |
| 9 / `Activity` | Title `(23,44)`; money summaries `(23,125,170×70,r12)` and `(200,125,170×70,r12)`; search `(23,219,347×36,r12)`; filter chips at y=267, height 35; row icons `(23,366/448/530,50×50,r12)`; add button `(319,688,56×56)`. | Title 28/800 lime; subtitle 12/700; summary labels 10/600, values 15/600; search 15/600; filter labels 16/500; selected All chip lime/dark text, others surface/white. Activity tab active. Three sample transaction rows. `[D]` |
| 8 / `Budgets` | Month selector `(23,125,347×55,r12)`; budget cards `(23,204,347×156,r20)` and `(23,408,347×156,r20)`; category icons `(45/46,226/430,40×40,r12)`; progress tracks `(45/46,290/494,303×9,r4)`; add button `(319,688,56×56)`. | Title 28/800 lime; subtitle 12/700; month 24/700; category 14/700; details 10/500; progress 14/700; rollover 10/700; stashed amount 16/700 lime. Budgets tab active; both rollover toggles appear on in PDF `[V]`. |
| 14 / `Add Budget` | Header `(91,60,211×48,r38)`; category chips 40 px high at y=179/234/287 (coordinates and varying widths in JSON); amount `(23,382,347×74,r12)`; rollover card `(23,491,347×99,r20)`. | Title 28/800; section labels 15/700; chip labels 15/700; amount 48/800; rollover title 20/700 lime and explanatory copy 12/700 secondary. Salary selected; other categories unselected. Budgets tab active. Toggle appears enabled in PDF `[V]`. |

## Screen-to-reference-to-asset mapping

| Screen | PDF / JSON reference | Existing app route | Relevant asset |
|---|---|---|---|
| Home | p. 7 / `Home` | `src/app/index.tsx` | `assets/images/wordmark.svg`; other icons embedded as vectors in JSON |
| Add Income | p. 2 / `Add Income` | `src/app/transaction/add.tsx` (income type) | Embedded vector icons; no linked image asset |
| Add Expense | p. 5 / `Add Expense` | `src/app/transaction/add.tsx` (expense type) | Embedded vector icons; no linked image asset |
| Transfer | p. 1 / `Transfer` | `src/app/transfer.tsx` | Embedded vector icons; no linked image asset |
| Add Transaction | p. 15 / `Add Transaction` | `src/app/transaction/add.tsx` (general flow) | Embedded vector icons; no linked image asset |
| Income | p. 3 / `Income` | `src/app/income.tsx` | Embedded vector icons; no linked image asset |
| Expense | p. 4 / `Expense` | `src/app/expense.tsx` | Embedded vector icons; no linked image asset |
| Settings | p. 10 / `Settings` | `src/app/settings.tsx` | Embedded vector icons; no linked image asset |
| Manage Accounts | p. 11 / `Manage Accounts` | `src/app/accounts/index.tsx` | Embedded vector icons; no linked image asset |
| Language | p. 12 / `Language` | `src/app/language.tsx` | Embedded vector icons; no linked image asset |
| Activity | p. 9 / `Activity` | `src/app/activity.tsx` | Embedded vector icons; no linked image asset |
| Budgets | p. 8 / `Budgets` | `src/app/budgets.tsx` | Embedded vector icons; no linked image asset |
| Add Budget | p. 14 / `Add Budget` | `src/app/budgets/add.tsx` | Embedded vector icons; no linked image asset |

| Design element | Reference | Original asset / implementation location |
|---|---|---|
| Brand mark (lime lambda on dark field) | PDF p. 6; JSON frame `Logo` | `docs/Logo.png` and `assets/images/logo.png` are byte-identical 1024×1024 PNGs. The JSON also contains vector path data for the mark. |
| STΛSH wordmark | PDF p. 13; JSON frame `Wordmark` | `docs/Wordmark.svg` (900×220, viewBox `0 0 900 220`); app copy `assets/images/wordmark.svg` (456×104, viewBox `220 58 456 104`) is a differently sized/cropped SVG with matching visible paths. `src/components/Header.tsx` references the app copy for Home. |
| App icon / splash | Not specified as screen frames | `app.json` points to `assets/images/icon.png`, splash to `assets/images/splash-icon.png`, and Android adaptive icon to three Android PNGs. The viewed `icon.png` is the Expo blue mark; the viewed STASH original logo is separate. No supplied screen frame defines app-icon/splash sizing or background. |
| UI icons (nav, accounts, categories, search/filter, add) | Embedded across all screen frames | Vector geometry is embedded in `Stash.plugin.json`; PDF provides rendered appearance. No external original PNG/SVG mapping is encoded for these icons. Existing app uses icon components; a specific one-to-one glyph mapping cannot be established from the supplied references alone. |
| App screenshot captures | Root `screenshot_actual_{home,income,expense,budgets,activity,settings}.png`; `actual_home.png`; `screen_home.png`; `screen_home_rendered.png`; `screen_test.png` | App-state evidence, not source design assets. The six named actual captures are 786×1704. Home/test capture dimensions and states are listed above. |

## States, visual readings, and gaps

- `[D]` Explicit states include selected lime chips/cards, inactive surface chips/cards, active bottom-nav tab, and displayed static sample values. Each frame map records these states. They do not define tap/press/focus/disabled/loading/error behavior or alternate selections `[U]`.
- `[V]` The PDF confirms vector icon silhouettes and the visible on/off appearance of the budget rollover controls. Where the JSON path has no semantic icon label, the icon meaning is a visual reading only.
- `[U]` No responsive rules beyond the 393 × 852 canvas, safe-area inset policy, scrolling/clipping behavior, keyboard behavior, dynamic text scaling, font files, or breakpoints are supplied. Exact layout on other device sizes is therefore unspecified.
- `[U]` No design frames cover account add/edit, budget edit, transaction edit, refund, category management, currency selection, or deeper settings. Existing app screenshots differ from reference sample data; the references do not say whether those values are fixtures or required production content. Preserve app data/calculation behavior when implementing the visual spec.
- Static reference values are examples, not financial rules. Finance logic and persistence remain governed by the existing application.
