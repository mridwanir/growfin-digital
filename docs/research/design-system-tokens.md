# Design system tokens extraction and Tailwind v4 mapping

## Executive summary

This report documents every variable, style, and scale defined in `docs/design/meracikweb-design-system.figcraft` (`id: 35`, 223 variables across 6 collections and 25 styles) and maps them onto Tailwind CSS v4 `@theme inline`, `src/styles/globals.css`, `src/app/layout.tsx`, `@base-ui/react` v1.9.0, and `shadcn` v4.23.0 (`base-nova` style).

Programmatic WCAG 2.2 AA and APCA verification reveals five key findings:

1. **Current codebase contrast failures match Issue #26.** In `src/styles/globals.css`, `--destructive` (`oklch(0.577 0.245 27.325)`, `#E7000B`) fails the 4.5:1 text threshold inside `Badge` and `Button` `variant="destructive"` (`bg-destructive/10 text-destructive` measures `3.99:1`, and `hover:bg-destructive/20` drops to `3.31:1`). Light `muted-foreground` on `muted` measures `4.34:1`, light `primary-foreground` on `primary/80` hover measures `3.72:1`, dark `destructive` against white measures `2.89:1`, and dark `border` on `card` measures `2.75:1`.
2. **FigCraft Semantic Colors resolve these text contrast failures, with one shadcn hover caveat.** FigCraft separates solid fills (`accent/solid`, `danger/solid`) from readable text tokens (`accent/text`, `danger/text`), hover fills (`accent/solid-hover`, `danger/solid-hover`), and tinted fills (`accent/subtle`, `danger/subtle`). Every text pair in FigCraft passes WCAG AA (`>= 4.88:1` light, `>= 6.54:1` dark). However, keeping shadcn's translucent utility pattern (`bg-primary/80` or `bg-destructive/20` with `danger/solid`) still drops below 4.5:1 (`3.67:1` and `4.11:1` in light mode) unless `Button` and `Badge` adopt FigCraft's explicit hover and subtle tokens.
3. **FigCraft's built-in `variable.export` needs manual transformation.** Raw `css` and `tailwind` exports from FigCraft use `[data-semantic-colors="Dark"]` instead of `.dark`, use `@theme static` with non-shadcn `--color-*` names (`--color-page`, `--color-primary` mapped to text), emit invalid CSS variable names from literal `codeSyntax.WEB` strings (`--0-03em`, `--1-25px`), emit unitless `opacity/*` integers as `45` and `48`, and attach `px` to `grid/columns` (`12px`).
4. **Typography and radius scales diverge from `src/app/layout.tsx` and `src/components/ui/`.** FigCraft specifies `Bricolage Grotesque` (headings, 600 and 700) and `DM Sans` (body and UI, 400 to 600), whereas `src/app/layout.tsx` currently loads `Geist` (`--font-sans`) and `Plus_Jakarta_Sans` (`--font-plus-jakarta`, weight 800 for `MeracikWordmark`). FigCraft's `--radius-lg` is `20px` (used for cards) and `--radius-md` is `12px` (used for buttons and inputs), whereas `src/components/ui/` uses `rounded-lg` (`10px`) on inputs and buttons and `rounded-xl` (`14px`) on cards.
5. **Dark mode shadows shift from drop shadows to perimeter rings.** FigCraft zeroes out `shadow/xs`, `shadow/sm`, and `shadow/md` alpha (`0.0`) in Dark mode and replaces elevation edges with 1px light rings (`shadow/ring-raised` at 9% white and `shadow/ring-floating` at 14.1% white).

---

## Inventory of FigCraft variables and styles

All data below was extracted read-only via `mcp__figcraft_run_command variable.list` and `mcp__figcraft_run_command style.list` against `docs/design/meracikweb-design-system.figcraft` (`srgb` color profile, 223 variables, 25 styles).

### Collection 1: Primitives (`VariableCollectionId:1`, 84 color variables)

Primitives define 8 calibrated OKLCH ramps in `Value` mode (`VariableCollectionId:1/mode1`), with `codeSyntax.WEB` set to `var(--color-<family>-<step>)`:

#### Neutral ramp (252.8deg to 271.4deg)

| ID              | FigCraft name | Web `codeSyntax`           | Hex (sRGB) | OKLCH (`L C H`)            |
| --------------- | ------------- | -------------------------- | ---------- | -------------------------- |
| `VariableID:30` | `neutral/0`   | `var(--color-neutral-0)`   | `#FFFFFF`  | `oklch(1.000 0 0)`         |
| `VariableID:1`  | `neutral/50`  | `var(--color-neutral-50)`  | `#F7F8FB`  | `oklch(0.979 0.004 271.4)` |
| `VariableID:2`  | `neutral/100` | `var(--color-neutral-100)` | `#EFF2F6`  | `oklch(0.960 0.006 255.5)` |
| `VariableID:31` | `neutral/150` | `var(--color-neutral-150)` | `#E8EBF0`  | `oklch(0.939 0.007 260.7)` |
| `VariableID:3`  | `neutral/200` | `var(--color-neutral-200)` | `#DCE0E6`  | `oklch(0.905 0.009 258.3)` |
| `VariableID:32` | `neutral/250` | `var(--color-neutral-250)` | `#D3D8DE`  | `oklch(0.880 0.010 252.8)` |
| `VariableID:4`  | `neutral/300` | `var(--color-neutral-300)` | `#C6CBD1`  | `oklch(0.840 0.010 252.8)` |
| `VariableID:5`  | `neutral/400` | `var(--color-neutral-400)` | `#94999F`  | `oklch(0.681 0.011 252.8)` |
| `VariableID:33` | `neutral/500` | `var(--color-neutral-500)` | `#7F848B`  | `oklch(0.611 0.012 256.7)` |
| `VariableID:34` | `neutral/550` | `var(--color-neutral-550)` | `#656970`  | `oklch(0.520 0.012 261.8)` |
| `VariableID:6`  | `neutral/600` | `var(--color-neutral-600)` | `#51565D`  | `oklch(0.451 0.013 256.7)` |
| `VariableID:35` | `neutral/650` | `var(--color-neutral-650)` | `#40444B`  | `oklch(0.386 0.013 261.7)` |
| `VariableID:36` | `neutral/700` | `var(--color-neutral-700)` | `#32363C`  | `oklch(0.331 0.012 258.4)` |
| `VariableID:37` | `neutral/800` | `var(--color-neutral-800)` | `#23272C`  | `oklch(0.271 0.011 254.0)` |
| `VariableID:38` | `neutral/850` | `var(--color-neutral-850)` | `#181B1F`  | `oklch(0.221 0.009 255.6)` |
| `VariableID:7`  | `neutral/900` | `var(--color-neutral-900)` | `#111418`  | `oklch(0.190 0.009 255.6)` |
| `VariableID:39` | `neutral/925` | `var(--color-neutral-925)` | `#0B0D11`  | `oklch(0.159 0.009 264.3)` |
| `VariableID:8`  | `neutral/950` | `var(--color-neutral-950)` | `#06080B`  | `oklch(0.133 0.008 254.4)` |

#### Azure (brand accent, ~260deg) and Iris (spark AI, ~294deg)

| Step  | Azure ID        | Azure hex | Azure OKLCH                | Iris ID         | Iris hex  | Iris OKLCH                 |
| ----- | --------------- | --------- | -------------------------- | --------------- | --------- | -------------------------- |
| `50`  | `VariableID:9`  | `#EFF4FE` | `oklch(0.966 0.014 264.5)` | `VariableID:14` | `#F4F2FD` | `oklch(0.966 0.015 294.5)` |
| `100` | `VariableID:10` | `#DCE8FC` | `oklch(0.928 0.030 260.7)` | `VariableID:46` | `#E7E3FA` | `oklch(0.926 0.031 293.8)` |
| `200` | `VariableID:11` | `#BAD2FA` | `oklch(0.859 0.062 260.6)` | `VariableID:15` | `#D2C9F8` | `oklch(0.858 0.065 293.8)` |
| `300` | `VariableID:40` | `#94BAF8` | `oklch(0.785 0.098 260.0)` | `VariableID:47` | `#BBA9F8` | `oklch(0.779 0.112 294.1)` |
| `400` | `VariableID:41` | `#6B9FF6` | `oklch(0.704 0.140 260.2)` | `VariableID:48` | `#A588F6` | `oklch(0.700 0.158 294.1)` |
| `500` | `VariableID:42` | `#4083F3` | `oklch(0.625 0.182 260.1)` | `VariableID:49` | `#9061F3` | `oklch(0.615 0.209 294.2)` |
| `600` | `VariableID:12` | `#0D65E9` | `oklch(0.544 0.214 260.1)` | `VariableID:16` | `#7D28F1` | `oklch(0.530 0.265 294.1)` |
| `700` | `VariableID:13` | `#0851BE` | `oklch(0.467 0.184 260.0)` | `VariableID:17` | `#631EC2` | `oklch(0.450 0.225 293.9)` |
| `800` | `VariableID:43` | `#0C3F90` | `oklch(0.389 0.144 260.1)` | `VariableID:50` | `#4C1796` | `oklch(0.375 0.185 294.2)` |
| `900` | `VariableID:44` | `#0A2C63` | `oklch(0.306 0.105 259.9)` | `VariableID:51` | `#35116C` | `oklch(0.299 0.143 293.7)` |
| `950` | `VariableID:45` | `#061B3F` | `oklch(0.230 0.074 260.1)` | `VariableID:52` | `#200B44` | `oklch(0.224 0.099 293.6)` |

#### Status ramps: Danger (~24deg), Warning (~78deg), Success (~152deg), Info (~215deg)

| Step  | Danger hex & OKLCH                            | Warning hex & OKLCH                           | Success hex & OKLCH                            | Info hex & OKLCH                               |
| ----- | --------------------------------------------- | --------------------------------------------- | ---------------------------------------------- | ---------------------------------------------- |
| `50`  | `#FDF0EF` `oklch(0.965 0.014 22.8)` (`ID:18`) | `#FCF3E6` `oklch(0.968 0.020 77.3)` (`ID:22`) | `#EBF8EE` `oklch(0.967 0.019 152.8)` (`ID:26`) | `#E9F7FA` `oklch(0.967 0.015 212.0)` (`ID:74`) |
| `100` | `#FBDFDC` `oklch(0.926 0.031 25.0)` (`ID:53`) | `#F8E5C8` `oklch(0.930 0.043 78.5)` (`ID:60`) | `#D3F0DA` `oklch(0.928 0.042 152.8)` (`ID:67`) | `#D1ECF3` `oklch(0.926 0.030 215.1)` (`ID:75`) |
| `200` | `#F7BFBB` `oklch(0.854 0.065 23.2)` (`ID:19`) | `#F3CC8F` `oklch(0.865 0.089 78.3)` (`ID:23`) | `#ACDFB8` `oklch(0.858 0.075 151.8)` (`ID:27`) | `#A5DBE8` `oklch(0.858 0.058 214.2)` (`ID:76`) |
| `300` | `#F49993` `oklch(0.774 0.110 24.0)` (`ID:54`) | `#F0BC68` `oklch(0.825 0.118 77.9)` (`ID:61`) | `#79CD91` `oklch(0.779 0.119 152.0)` (`ID:68`) | `#6EC6DB` `oklch(0.779 0.090 215.0)` (`ID:77`) |
| `400` | `#EE6D69` `oklch(0.689 0.160 24.0)` (`ID:55`) | `#EEB452` `oklch(0.805 0.132 78.0)` (`ID:62`) | `#40B96C` `oklch(0.700 0.155 151.9)` (`ID:69`) | `#3EAFC7` `oklch(0.701 0.105 214.7)` (`ID:78`) |
| `500` | `#E04245` `oklch(0.610 0.195 24.1)` (`ID:56`) | `#EBAC39` `oklch(0.785 0.145 78.2)` (`ID:24`) | `#229D55` `oklch(0.614 0.150 152.1)` (`ID:70`) | `#2995AB` `oklch(0.620 0.098 214.8)` (`ID:79`) |
| `600` | `#C71F2D` `oklch(0.535 0.200 24.0)` (`ID:20`) | `#B5811C` `oklch(0.639 0.125 78.1)` (`ID:63`) | `#128243` `oklch(0.534 0.135 151.9)` (`ID:28`) | `#1F798C` `oklch(0.534 0.085 215.5)` (`ID:80`) |
| `700` | `#9F1923` `oklch(0.455 0.168 24.1)` (`ID:21`) | `#73510E` `oklch(0.460 0.090 78.5)` (`ID:25`) | `#116836` `oklch(0.456 0.112 152.2)` (`ID:29`) | `#176170` `oklch(0.456 0.073 214.7)` (`ID:81`) |
| `800` | `#7C131A` `oklch(0.381 0.138 24.1)` (`ID:57`) | `#583D08` `oklch(0.381 0.074 78.4)` (`ID:64`) | `#0D5028` `oklch(0.381 0.093 151.7)` (`ID:71`) | `#104A56` `oklch(0.379 0.060 215.0)` (`ID:82`) |
| `900` | `#590F12` `oklch(0.306 0.106 24.3)` (`ID:58`) | `#3F2B06` `oklch(0.306 0.058 78.2)` (`ID:65`) | `#09391C` `oklch(0.305 0.072 152.1)` (`ID:72`) | `#08353E` `oklch(0.304 0.049 214.5)` (`ID:83`) |
| `950` | `#380A0B` `oklch(0.230 0.073 23.8)` (`ID:59`) | `#281A04` `oklch(0.230 0.042 76.5)` (`ID:66`) | `#052410` `oklch(0.231 0.053 151.9)` (`ID:73`) | `#032128` `oklch(0.229 0.037 216.2)` (`ID:84`) |

### Collection 2: Semantic Colors (`VariableCollectionId:2`, 79 variables, Light & Dark)

Every variable in `Semantic Colors` carries `codeSyntax.WEB` as `var(--color-<kebab-name>)`.

#### Surfaces, ink, borders, and interactive accents (55 aliased/alpha tokens)

| ID               | FigCraft name           | Web `codeSyntax`                     | Light value (alias -> resolved)                             | Dark value (alias -> resolved)                              |
| ---------------- | ----------------------- | ------------------------------------ | ----------------------------------------------------------- | ----------------------------------------------------------- |
| `VariableID:85`  | `bg/page`               | `var(--color-bg-page)`               | `neutral/50` (`#F7F8FB`, `oklch(0.979 0.004 271.4)`)        | `neutral/925` (`#0B0D11`, `oklch(0.159 0.009 264.3)`)       |
| `VariableID:86`  | `bg/card`               | `var(--color-bg-card)`               | `neutral/0` (`#FFFFFF`, `oklch(1 0 0)`)                     | `neutral/850` (`#181B1F`, `oklch(0.221 0.009 255.6)`)       |
| `VariableID:124` | `bg/card-hover`         | `var(--color-bg-card-hover)`         | `neutral/50` (`#F7F8FB`, `oklch(0.979 0.004 271.4)`)        | `neutral/800` (`#23272C`, `oklch(0.271 0.011 254.0)`)       |
| `VariableID:87`  | `bg/raised`             | `var(--color-bg-raised)`             | `neutral/0` (`#FFFFFF`, `oklch(1 0 0)`)                     | `neutral/800` (`#23272C`, `oklch(0.271 0.011 254.0)`)       |
| `VariableID:88`  | `bg/sunken`             | `var(--color-bg-sunken)`             | `neutral/150` (`#E8EBF0`, `oklch(0.939 0.007 260.7)`)       | `neutral/950` (`#06080B`, `oklch(0.133 0.008 254.4)`)       |
| `VariableID:123` | `bg/sidebar`            | `var(--color-bg-sidebar)`            | `neutral/100` (`#EFF2F6`, `oklch(0.960 0.006 255.5)`)       | `neutral/900` (`#111418`, `oklch(0.190 0.009 255.6)`)       |
| `VariableID:89`  | `bg/inverse`            | `var(--color-bg-inverse)`            | `neutral/950` (`#06080B`, `oklch(0.133 0.008 254.4)`)       | `neutral/100` (`#EFF2F6`, `oklch(0.960 0.006 255.5)`)       |
| `VariableID:216` | `bg/inverse-hover`      | `var(--color-bg-inverse-hover)`      | `neutral/800` (`#23272C`, `oklch(0.271 0.011 254.0)`)       | `neutral/200` (`#DCE0E6`, `oklch(0.905 0.009 258.3)`)       |
| `VariableID:125` | `bg/scrim`              | `var(--color-bg-scrim)`              | `rgba(6, 8, 11, 0.48)` (`oklch(0.133 0.008 254.4 / 47.8%)`) | `rgba(6, 8, 11, 0.65)` (`oklch(0.133 0.008 254.4 / 65.1%)`) |
| `VariableID:90`  | `text/primary`          | `var(--color-text-primary)`          | `neutral/900` (`#111418`, `oklch(0.190 0.009 255.6)`)       | `neutral/100` (`#EFF2F6`, `oklch(0.960 0.006 255.5)`)       |
| `VariableID:126` | `text/body`             | `var(--color-text-body)`             | `neutral/700` (`#32363C`, `oklch(0.331 0.012 258.4)`)       | `neutral/100` (`#EFF2F6`, `oklch(0.960 0.006 255.5)`)       |
| `VariableID:91`  | `text/secondary`        | `var(--color-text-secondary)`        | `neutral/600` (`#51565D`, `oklch(0.451 0.013 256.7)`)       | `neutral/300` (`#C6CBD1`, `oklch(0.840 0.010 252.8)`)       |
| `VariableID:92`  | `text/disabled`         | `var(--color-text-disabled)`         | `neutral/400` (`#94999F`, `oklch(0.681 0.011 252.8)`)       | `neutral/550` (`#656970`, `oklch(0.520 0.012 261.8)`)       |
| `VariableID:93`  | `text/inverse`          | `var(--color-text-inverse)`          | `neutral/0` (`#FFFFFF`, `oklch(1 0 0)`)                     | `neutral/950` (`#06080B`, `oklch(0.133 0.008 254.4)`)       |
| `VariableID:157` | `text/inverse-muted`    | `var(--color-text-inverse-muted)`    | `neutral/300` (`#C6CBD1`, `oklch(0.840 0.010 252.8)`)       | `neutral/650` (`#40444B`, `oklch(0.386 0.013 261.7)`)       |
| `VariableID:94`  | `text/on-accent`        | `var(--color-text-on-accent)`        | `neutral/0` (`#FFFFFF`, `oklch(1 0 0)`)                     | `neutral/950` (`#06080B`, `oklch(0.133 0.008 254.4)`)       |
| `VariableID:95`  | `text/on-spark`         | `var(--color-text-on-spark)`         | `neutral/0` (`#FFFFFF`, `oklch(1 0 0)`)                     | `neutral/950` (`#06080B`, `oklch(0.133 0.008 254.4)`)       |
| `VariableID:127` | `text/on-danger`        | `var(--color-text-on-danger)`        | `neutral/0` (`#FFFFFF`, `oklch(1 0 0)`)                     | `neutral/950` (`#06080B`, `oklch(0.133 0.008 254.4)`)       |
| `VariableID:128` | `text/on-warning`       | `var(--color-text-on-warning)`       | `neutral/900` (`#111418`, `oklch(0.190 0.009 255.6)`)       | `neutral/950` (`#06080B`, `oklch(0.133 0.008 254.4)`)       |
| `VariableID:129` | `text/on-success`       | `var(--color-text-on-success)`       | `neutral/0` (`#FFFFFF`, `oklch(1 0 0)`)                     | `neutral/950` (`#06080B`, `oklch(0.133 0.008 254.4)`)       |
| `VariableID:130` | `text/on-info`          | `var(--color-text-on-info)`          | `neutral/0` (`#FFFFFF`, `oklch(1 0 0)`)                     | `neutral/950` (`#06080B`, `oklch(0.133 0.008 254.4)`)       |
| `VariableID:96`  | `border/subtle`         | `var(--color-border-subtle)`         | `neutral/250` (`#D3D8DE`, `oklch(0.880 0.010 252.8)`)       | `neutral/600` (`#51565D`, `oklch(0.451 0.013 256.7)`)       |
| `VariableID:97`  | `separator`             | `var(--color-separator)`             | `neutral/200` (`#DCE0E6`, `oklch(0.905 0.009 258.3)`)       | `neutral/650` (`#40444B`, `oklch(0.386 0.013 261.7)`)       |
| `VariableID:98`  | `border/default`        | `var(--color-border-default)`        | `neutral/300` (`#C6CBD1`, `oklch(0.840 0.010 252.8)`)       | `neutral/550` (`#656970`, `oklch(0.520 0.012 261.8)`)       |
| `VariableID:99`  | `border/control`        | `var(--color-border-control)`        | `neutral/500` (`#7F848B`, `oklch(0.611 0.012 256.7)`)       | `neutral/500` (`#7F848B`, `oklch(0.611 0.012 256.7)`)       |
| `VariableID:131` | `border/control-hover`  | `var(--color-border-control-hover)`  | `neutral/600` (`#51565D`, `oklch(0.451 0.013 256.7)`)       | `neutral/400` (`#94999F`, `oklch(0.681 0.011 252.8)`)       |
| `VariableID:132` | `border/control-active` | `var(--color-border-control-active)` | `neutral/700` (`#32363C`, `oklch(0.331 0.012 258.4)`)       | `neutral/300` (`#C6CBD1`, `oklch(0.840 0.010 252.8)`)       |
| `VariableID:100` | `border/focus`          | `var(--color-border-focus)`          | `azure/600` (`#0D65E9`, `oklch(0.544 0.214 260.1)`)         | `azure/400` (`#6B9FF6`, `oklch(0.704 0.140 260.2)`)         |
| `VariableID:101` | `accent/subtle`         | `var(--color-accent-subtle)`         | `azure/50` (`#EFF4FE`, `oklch(0.966 0.014 264.5)`)          | `azure/900` (`#0A2C63`, `oklch(0.306 0.105 259.9)`)         |
| `VariableID:102` | `accent/subtle-hover`   | `var(--color-accent-subtle-hover)`   | `azure/100` (`#DCE8FC`, `oklch(0.928 0.030 260.7)`)         | `azure/800` (`#0C3F90`, `oklch(0.389 0.144 260.1)`)         |
| `VariableID:103` | `accent/border`         | `var(--color-accent-border)`         | `azure/200` (`#BAD2FA`, `oklch(0.859 0.062 260.6)`)         | `azure/700` (`#0851BE`, `oklch(0.467 0.184 260.0)`)         |
| `VariableID:104` | `accent/solid`          | `var(--color-accent-solid)`          | `azure/600` (`#0D65E9`, `oklch(0.544 0.214 260.1)`)         | `azure/300` (`#94BAF8`, `oklch(0.785 0.098 260.0)`)         |
| `VariableID:105` | `accent/solid-hover`    | `var(--color-accent-solid-hover)`    | `azure/700` (`#0851BE`, `oklch(0.467 0.184 260.0)`)         | `azure/200` (`#BAD2FA`, `oklch(0.859 0.062 260.6)`)         |
| `VariableID:106` | `accent/text`           | `var(--color-accent-text)`           | `azure/700` (`#0851BE`, `oklch(0.467 0.184 260.0)`)         | `azure/300` (`#94BAF8`, `oklch(0.785 0.098 260.0)`)         |
| `VariableID:217` | `accent/text-active`    | `var(--color-accent-text-active)`    | `azure/800` (`#0C3F90`, `oklch(0.389 0.144 260.1)`)         | `azure/200` (`#BAD2FA`, `oklch(0.859 0.062 260.6)`)         |
| `VariableID:107` | `spark/subtle`          | `var(--color-spark-subtle)`          | `iris/50` (`#F4F2FD`, `oklch(0.966 0.015 294.5)`)           | `iris/900` (`#35116C`, `oklch(0.299 0.143 293.7)`)          |
| `VariableID:108` | `spark/border`          | `var(--color-spark-border)`          | `iris/200` (`#D2C9F8`, `oklch(0.858 0.065 293.8)`)          | `iris/700` (`#631EC2`, `oklch(0.450 0.225 293.9)`)          |
| `VariableID:109` | `spark/solid`           | `var(--color-spark-solid)`           | `iris/600` (`#7D28F1`, `oklch(0.530 0.265 294.1)`)          | `iris/300` (`#BBA9F8`, `oklch(0.779 0.112 294.1)`)          |
| `VariableID:158` | `spark/solid-hover`     | `var(--color-spark-solid-hover)`     | `iris/700` (`#631EC2`, `oklch(0.450 0.225 293.9)`)          | `iris/200` (`#D2C9F8`, `oklch(0.858 0.065 293.8)`)          |
| `VariableID:110` | `spark/text`            | `var(--color-spark-text)`            | `iris/700` (`#631EC2`, `oklch(0.450 0.225 293.9)`)          | `iris/300` (`#BBA9F8`, `oklch(0.779 0.112 294.1)`)          |
| `VariableID:111` | `danger/subtle`         | `var(--color-danger-subtle)`         | `danger/50` (`#FDF0EF`, `oklch(0.965 0.014 22.8)`)          | `danger/900` (`#590F12`, `oklch(0.306 0.106 24.3)`)         |
| `VariableID:112` | `danger/border`         | `var(--color-danger-border)`         | `danger/200` (`#F7BFBB`, `oklch(0.854 0.065 23.2)`)         | `danger/700` (`#9F1923`, `oklch(0.455 0.168 24.1)`)         |
| `VariableID:113` | `danger/solid`          | `var(--color-danger-solid)`          | `danger/600` (`#C71F2D`, `oklch(0.535 0.200 24.0)`)         | `danger/300` (`#F49993`, `oklch(0.774 0.110 24.0)`)         |
| `VariableID:159` | `danger/solid-hover`    | `var(--color-danger-solid-hover)`    | `danger/700` (`#9F1923`, `oklch(0.455 0.168 24.1)`)         | `danger/200` (`#F7BFBB`, `oklch(0.854 0.065 23.2)`)         |
| `VariableID:114` | `danger/text`           | `var(--color-danger-text)`           | `danger/700` (`#9F1923`, `oklch(0.455 0.168 24.1)`)         | `danger/300` (`#F49993`, `oklch(0.774 0.110 24.0)`)         |
| `VariableID:115` | `warning/subtle`        | `var(--color-warning-subtle)`        | `warning/50` (`#FCF3E6`, `oklch(0.968 0.020 77.3)`)         | `warning/900` (`#3F2B06`, `oklch(0.306 0.058 78.2)`)        |
| `VariableID:116` | `warning/border`        | `var(--color-warning-border)`        | `warning/200` (`#F3CC8F`, `oklch(0.865 0.089 78.3)`)        | `warning/700` (`#73510E`, `oklch(0.460 0.090 78.5)`)        |
| `VariableID:117` | `warning/solid`         | `var(--color-warning-solid)`         | `warning/500` (`#EBAC39`, `oklch(0.785 0.145 78.2)`)        | `warning/400` (`#EEB452`, `oklch(0.805 0.132 78.0)`)        |
| `VariableID:118` | `warning/text`          | `var(--color-warning-text)`          | `warning/700` (`#73510E`, `oklch(0.460 0.090 78.5)`)        | `warning/300` (`#F0BC68`, `oklch(0.825 0.118 77.9)`)        |
| `VariableID:119` | `success/subtle`        | `var(--color-success-subtle)`        | `success/50` (`#EBF8EE`, `oklch(0.967 0.019 152.8)`)        | `success/900` (`#09391C`, `oklch(0.305 0.072 152.1)`)       |
| `VariableID:120` | `success/border`        | `var(--color-success-border)`        | `success/200` (`#ACDFB8`, `oklch(0.858 0.075 151.8)`)       | `success/700` (`#116836`, `oklch(0.456 0.112 152.2)`)       |
| `VariableID:121` | `success/solid`         | `var(--color-success-solid)`         | `success/600` (`#128243`, `oklch(0.534 0.135 151.9)`)       | `success/300` (`#79CD91`, `oklch(0.779 0.119 152.0)`)       |
| `VariableID:122` | `success/text`          | `var(--color-success-text)`          | `success/700` (`#116836`, `oklch(0.456 0.112 152.2)`)       | `success/300` (`#79CD91`, `oklch(0.779 0.119 152.0)`)       |
| `VariableID:133` | `info/subtle`           | `var(--color-info-subtle)`           | `info/50` (`#E9F7FA`, `oklch(0.967 0.015 212.0)`)           | `info/900` (`#08353E`, `oklch(0.304 0.049 214.5)`)          |
| `VariableID:134` | `info/border`           | `var(--color-info-border)`           | `info/200` (`#A5DBE8`, `oklch(0.858 0.058 214.2)`)          | `info/700` (`#176170`, `oklch(0.456 0.073 214.7)`)          |
| `VariableID:135` | `info/solid`            | `var(--color-info-solid)`            | `info/600` (`#1F798C`, `oklch(0.534 0.085 215.5)`)          | `info/300` (`#6EC6DB`, `oklch(0.779 0.090 215.0)`)          |
| `VariableID:136` | `info/text`             | `var(--color-info-text)`             | `info/700` (`#176170`, `oklch(0.456 0.073 214.7)`)          | `info/300` (`#6EC6DB`, `oklch(0.779 0.090 215.0)`)          |

#### Charts, shadows, and utility colors (24 tokens)

| ID               | FigCraft name          | Web `codeSyntax`                    | Light value                          | Dark value                                                              |
| ---------------- | ---------------------- | ----------------------------------- | ------------------------------------ | ----------------------------------------------------------------------- |
| `VariableID:137` | `chart/1`              | `var(--color-chart-1)`              | `#2B6EDD` `oklch(0.559 0.183 260.1)` | `#80A7E7` `oklch(0.725 0.103 260.0)`                                    |
| `VariableID:138` | `chart/2`              | `var(--color-chart-2)`              | `#8945E4` `oklch(0.560 0.227 298.2)` | `#AF95E7` `oklch(0.724 0.119 298.0)`                                    |
| `VariableID:139` | `chart/3`              | `var(--color-chart-3)`              | `#33875C` `oklch(0.560 0.106 157.8)` | `#5ABD88` `oklch(0.724 0.122 157.8)`                                    |
| `VariableID:140` | `chart/4`              | `var(--color-chart-4)`              | `#AD5B2D` `oklch(0.560 0.122 47.7)`  | `#E98A58` `oklch(0.725 0.133 47.5)`                                     |
| `VariableID:141` | `chart/5`              | `var(--color-chart-5)`              | `#338285` `oklch(0.560 0.076 198.7)` | `#5AB7BA` `oklch(0.724 0.088 198.2)`                                    |
| `VariableID:142` | `chart/6`              | `var(--color-chart-6)`              | `#BC368D` `oklch(0.560 0.191 345.2)` | `#E97ABC` `oklch(0.724 0.156 345.1)`                                    |
| `VariableID:143` | `chart/area-top`       | `var(--color-chart-area-top)`       | `rgba(43, 110, 221, 0.157)`          | `rgba(128, 167, 231, 0.200)`                                            |
| `VariableID:144` | `chart/area-bottom`    | `var(--color-chart-area-bottom)`    | `rgba(43, 110, 221, 0.012)`          | `rgba(128, 167, 231, 0.012)`                                            |
| `VariableID:150` | `chart/funnel-1`       | `var(--color-chart-funnel-1)`       | `azure/500` (`#4083F3`)              | `azure/600` (`#0D65E9`)                                                 |
| `VariableID:151` | `chart/funnel-2`       | `var(--color-chart-funnel-2)`       | `azure/600` (`#0D65E9`)              | `azure/500` (`#4083F3`)                                                 |
| `VariableID:152` | `chart/funnel-3`       | `var(--color-chart-funnel-3)`       | `azure/700` (`#0851BE`)              | `azure/400` (`#6B9FF6`)                                                 |
| `VariableID:153` | `chart/funnel-4`       | `var(--color-chart-funnel-4)`       | `azure/800` (`#0C3F90`)              | `azure/300` (`#94BAF8`)                                                 |
| `VariableID:154` | `chart/funnel-5`       | `var(--color-chart-funnel-5)`       | `azure/900` (`#0A2C63`)              | `azure/200` (`#BAD2FA`)                                                 |
| `VariableID:145` | `shadow/xs`            | `var(--color-shadow-xs)`            | `rgba(17, 20, 24, 0.039)`            | `rgba(0, 0, 0, 0)` (note: description is stale; actual value has `a=0`) |
| `VariableID:146` | `shadow/sm`            | `var(--color-shadow-sm)`            | `rgba(17, 20, 24, 0.059)`            | `rgba(0, 0, 0, 0)` (actual value has `a=0`)                             |
| `VariableID:147` | `shadow/md`            | `var(--color-shadow-md)`            | `rgba(17, 20, 24, 0.078)`            | `rgba(0, 0, 0, 0)` (actual value has `a=0`)                             |
| `VariableID:148` | `shadow/inner`         | `var(--color-shadow-inner)`         | `rgba(6, 8, 11, 0.333)`              | `rgba(6, 8, 11, 0.533)`                                                 |
| `VariableID:149` | `shadow/inner-subtle`  | `var(--color-shadow-inner-subtle)`  | `rgba(6, 8, 11, 0.102)`              | `rgba(6, 8, 11, 0.267)`                                                 |
| `VariableID:218` | `shadow/ring-raised`   | `var(--color-shadow-ring-raised)`   | `rgba(0, 0, 0, 0)`                   | `rgba(255, 255, 255, 0.090)`                                            |
| `VariableID:219` | `shadow/ring-floating` | `var(--color-shadow-ring-floating)` | `rgba(0, 0, 0, 0.071)`               | `rgba(255, 255, 255, 0.141)`                                            |
| `VariableID:155` | `image-outline`        | `var(--color-image-outline)`        | `rgba(0, 0, 0, 0.102)`               | `rgba(255, 255, 255, 0.102)`                                            |
| `VariableID:156` | `scrollbar-thumb`      | `var(--color-scrollbar-thumb)`      | `neutral/300` (`#C6CBD1`)            | `neutral/600` (`#51565D`)                                               |

### Collection 3: Spacing & Radius (`VariableCollectionId:3`, 19 number variables)

| ID               | FigCraft name      | Web `codeSyntax`          | Value  | `rem` equivalent (16px base)                                |
| ---------------- | ------------------ | ------------------------- | ------ | ----------------------------------------------------------- |
| `VariableID:160` | `spacing/1`        | `var(--spacing-1)`        | `4`    | `0.25rem`                                                   |
| `VariableID:161` | `spacing/2`        | `var(--spacing-2)`        | `8`    | `0.5rem`                                                    |
| `VariableID:162` | `spacing/3`        | `var(--spacing-3)`        | `12`   | `0.75rem`                                                   |
| `VariableID:163` | `spacing/4`        | `var(--spacing-4)`        | `16`   | `1rem`                                                      |
| `VariableID:164` | `spacing/6`        | `var(--spacing-6)`        | `24`   | `1.5rem`                                                    |
| `VariableID:165` | `spacing/8`        | `var(--spacing-8)`        | `32`   | `2rem`                                                      |
| `VariableID:166` | `spacing/12`       | `var(--spacing-12)`       | `48`   | `3rem`                                                      |
| `VariableID:167` | `spacing/20`       | `var(--spacing-20)`       | `80`   | `5rem`                                                      |
| `VariableID:168` | `spacing/24`       | `var(--spacing-24)`       | `96`   | `6rem`                                                      |
| `VariableID:169` | `radius/xs`        | `var(--radius-xs)`        | `6`    | `0.375rem`                                                  |
| `VariableID:170` | `radius/sm`        | `var(--radius-sm)`        | `8`    | `0.5rem`                                                    |
| `VariableID:171` | `radius/md`        | `var(--radius-md)`        | `12`   | `0.75rem`                                                   |
| `VariableID:172` | `radius/focus-md`  | `var(--radius-focus-md)`  | `14`   | `0.875rem` (outer concentric ring around `radius/md` + 2px) |
| `VariableID:173` | `radius/lg`        | `var(--radius-lg)`        | `20`   | `1.25rem`                                                   |
| `VariableID:174` | `radius/focus-lg`  | `var(--radius-focus-lg)`  | `22`   | `1.375rem` (outer concentric ring around `radius/lg` + 2px) |
| `VariableID:175` | `radius/xl`        | `var(--radius-xl)`        | `28`   | `1.75rem`                                                   |
| `VariableID:176` | `radius/full`      | `var(--radius-full)`      | `9999` | `9999px`                                                    |
| `VariableID:177` | `opacity/disabled` | `var(--opacity-disabled)` | `45`   | `0.45` / `45%`                                              |
| `VariableID:178` | `opacity/scrim`    | `var(--opacity-scrim)`    | `48`   | `0.48` / `48%`                                              |

### Collection 4: Typography (`VariableCollectionId:4`, 30 variables) and Text Styles (`S:1` to `S:16`, `S:24`, `S:25`)

#### Font families (2 string variables)

| ID               | FigCraft name  | Web `codeSyntax`      | Value                   | Notes (`02 · Typography Section`)                                                                                             |
| ---------------- | -------------- | --------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `VariableID:179` | `font/heading` | `var(--font-heading)` | `"Bricolage Grotesque"` | Variable `wght` 200 to 800; held at SemiBold 600 / Bold 700 (`id: 2759-2760`)                                                 |
| `VariableID:180` | `font/body`    | `var(--font-body)`    | `"DM Sans"`             | Regular 400 (body), Medium 500 (controls/badges), SemiBold 600 (strong UI/captions) (`id: 2763-2764`, `S:11`, `S:15`, `S:16`) |

#### Type scale, line-height, tracking, and FigCraft text styles (28 number variables, 18 text styles)

| Text style (`style.list`)    | Font                | Weight         | Size (`VariableID`)                  | Leading (`VariableID`) | Unitless ratio | Tracking (`VariableID` / `codeSyntax.WEB`) | OpenType / role            |
| ---------------------------- | ------------------- | -------------- | ------------------------------------ | ---------------------- | -------------- | ------------------------------------------ | -------------------------- |
| `Specimen` (`S:1`)           | Bricolage Grotesque | Bold (700)     | `96px` (`ID:181`, `--text-specimen`) | `100px` (`ID:191`)     | `1.0417`       | `-2.88px` (`ID:201`, `-0.03em`)            | Display specimen           |
| `Display` (`S:2`)            | Bricolage Grotesque | Bold (700)     | `64px` (`ID:182`, `--text-display`)  | `68px` (`ID:192`)      | `1.0625`       | `-1.92px` (`ID:202`, `-0.03em`)            | Hero display               |
| `Heading/H1` (`S:3`)         | Bricolage Grotesque | Bold (700)     | `48px` (`ID:183`, `--text-h1`)       | `54px` (`ID:193`)      | `1.125`        | `-1.20px` (`ID:203`, `-0.025em`)           | Section H1                 |
| `Heading/H2` (`S:4`)         | Bricolage Grotesque | SemiBold (600) | `32px` (`ID:184`, `--text-h2`)       | `38px` (`ID:194`)      | `1.1875`       | `-0.64px` (`ID:204`, `-0.02em`)            | Title H2                   |
| `Heading/H3` (`S:5`)         | Bricolage Grotesque | SemiBold (600) | `22px` (`ID:185`, `--text-h3`)       | `28px` (`ID:195`)      | `1.2727`       | `-0.22px` (`ID:205`, `-0.01em`)            | Card/FAQ H3                |
| `Heading/Customer` (`S:25`)  | Bricolage Grotesque | SemiBold (600) | `18px` (`ID:187`, `--text-body-l`)   | `28px` (`ID:197`)      | `1.5556`       | `0px` (`0em`)                              | Customer heading           |
| `Heading/Card` (`S:6`)       | Bricolage Grotesque | SemiBold (600) | `16px` (`ID:188`, `--text-body`)     | `24px` (`ID:198`)      | `1.5`          | `0px` (`ID:207`, `0em`)                    | Card title                 |
| `Body/Lead` (`S:7`)          | DM Sans             | Regular (400)  | `20px` (`ID:186`, `--text-lead`)     | `30px` (`ID:196`)      | `1.5`          | `-0.10px` (`ID:206`, `-0.005em`)           | Intro prose                |
| `Body/Large` (`S:8`)         | DM Sans             | Regular (400)  | `18px` (`ID:187`, `--text-body-l`)   | `28px` (`ID:197`)      | `1.5556`       | `0px` (`ID:207`, `0em`)                    | Large prose                |
| `Body/Default` (`S:9`)       | DM Sans             | Regular (400)  | `16px` (`ID:188`, `--text-body`)     | `24px` (`ID:198`)      | `1.5`          | `0px` (`ID:207`, `0em`)                    | Body prose & mobile inputs |
| `Body/Medium` (`S:24`)       | DM Sans             | Medium (500)   | `16px` (`ID:188`, `--text-body`)     | `24px` (`ID:198`)      | `1.5`          | `0px` (`ID:207`, `0em`)                    | `tnum: true`               |
| `UI/Control` (`S:10`)        | DM Sans             | Medium (500)   | `14px` (`ID:189`, `--text-ui`)       | `20px` (`ID:199`)      | `1.4286`       | `0px` (`ID:207`, `0em`)                    | `tnum: true`               |
| `UI/Control Strong` (`S:11`) | DM Sans             | SemiBold (600) | `14px` (`ID:189`, `--text-ui`)       | `20px` (`ID:199`)      | `1.4286`       | `0px` (`ID:207`, `0em`)                    | `tnum: true`               |
| `UI/Body` (`S:12`)           | DM Sans             | Regular (400)  | `14px` (`ID:189`, `--text-ui`)       | `20px` (`ID:199`)      | `1.4286`       | `0px` (`ID:207`, `0em`)                    | Compact UI copy            |
| `Caption/Default` (`S:13`)   | DM Sans             | Regular (400)  | `12px` (`ID:190`, `--text-caption`)  | `16px` (`ID:200`)      | `1.3333`       | `0px` (`ID:207`, `0em`)                    | `tnum: true`               |
| `Caption/Medium` (`S:14`)    | DM Sans             | Medium (500)   | `12px` (`ID:190`, `--text-caption`)  | `16px` (`ID:200`)      | `1.3333`       | `0px` (`ID:207`, `0em`)                    | `tnum: true`               |
| `Caption/Strong` (`S:15`)    | DM Sans             | SemiBold (600) | `12px` (`ID:190`, `--text-caption`)  | `16px` (`ID:200`)      | `1.3333`       | `0px` (`ID:207`, `0em`)                    | `tnum: true`               |
| `Caption/Overline` (`S:16`)  | DM Sans             | SemiBold (600) | `12px` (`ID:190`, `--text-caption`)  | `16px` (`ID:200`)      | `1.3333`       | `0.60px` (`ID:208`, `0.05em`)              | Uppercase kickers          |

### Collection 5: Breakpoints (`VariableCollectionId:5`, 7 variables, 3 modes)

None of the `Breakpoints` variables define `codeSyntax`.

| ID               | FigCraft name       | Desktop (`mode1`) | Tablet (`mode2`) | Mobile (`mode3`) |
| ---------------- | ------------------- | ----------------- | ---------------- | ---------------- |
| `VariableID:209` | `viewport/width`    | `1440`            | `768`            | `390`            |
| `VariableID:210` | `container/content` | `1248`            | `704`            | `358`            |
| `VariableID:211` | `container/prose`   | `640`             | `640`            | `358`            |
| `VariableID:212` | `page/margin`       | `96`              | `32`             | `16`             |
| `VariableID:213` | `grid/columns`      | `12`              | `2`              | `1`              |
| `VariableID:214` | `grid/gutter`       | `24`              | `16`             | `16`             |
| `VariableID:215` | `touch/min-target`  | `32`              | `44`             | `44`             |

Two native FigCraft grid styles also exist in `style.list`:

- `Grid/12-Col Desktop` (`S:21`): 12 stretch columns, `gutter: 16`, `offset: 96`, `color: rgba(13, 101, 233, 0.071)`.
- `Grid/12-Col Tray` (`S:22`): 12 stretch columns, `gutter: 16`, `offset: 0`, `color: rgba(13, 101, 233, 0.094)`.

### Collection 6: Iconography (`VariableCollectionId:6`, 4 variables)

| ID               | FigCraft name         | Web `codeSyntax` | Value  | Usage (`06 · LUCIDE ICON LIBRARY`, `id: 7770`)      |
| ---------------- | --------------------- | ---------------- | ------ | --------------------------------------------------- |
| `VariableID:220` | `icon/stroke-xs`      | `1.25px`         | `1.25` | 12px icons (Badges)                                 |
| `VariableID:221` | `icon/stroke-sm`      | `1.5px`          | `1.5`  | 14 to 16px icons (Buttons sm/md, Inputs, Inspector) |
| `VariableID:222` | `icon/stroke-md`      | `1.75px`         | `1.75` | 18 to 20px icons (IconButton, Cards)                |
| `VariableID:223` | `icon/stroke-default` | `2px`            | `2.0`  | 24px+ Lucide master icons                           |

### Elevation, shadow, and gradient styles (`S:17` to `S:20`, `S:23`)

| Style ID | Name                  | Type     | Bound tokens & geometry                                                                                                    | CSS `box-shadow` / `background`                                                                                                                  |
| -------- | --------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `S:17`   | `Elevation/Raised`    | `effect` | `0 1px 2px 0 var(--color-shadow-sm)`, `0 0 1px 0 var(--color-shadow-xs)`, `0 0 0 1px var(--color-shadow-ring-raised)`      | Light: dual soft shadow (`0.06`, `0.04`). Dark: `0 0 0 1px rgba(255, 255, 255, 0.09)` perimeter ring (`shadow/sm` and `shadow/xs` are `a=0`).    |
| `S:18`   | `Elevation/Floating`  | `effect` | `0 4px 12px 0 var(--color-shadow-md)`, `0 1px 3px 0 var(--color-shadow-sm)`, `0 0 0 1px var(--color-shadow-ring-floating)` | Light: `0 4px 12px rgba(17,20,24,0.08), 0 1px 3px rgba(17,20,24,0.06), 0 0 0 1px rgba(0,0,0,0.07)`. Dark: `0 0 0 1px rgba(255, 255, 255, 0.14)`. |
| `S:19`   | `Shadow/Inner`        | `effect` | `inset 0 2px 4px 0 var(--color-shadow-inner)`                                                                              | Light: `rgba(6, 8, 11, 0.333)`. Dark: `rgba(6, 8, 11, 0.533)`.                                                                                   |
| `S:20`   | `Shadow/Inner Subtle` | `effect` | `inset 0 2px 4px 0 var(--color-shadow-inner-subtle)`                                                                       | Light: `rgba(6, 8, 11, 0.102)`. Dark: `rgba(6, 8, 11, 0.267)`.                                                                                   |
| `S:23`   | `Chart/Area Fill`     | `paint`  | Vertical linear gradient from `chart/area-top` (`0.0`) to `chart/area-bottom` (`1.0`)                                      | Light: `rgba(43,110,221,0.157)` to `0.012`. Dark: `rgba(128,167,231,0.20)` to `0.012`.                                                           |

---

## WCAG 2.2 AA and APCA contrast audit

Contrast ratios below were computed programmatically from exact sRGB and OKLCH coordinates using the WCAG 2.2 relative luminance formula (`4.5:1` for normal text, `3.0:1` for large text and WCAG 1.4.11 UI boundaries) and APCA-W3 `0.0.98G-4g` (`Lc`). Translucent Tailwind opacity modifiers (`bg-destructive/10`, `bg-primary/80`, `bg-input/30`) were alpha-composited over their rendered parent background before measuring.

### Audit 1: Current `src/styles/globals.css` and `src/components/ui/`

Sources: `src/styles/globals.css:51-118`, `src/components/ui/badge.tsx:11-18`, `src/components/ui/button.tsx:29-39`, `src/components/ui/alert.tsx:10-12`, `src/components/ui/input.tsx:11`, `src/components/ui/tabs.tsx:53`, `src/components/brand/brand-contrast.spec.tsx`.

| Mode  | Component / pair                                                   | Rendered FG on BG      | Contrast  | Threshold | Result            |
| ----- | ------------------------------------------------------------------ | ---------------------- | --------- | --------- | ----------------- |
| Light | `foreground` on `background` / `card`                              | `#0A0A0A` on `#FFFFFF` | `19.79:1` | `4.5:1`   | PASS              |
| Light | `primary-foreground` on `primary` (`Button`)                       | `#FAFAFA` on `#005FE7` | `5.28:1`  | `4.5:1`   | PASS              |
| Light | `primary-foreground` on `primary/80` (`Button`/`Badge` hover)      | `#FAFAFA` on `#337FEC` | `3.72:1`  | `4.5:1`   | **FAIL**          |
| Light | `primary` on `background` (`MeracikWordmark`, link)                | `#005FE7` on `#FFFFFF` | `5.51:1`  | `4.5:1`   | PASS              |
| Light | `muted-foreground` on `background` / `card`                        | `#737373` on `#FFFFFF` | `4.73:1`  | `4.5:1`   | PASS              |
| Light | `muted-foreground` on `muted` (`TabsList`, `OnboardingWizard`)     | `#737373` on `#F5F5F5` | `4.34:1`  | `4.5:1`   | **FAIL**          |
| Light | `destructive` on `card` (`Alert`, `FieldError`)                    | `#E7000B` on `#FFFFFF` | `4.76:1`  | `4.5:1`   | PASS              |
| Light | `destructive/90` on `card` (`AlertDescription`)                    | `#EA1923` on `#FFFFFF` | `4.52:1`  | `4.5:1`   | PASS (borderline) |
| Light | `destructive` on `destructive/10` (`Badge`/`Button` `destructive`) | `#E7000B` on `#FDE5E7` | `3.99:1`  | `4.5:1`   | **FAIL**          |
| Light | `destructive` on `destructive/20` (`Badge`/`Button` hover)         | `#E7000B` on `#FACCCE` | `3.31:1`  | `4.5:1`   | **FAIL**          |
| Light | `border` / `input` on `background` / `card`                        | `#8B939F` on `#FFFFFF` | `3.11:1`  | `3.0:1`   | PASS              |
| Dark  | `foreground` on `background`                                       | `#FAFAFA` on `#0A0A0A` | `18.96:1` | `4.5:1`   | PASS              |
| Dark  | `primary-foreground` on `primary`                                  | `#0A0A0A` on `#83D7FF` | `12.36:1` | `4.5:1`   | PASS              |
| Dark  | `muted-foreground` on `muted`                                      | `#A1A1A1` on `#262626` | `5.83:1`  | `4.5:1`   | PASS              |
| Dark  | `destructive` on `destructive/20` over `card` (`Badge`)            | `#FF6467` on `#452627` | `4.63:1`  | `4.5:1`   | PASS              |
| Dark  | White `#FFFFFF` on `destructive` (solid destructive fill)          | `#FFFFFF` on `#FF6467` | `2.89:1`  | `4.5:1`   | **FAIL**          |
| Dark  | `border` on `background`                                           | `#555F65` on `#0A0A0A` | `3.04:1`  | `3.0:1`   | PASS              |
| Dark  | `border` / `input` on `card` (`Card` with `border`)                | `#555F65` on `#171717` | `2.75:1`  | `3.0:1`   | **FAIL**          |

Note on `brand-contrast.spec.tsx`: `brand-contrast.spec.tsx:223-243` tests `<Card className="border">` inside `<div className="dark bg-background">` and asserts `getContrastRatio(cardStyle.borderColor, containerStyle.backgroundColor) >= 3.0`, which compares dark `border` against `background` (`3.04:1`) rather than `card` (`2.75:1`). It does not test `Badge variant="destructive"`, `Button variant="destructive"`, `Button` hover (`primary/80`), or `muted-foreground` on `muted`.

### Audit 2: FigCraft Semantic Colors (Light and Dark modes)

| Pair                                     | Light hex (FG / BG)    | Light WCAG / APCA    | Dark hex (FG / BG)     | Dark WCAG / APCA     | Threshold & status       |
| ---------------------------------------- | ---------------------- | -------------------- | ---------------------- | -------------------- | ------------------------ |
| `text/primary` on `bg/page`              | `#111418` / `#F7F8FB`  | `17.39:1` (`+100.9`) | `#EFF2F6` / `#0B0D11`  | `17.32:1` (`-98.9`)  | `4.5:1` PASS             |
| `text/primary` on `bg/card`              | `#111418` / `#FFFFFF`  | `18.47:1` (`+105.1`) | `#EFF2F6` / `#181B1F`  | `15.39:1` (`-97.7`)  | `4.5:1` PASS             |
| `text/body` on `bg/card`                 | `#32363C` / `#FFFFFF`  | `12.15:1` (`+97.8`)  | `#EFF2F6` / `#181B1F`  | `15.39:1` (`-97.7`)  | `4.5:1` PASS             |
| `text/secondary` on `bg/page`            | `#51565D` / `#F7F8FB`  | `6.96:1` (`+81.5`)   | `#C6CBD1` / `#0B0D11`  | `11.91:1` (`-74.5`)  | `4.5:1` PASS             |
| `text/secondary` on `bg/sunken`          | `#51565D` / `#E8EBF0`  | `6.19:1` (`+73.7`)   | `#C6CBD1` / `#06080B`  | `12.28:1` (`-74.6`)  | `4.5:1` PASS             |
| `text/secondary` on `bg/sidebar`         | `#51565D` / `#EFF2F6`  | `6.59:1` (`+77.8`)   | `#C6CBD1` / `#111418`  | `11.31:1` (`-74.0`)  | `4.5:1` PASS             |
| `text/disabled` on `bg/card`             | `#94999F` / `#FFFFFF`  | `2.87:1` (`+54.9`)   | `#656970` / `#181B1F`  | `3.13:1` (`-22.8`)   | Exempt (disabled)        |
| `text/inverse` on `bg/inverse`           | `#FFFFFF` / `#06080B`  | `20.05:1` (`-107.8`) | `#06080B` / `#EFF2F6`  | `17.86:1` (`+98.0`)  | `4.5:1` PASS             |
| `text/on-accent` on `accent/solid`       | `#FFFFFF` / `#0D65E9`  | `5.18:1` (`-80.2`)   | `#06080B` / `#94BAF8`  | `10.16:1` (`+65.8`)  | `4.5:1` PASS             |
| `text/on-accent` on `accent/solid-hover` | `#FFFFFF` / `#0851BE`  | `7.16:1` (`-89.0`)   | `#06080B` / `#BAD2FA`  | `13.07:1` (`+79.0`)  | `4.5:1` PASS             |
| `accent/text` on `bg/card`               | `#0851BE` / `#FFFFFF`  | `7.16:1` (`+84.0`)   | `#94BAF8` / `#181B1F`  | `8.75:1` (`-63.0`)   | `4.5:1` PASS             |
| `accent/text` on `accent/subtle`         | `#0851BE` / `#EFF4FE`  | `6.50:1` (`+77.3`)   | `#94BAF8` / `#0A2C63`  | `6.85:1` (`-59.3`)   | `4.5:1` PASS             |
| `text/on-spark` on `spark/solid`         | `#FFFFFF` / `#7D28F1`  | `6.09:1` (`-84.2`)   | `#06080B` / `#BBA9F8`  | `9.69:1` (`+63.5`)   | `4.5:1` PASS             |
| `spark/text` on `spark/subtle`           | `#631EC2` / `#F4F2FD`  | `7.60:1` (`+80.6`)   | `#BBA9F8` / `#35116C`  | `7.01:1` (`-57.6`)   | `4.5:1` PASS             |
| `text/on-danger` on `danger/solid`       | `#FFFFFF` / `#C71F2D`  | `5.73:1` (`-82.1`)   | `#06080B` / `#F49993`  | `9.38:1` (`+62.1`)   | `4.5:1` PASS             |
| `danger/text` on `bg/card`               | `#9F1923` / `#FFFFFF`  | `7.96:1` (`+85.9`)   | `#F49993` / `#181B1F`  | `8.08:1` (`-59.1`)   | `4.5:1` PASS             |
| `danger/text` on `danger/subtle`         | `#9F1923` / `#FDF0EF`  | `7.16:1` (`+78.6`)   | `#F49993` / `#590F12`  | `6.54:1` (`-55.4`)   | `4.5:1` PASS             |
| `danger/solid` on `bg/card`              | `#C71F2D` / `#FFFFFF`  | `5.73:1` (`+76.8`)   | `#F49993` / `#181B1F`  | `8.08:1` (`-59.1`)   | `4.5:1` PASS             |
| `text/on-warning` on `warning/solid`     | `#111418` / `#EBAC39`  | `9.23:1` (`+64.4`)   | `#06080B` / `#EEB452`  | `10.77:1` (`+68.8`)  | `4.5:1` PASS             |
| `warning/text` on `warning/subtle`       | `#73510E` / `#FCF3E6`  | `6.56:1` (`+78.3`)   | `#F0BC68` / `#3F2B06`  | `7.76:1` (`-66.4`)   | `4.5:1` PASS             |
| `text/on-success` on `success/solid`     | `#FFFFFF` / `#128243`  | `4.88:1` (`-78.8`)   | `#06080B` / `#79CD91`  | `10.46:1` (`+67.3`)  | `4.5:1` PASS             |
| `success/text` on `success/subtle`       | `#116836` / `#EBF8EE`  | `6.28:1` (`+77.1`)   | `#79CD91` / `#09391C`  | `6.79:1` (`-60.4`)   | `4.5:1` PASS             |
| `text/on-info` on `info/solid`           | `#FFFFFF` / `#1F798C`  | `5.03:1` (`-79.8`)   | `#06080B` / `#6EC6DB`  | `10.28:1` (`+66.4`)  | `4.5:1` PASS             |
| `info/text` on `info/subtle`             | `#176170` / `#E9F7FA`  | `6.43:1` (`+77.7`)   | `#6EC6DB` / `#08353E`  | `6.77:1` (`-59.8`)   | `4.5:1` PASS             |
| `border/focus` on `bg/page`              | `#0D65E9` / `#F7F8FB`  | `4.88:1` (`+70.6`)   | `#6B9FF6` / `#0B0D11`  | `7.33:1` (`-50.2`)   | `3.0:1` PASS             |
| `border/focus` on `bg/card`              | `#0D65E9` / `#FFFFFF`  | `5.18:1` (`+74.8`)   | `#6B9FF6` / `#181B1F`  | `6.51:1` (`-49.0`)   | `3.0:1` PASS             |
| `border/control` on `bg/page`            | `#7F848B` / `#F7F8FB`  | `3.55:1` (`+61.1`)   | `#7F848B` / `#0B0D11`  | `5.16:1` (`-36.2`)   | `3.0:1` PASS             |
| `border/control` on `bg/card`            | `#7F848B` / `#FFFFFF`  | `3.77:1` (`+65.2`)   | `#7F848B` / `#181B1F`  | `4.59:1` (`-35.0`)   | `3.0:1` PASS             |
| `border/default` on `bg/card`            | `#C6CBD1` / `#FFFFFF`  | `1.63:1` (`+28.2`)   | `#656970` / `#181B1F`  | `3.13:1` (`-22.8`)   | Decorative in Light      |
| `border/subtle` on `bg/card`             | `#D3D8DE` / `#FFFFFF`  | `1.43:1` (`+20.8`)   | `#51565D` / `#181B1F`  | `2.34:1` (`-14.9`)   | Decorative / non-control |
| `chart/1` .. `chart/6` on `bg/card`      | `#2B6EDD` .. `#BC368D` | `4.41:1` to `5.20:1` | `#80A7E7` .. `#E97ABC` | `6.56:1` to `7.46:1` | `3.0:1` PASS             |

### Audit 3: Stress-testing FigCraft tokens inside existing `shadcn` opacity modifiers

When FigCraft tokens are mapped into `shadcn` variables (`--primary`, `--destructive`, `--border`, `--input`), three existing utility expressions in `src/components/ui/` behave as follows:

1. **`Badge` (`badge.tsx:14`) and `Button` (`button.tsx:32`) `destructive` variant**:
   - In Light mode, `danger/solid` (`#C71F2D`) on `danger/solid/10` (`#F9E9EA`) passes at `4.87:1`, but on `hover:bg-destructive/20` (`#F4D2D5`) it drops to **`4.11:1` (FAIL)**.
   - Fix: Do not apply opacity modifiers for tinted destructive surfaces. Use `bg-danger-subtle text-danger-text border-danger-border` (`7.16:1` light, `6.54:1` dark), or if using solid destructive buttons, pair `bg-destructive text-destructive-foreground hover:bg-danger-solid-hover` (`5.73:1` light, `9.38:1` dark).
2. **`Button` (`button.tsx:29`) and `Badge` (`badge.tsx:11`) `default` hover (`hover:bg-primary/80`)**:
   - In Light mode, white `#FFFFFF` on `accent/solid/80` (`#3D84ED`) drops to **`3.67:1` (FAIL)**.
   - Fix: Replace `hover:bg-primary/80` with `hover:bg-primary-hover` mapped to `accent/solid-hover` (`#0851BE` light -> `7.16:1`, `#BAD2FA` dark -> `13.07:1`).
3. **`Input` (`input.tsx:11`) and `Button variant="outline"` (`button.tsx:36`) `--input` vs `--border`**:
   - FigCraft intentionally splits container edges (`border/subtle`: `1.43:1` light, `2.34:1` dark) from interactive control boundaries (`border/control`: `3.77:1` light, `4.59:1` dark).
   - Mapping `--input` to `border/control` satisfies WCAG 1.4.11 (`>= 3:1`) for all form inputs, switches (`data-unchecked:bg-input`), checkboxes, and outline buttons on both `bg/page` and `bg/card` in both modes.
   - Mapping `--border` requires a choice: if `<Card className="border">` and interactive borders share `--border` (as asserted by `brand-contrast.spec.tsx:135, 242`), `--border` must map to `border/control` (`3.55:1`+ light, `4.59:1`+ dark) while non-essential card strokes use `border-border-subtle` or `ring-foreground/10` (`card.tsx:14`).

---

## Complete mapping onto Tailwind CSS v4 and shadcn v4

### Why `@theme inline` plus `:root` and `.dark` (instead of FigCraft's raw `variable.export`)

Per Tailwind CSS v4 documentation (`https://tailwindcss.com/docs/theme#referencing-other-variables`) and `shadcn/ui` Tailwind v4 documentation (`https://ui.shadcn.com/docs/tailwind-v4#2-update-your-css-variables`):

1. **Use `@theme inline` for variables that reference `:root` / `.dark` tokens.** Without `inline`, Tailwind emits `--color-primary: var(--primary)` inside `@theme` so CSS resolves `var(--primary)` at the root element rather than inside `.dark` subtrees. With `@theme inline`, utilities inline `var(--primary)` directly so `.dark` overrides propagate to nested containers (`<div className="dark ...">` in `brand-contrast.spec.tsx:172`).
2. **Use `@theme` (non-inline) or `:root` for fixed primitive scales.** Primitive palette colors (`--color-neutral-50` .. `--color-info-950`), spacing, and radius constants do not change between themes. Note: `oxlint.config.ts:14` configures Tailwind linting against `src/styles/globals.css`.
3. **Avoid FigCraft's raw `variable.export` output directly.** Raw `variable.export` has four incompatibilities:
   - It scopes Dark mode to `[data-semantic-colors="Dark"]`, whereas `globals.css:5` declares `@custom-variant dark (&:is(.dark *));`.
   - In `format: "tailwind"`, it strips collection prefixes and causes collisions (`text/primary` becomes `--color-primary`, `bg/card` overwrites `--color-card`, and `tracking/h1` becomes `--0-025em`).
   - It emits `opacity/*` as `45` and `48` (raw numbers instead of `0.45` / `0.48`) and `grid/columns` as `12px`.
   - It outputs hex instead of OKLCH. Keeping OKLCH in `:root` / `.dark` (or hex matching exact sRGB coordinates) preserves consistency with `globals.css` and `better-colors`. Note that every FigCraft primitive hex converts losslessly to the documented `oklch(...)` values in sRGB gamut.

### Semantic color mapping table (`shadcn` core + FigCraft extensions)

| `shadcn` / Tailwind token          | FigCraft Light source (`:root`)                                | FigCraft Dark source (`.dark`)                                   | Mapping rationale                                               |
| ---------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------- |
| `--background`                     | `bg/page` (`neutral/50`, `oklch(0.979 0.004 271.4)`)           | `bg/page` (`neutral/925`, `oklch(0.159 0.009 264.3)`)            | Page canvas ground                                              |
| `--foreground`                     | `text/primary` (`neutral/900`, `oklch(0.190 0.009 255.6)`)     | `text/primary` (`neutral/100`, `oklch(0.960 0.006 255.5)`)       | Primary ink (`17.39:1` light, `17.32:1` dark)                   |
| `--card`                           | `bg/card` (`neutral/0`, `oklch(1 0 0)`)                        | `bg/card` (`neutral/850`, `oklch(0.221 0.009 255.6)`)            | Card ground (`+0.062 L` lift in dark)                           |
| `--card-foreground`                | `text/primary` (`neutral/900`)                                 | `text/primary` (`neutral/100`)                                   | Ink on card (`18.47:1` light, `15.39:1` dark)                   |
| `--popover`                        | `bg/raised` (`neutral/0`, `oklch(1 0 0)`)                      | `bg/raised` (`neutral/800`, `oklch(0.271 0.011 254.0)`)          | Floating/raised surfaces (`+0.050 L` over card in dark)         |
| `--popover-foreground`             | `text/primary` (`neutral/900`)                                 | `text/primary` (`neutral/100`)                                   | Ink on popover (`18.47:1` light, `13.38:1` dark)                |
| `--primary`                        | `accent/solid` (`azure/600`, `oklch(0.544 0.214 260.1)`)       | `accent/solid` (`azure/300`, `oklch(0.785 0.098 260.0)`)         | Electric Azure CTA fill & dark active ink                       |
| `--primary-foreground`             | `text/on-accent` (`neutral/0`, `oklch(1 0 0)`)                 | `text/on-accent` (`neutral/950`, `oklch(0.133 0.008 254.4)`)     | Ink on primary fill (`5.18:1` light, `10.16:1` dark)            |
| `--primary-hover` _(new)_          | `accent/solid-hover` (`azure/700`, `oklch(0.467 0.184 260.0)`) | `accent/solid-hover` (`azure/200`, `oklch(0.859 0.062 260.6)`)   | Replaces `hover:bg-primary/80` (`7.16:1` light, `13.07:1` dark) |
| `--secondary`                      | `bg/sunken` (`neutral/150`, `oklch(0.939 0.007 260.7)`)        | `bg/raised` (`neutral/800`, `oklch(0.271 0.011 254.0)`)          | Neutral secondary fill                                          |
| `--secondary-foreground`           | `text/primary` (`neutral/900`)                                 | `text/primary` (`neutral/100`)                                   | Ink on secondary (`15.45:1` light, `13.38:1` dark)              |
| `--muted`                          | `bg/sunken` (`neutral/150`, `oklch(0.939 0.007 260.7)`)        | `bg/sunken` (`neutral/950`, `oklch(0.133 0.008 254.4)`)          | Recessed wells, `TabsList`, `Skeleton`, disabled fills          |
| `--muted-foreground`               | `text/secondary` (`neutral/600`, `oklch(0.451 0.013 256.7)`)   | `text/secondary` (`neutral/300`, `oklch(0.840 0.010 252.8)`)     | Secondary copy (`6.19:1` on muted light, `12.28:1` dark)        |
| `--accent`                         | `accent/subtle` (`azure/50`) or `bg/card-hover` (`neutral/50`) | `accent/subtle` (`azure/900`) or `bg/card-hover` (`neutral/800`) | See note below on `shadcn` `--accent` vs FigCraft `accent/*`    |
| `--accent-foreground`              | `accent/text` (`azure/700`) or `text/primary` (`neutral/900`)  | `accent/text` (`azure/300`) or `text/primary` (`neutral/100`)    | Ink on hovered menu item / ghost button                         |
| `--destructive`                    | `danger/solid` (`danger/600`, `oklch(0.535 0.200 24.0)`)       | `danger/solid` (`danger/300`, `oklch(0.774 0.110 24.0)`)         | Solid destructive button fill & error boundary                  |
| `--destructive-foreground` _(new)_ | `text/on-danger` (`neutral/0`, `oklch(1 0 0)`)                 | `text/on-danger` (`neutral/950`, `oklch(0.133 0.008 254.4)`)     | Text on solid destructive (`5.73:1` light, `9.38:1` dark)       |
| `--destructive-subtle` _(new)_     | `danger/subtle` (`danger/50`, `oklch(0.965 0.014 22.8)`)       | `danger/subtle` (`danger/900`, `oklch(0.306 0.106 24.3)`)        | Tinted danger badge/alert background                            |
| `--destructive-text` _(new)_       | `danger/text` (`danger/700`, `oklch(0.455 0.168 24.1)`)        | `danger/text` (`danger/300`, `oklch(0.774 0.110 24.0)`)          | Accessible error text (`7.16:1` on subtle light, `6.54:1` dark) |
| `--border`                         | `border/control` (`neutral/500`, `oklch(0.611 0.012 256.7)`)   | `border/control` (`neutral/500`, `oklch(0.611 0.012 256.7)`)     | Interactive borders >= 3:1 (`3.77:1` light, `4.59:1` dark)      |
| `--border-subtle` _(new)_          | `border/subtle` (`neutral/250`, `oklch(0.880 0.010 252.8)`)    | `border/subtle` (`neutral/600`, `oklch(0.451 0.013 256.7)`)      | Non-control card frames & containers                            |
| `--separator` _(new)_              | `separator` (`neutral/200`, `oklch(0.905 0.009 258.3)`)        | `separator` (`neutral/650`, `oklch(0.386 0.013 261.7)`)          | Horizontal dividers (`Separator`)                               |
| `--input`                          | `border/control` (`neutral/500`, `oklch(0.611 0.012 256.7)`)   | `border/control` (`neutral/500`, `oklch(0.611 0.012 256.7)`)     | `Input`, `Select`, `Textarea`, unchecked `Switch`               |
| `--ring`                           | `border/focus` (`azure/600`, `oklch(0.544 0.214 260.1)`)       | `border/focus` (`azure/400`, `oklch(0.704 0.140 260.2)`)         | Focus ring (`5.18:1` light card, `6.51:1` dark card)            |
| `--sidebar`                        | `bg/sidebar` (`neutral/100`, `oklch(0.960 0.006 255.5)`)       | `bg/sidebar` (`neutral/900`, `oklch(0.190 0.009 255.6)`)         | `Sidebar` shell (`sidebar.tsx:165`)                             |
| `--sidebar-foreground`             | `text/primary` (`neutral/900`)                                 | `text/primary` (`neutral/100`)                                   | `16.45:1` light, `16.45:1` dark                                 |
| `--sidebar-primary`                | `accent/solid` (`azure/600`)                                   | `accent/solid` (`azure/300`)                                     | Active sidebar CTA                                              |
| `--sidebar-primary-foreground`     | `text/on-accent` (`neutral/0`)                                 | `text/on-accent` (`neutral/950`)                                 | `5.18:1` light, `10.16:1` dark                                  |
| `--sidebar-accent`                 | `accent/subtle` (`azure/50`)                                   | `accent/subtle` (`azure/900`)                                    | Active/hovered sidebar row (`Dark Sidebar Sample`, `id: 2674`)  |
| `--sidebar-accent-foreground`      | `accent/text` (`azure/700`)                                    | `accent/text` (`azure/300`)                                      | `6.50:1` light, `6.85:1` dark on `--sidebar-accent`             |
| `--sidebar-border`                 | `border/subtle` (`neutral/250`)                                | `border/subtle` (`neutral/600`)                                  | `Sidebar` rail and separator (`sidebar.tsx:230,238`)            |
| `--sidebar-ring`                   | `border/focus` (`azure/600`)                                   | `border/focus` (`azure/400`)                                     | Sidebar focus perimeter                                         |
| `--chart-1` .. `--chart-5`         | `chart/1` .. `chart/5`                                         | `chart/1` .. `chart/5`                                           | Categorical chart series (`4.41:1`+ light, `6.56:1`+ dark)      |
| `--chart-6` _(new)_                | `chart/6` (`#BC368D`, `oklch(0.560 0.191 345.2)`)              | `chart/6` (`#E97ABC`, `oklch(0.724 0.156 345.1)`)                | 6th categorical hue                                             |

**Disambiguation note on `--accent` vs FigCraft `accent/*`:** In `shadcn`, `--accent` / `--accent-foreground` styles hovered dropdown items (`dropdown-menu.tsx:90`, `select.tsx:113`) and neutral hover states, whereas in FigCraft `accent/*` is the Electric Azure brand role (`azure/600`, `azure/50`). Keep `shadcn`'s `--accent` mapped to neutral hover (`bg/sunken` / `bg/card-hover`) or `accent/subtle` + `accent/text` consistently, and expose FigCraft's brand, AI, and status families under explicit prefixes: `--accent-subtle`, `--accent-border`, `--accent-solid`, `--accent-solid-hover`, `--accent-text`, `--spark-*`, `--danger-*`, `--warning-*`, `--success-*`, `--info-*`. Also add `--text-body`, `--text-disabled`, `--bg-raised`, `--bg-sunken`, `--bg-inverse`, `--bg-inverse-hover`, `--bg-scrim`, `--border-control-hover`, `--border-control-active`, `--border-default`, `--chart-area-top`, `--chart-area-bottom`, and `--chart-funnel-1`..`5`.

### Typography and `src/app/layout.tsx` mapping

Current `src/app/layout.tsx:9-28` loads `Geist` (`--font-sans`) and `Plus_Jakarta_Sans` (`--font-plus-jakarta`, weight `800`). Next.js 16's `next/font/google` (`node_modules/next/dist/compiled/@next/font/dist/google/index.d.ts:2639, 3995`) exports both `Bricolage_Grotesque` and `DM_Sans` as variable fonts:

```tsx
import { Bricolage_Grotesque, DM_Sans, Plus_Jakarta_Sans } from 'next/font/google'

const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  axes: ['opsz'],
})

const bricolageGrotesque = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-heading',
  axes: ['opsz'],
})
```

Key typography integration details:

1. **Do not map `--font-heading: var(--font-sans)` (`src/styles/globals.css:8`).** Point `--font-heading` in `@theme inline` to `var(--font-heading)` loaded by `Bricolage_Grotesque`, and `--font-sans` (plus optional `--font-body`) to `var(--font-sans)` loaded by `DM_Sans`.
2. **Wordmark font reconciliation (`MeracikWordmark`).** `src/components/brand/meracik-wordmark.tsx:9,37` and `src/components/brand/meracik-wordmark.spec.tsx:20,28` currently assert `font-plus-jakarta`, `font-extrabold`, and an `italic` `Web` span. In Google Fonts, `Bricolage_Grotesque` ships `style?: 'normal'` only (`index.d.ts:2641`), with no true italic cut, and FigCraft's `Brand/Wordmark` (`id: 2028`) renders `Bricolage Grotesque` SemiBold 22px (`S:5`) without italic. Keep `Plus_Jakarta_Sans` (`--font-plus-jakarta`) until `MeracikWordmark` and its spec are explicitly migrated, or accept synthetic oblique if switching the wordmark to Bricolage.
3. **Use unitless `line-height` and `em` `letter-spacing` in Tailwind `@theme`.** Per `better-typography` and FigCraft's `codeSyntax.WEB`, define Tailwind v4 text scales in `rem` with unitless `--text-*--line-height` and `em` `--tracking-*` pairs instead of `px` values:
   - `--text-specimen: 6rem` (`--text-specimen--line-height: 1.0417`, `--text-specimen--letter-spacing: -0.03em`)
   - `--text-display: 4rem` (`--text-display--line-height: 1.0625`, `--text-display--letter-spacing: -0.03em`)
   - `--text-h1: 3rem` (`--text-h1--line-height: 1.125`, `--text-h1--letter-spacing: -0.025em`)
   - `--text-h2: 2rem` (`--text-h2--line-height: 1.1875`, `--text-h2--letter-spacing: -0.02em`)
   - `--text-h3: 1.375rem` (`--text-h3--line-height: 1.2727`, `--text-h3--letter-spacing: -0.01em`)
   - `--text-lead: 1.25rem` (`--text-lead--line-height: 1.5`, `--text-lead--letter-spacing: -0.005em`)
   - `--text-body-l: 1.125rem` (`--text-body-l--line-height: 1.5556`)
   - `--text-body: 1rem` (`--text-body--line-height: 1.5`)
   - `--text-ui: 0.875rem` (`--text-ui--line-height: 1.4286`)
   - `--text-caption: 0.75rem` (`--text-caption--line-height: 1.3333`)
   - `--tracking-caps: 0.05em` (for `Caption/Overline` `S:16`)
4. **Numeric alignment (`tabular-nums`).** FigCraft enables `tnum: true` on `Body/Medium`, `UI/Control`, `UI/Control Strong`, and `Caption/Default|Medium|Strong`. Keep Tailwind's `tabular-nums` utility (`font-variant-numeric: tabular-nums`) on currency, counters, and badge numbers, as already used in `cart-drawer.tsx`, `customization-dialog.tsx`, and `sidebar.tsx:569`.

### Radius, spacing, and elevation mapping

| Token category | FigCraft values                                                                                                     | Tailwind v4 `@theme inline` / `:root` mapping                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `shadcn` impact                                                                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Spacing scale  | `4, 8, 12, 16, 24, 32, 48, 80, 96` px                                                                               | Tailwind v4 default `--spacing: 0.25rem` (`4px`) already generates `1`=`4px`, `2`=`8px`, `3`=`12px`, `4`=`16px`, `6`=`24px`, `8`=`32px`, `12`=`48px`, `20`=`80px`, `24`=`96px`.                                                                                                                                                                                                                                                                                                                                                                                        | 100% native match; no custom `--spacing-*` overrides needed.                                                                                                       |
| Radius scale   | `xs: 6px`, `sm: 8px`, `md: 12px`, `focus-md: 14px`, `lg: 20px`, `focus-lg: 22px`, `xl: 28px`, `full: 9999px`        | Option A (FigCraft canonical): set `--radius-xs: 0.375rem`, `--radius-sm: 0.5rem`, `--radius-md: 0.75rem`, `--radius-focus-md: 0.875rem`, `--radius-lg: 1.25rem`, `--radius-focus-lg: 1.375rem`, `--radius-xl: 1.75rem`, `--radius-full: 9999px` and update `rounded-lg` on `Button`/`Input`/`Select`/`Tabs` to `rounded-md` (12px) or `rounded-sm` (8px), and `rounded-xl` on `Card` to `rounded-lg` (20px). Option B (zero-diff `ui/`): set `--radius: 0.75rem` (12px) with shadcn's multipliers and add `--radius-card: 1.25rem` (20px) + `--radius-focus-md`/`lg`. | Option A is cleaner long-term because concentric card anatomy (`outer 20px`, `pad 8px`, `inner 12px`, `id: 2939`) maps 1:1 to `rounded-lg` + `p-2` + `rounded-md`. |
| Elevation      | `Elevation/Raised` (`S:17`), `Elevation/Floating` (`S:18`), `Shadow/Inner` (`S:19`), `Shadow/Inner Subtle` (`S:20`) | Define `--shadow-raised`, `--shadow-floating`, `--inset-shadow-md`, `--inset-shadow-subtle` in `@theme inline`, backed by `:root` and `.dark` composite shadow variables (`shadow-sm` / `shadow-md` in Light, `0 0 0 1px rgba(255,255,255,0.09                                                                                                                                                                                                                                                                                                                         | 0.14)` in Dark).                                                                                                                                                   | Replaces generic `shadow-sm` / `shadow-lg` on elevated cards, popovers (`popover.tsx:36`), and sheets (`sheet.tsx:56`). |
| Opacity        | `opacity/disabled: 45`, `opacity/scrim: 48`                                                                         | `--opacity-disabled: 0.45`, `--opacity-scrim: 0.48` (paired with `bg/scrim` `0.48` light / `0.65` dark).                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Replaces `disabled:opacity-50` and `bg-black/10` (`sheet.tsx:31`) where design system parity is desired.                                                           |

### Breakpoints, containers, and touch targets

| Concept      | FigCraft token                         | Value(s)                                                         | Tailwind v4 / codebase alignment                                                                                                                                                                                                                       |
| ------------ | -------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Breakpoints  | `viewport/width`                       | Desktop `1440px`, Tablet `768px`, Mobile `390px`                 | Tailwind's default `md` is `48rem` (`768px`), matching `src/hooks/use-mobile.ts:3` (`MOBILE_BREAKPOINT = 768`). Add `--breakpoint-desktop: 90rem` (`1440px`) if an explicit desktop variant is needed; keep `sm`/`md`/`lg`/`xl`/`2xl` defaults intact. |
| Containers   | `container/content`, `container/prose` | Content `1248px` (`704px` tablet, `358px` mobile), Prose `640px` | Expose `--container-content: 78rem` (`1248px`, `max-w-content`) and `--container-prose: 40rem` (`640px`, `max-w-prose`) plus responsive `--page-margin` (`1rem`, `md:2rem`, `desktop:6rem`) and `--grid-gutter` (`1rem`, `desktop:1.5rem`).            |
| Touch target | `touch/min-target`                     | Desktop `32px`, Tablet/Mobile `44px`                             | Aligns directly with `src/components/ui/button.tsx:22` (`h-8` = `32px` on desktop) and Issue #26's 44x44px mobile touch target requirement (`min-h-11 min-w-11 md:min-h-8` or `after:-inset-*` hit target expansion as used in `switch.tsx:18`).       |

### Optical icon stroke scale (`lucide-react`)

`lucide-react` v1.69.0 (`node_modules/lucide-react/dist/esm/shared/src/build/buildLucideIconNode.mjs:57`) supports `nonScalingStroke`, which writes `vector-effect="non-scaling-stroke"` onto every child SVG shape so `strokeWidth` renders in exact CSS pixels regardless of icon box size:

| FigCraft token        | CSS variable                 | Stroke width | Target icon size & components                                                                         |
| --------------------- | ---------------------------- | ------------ | ----------------------------------------------------------------------------------------------------- |
| `icon/stroke-xs`      | `--icon-stroke-xs: 1.25px`   | `1.25`       | `12px` (`size-3`) in `Badge` (`badge.tsx:7`)                                                          |
| `icon/stroke-sm`      | `--icon-stroke-sm: 1.5px`    | `1.5`        | `14px` to `16px` (`size-3.5` / `size-4`) in `Button` (`button.tsx:8,19`), `Input`, `Select`, `Toggle` |
| `icon/stroke-md`      | `--icon-stroke-md: 1.75px`   | `1.75`       | `18px` to `20px` (`size-4.5` / `size-5`) in `IconButton`, card actions                                |
| `icon/stroke-default` | `--icon-stroke-default: 2px` | `2`          | `24px+` (`size-6`+) Lucide masters and `IconTile` (`28px`)                                            |

---

## Integration boundaries and recommendations for #55

1. **Preserve tenant storefront `--brand-*` scoping (`src/features/storefront/layouts/dynamic-theme-provider.tsx:24-30`).** Tenant storefronts compute `--brand-primary`, `--brand-dark`, `--brand-hover`, and `--brand-light` via `generateThemePalette` (`src/lib/color-utils.ts:59-73`). Platform tokens in `globals.css` govern platform chrome, auth, dashboard, editor, and semantic defaults without breaking tenant runtime overrides.
2. **Adopt complete two-tier CSS architecture in `src/styles/globals.css`.**
   - Declare `--color-*` primitives (or keep them in `:root` if you want `oxlint` / developers restricted to semantic classes only, as recommended in `better-colors/token-naming.md`). Defining primitives in `:root` (not `@theme`) prevents arbitrary utility usage like `bg-azure-600` in components while letting semantic `:root` and `.dark` tokens reference them.
   - Expose all semantic colors, font families, radius tokens, elevation shadows, and container widths in `@theme inline`.
   - Map `.dark` (matching `@custom-variant dark (&:is(.dark *));` in `globals.css:5`) to FigCraft's `Dark` mode aliases.
3. **Update `Button`, `Badge`, `Alert`, `Input`, and `Card` alongside the token cutover.**
   - Fix `Button` (`button.tsx:29,32`) and `Badge` (`badge.tsx:11,14`) `default` and `destructive` variants to use `--primary-hover` (`accent/solid-hover`) and `--destructive-subtle` + `--destructive-text` (`danger/subtle` + `danger/text`), eliminating the `3.67:1` / `3.99:1` / `4.11:1` contrast failures.
   - Update `brand-contrast.spec.tsx` to assert `destructive` badge/button contrast, `muted-foreground` on `muted`, `border` on `card` (`bg-card`) in Dark mode, and button hover states.
4. **Migrate `src/app/layout.tsx` fonts intentionally.** Switch `--font-sans` to `DM_Sans` and `--font-heading` to `Bricolage_Grotesque`, and decide in #55 whether `MeracikWordmark` retains `Plus_Jakarta_Sans` (`--font-plus-jakarta`) or transitions to `Bricolage_Grotesque` SemiBold (updating `meracik-wordmark.tsx` and `meracik-wordmark.spec.tsx` together).
5. **Reconcile radius naming before swapping `--radius-*` values.** Either switch `rounded-lg` -> `rounded-md` (12px) on controls and `rounded-xl` -> `rounded-lg` (20px) on cards to match FigCraft 1:1, or keep `--radius: 0.75rem` with `--radius-card: 1.25rem` so existing `shadcn` primitives keep their intended silhouette.
