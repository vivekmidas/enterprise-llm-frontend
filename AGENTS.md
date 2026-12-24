# Frontend Engineering Rules (`frontend/` & `client/`)

Always-on invariants so you do not waste turns re-discovering the frontend stack. Load `.agents/skills/front-end-development/SKILL.md` (UI/tokens) or `.agents/skills/front-end-data-fetching/SKILL.md` (TanStack Query) when adding new components, pages, or query factories.

## 1. Fixed Stack Facts (Do Not Re-Discover)
- **Framework**: Next.js 16 App Router (`frontend/app/`), React 19, TypeScript 5, pnpm.
- **Styling & Tokens**: Tailwind CSS v4 (`@import 'tailwindcss'` + `tw-animate-css` in `frontend/app/globals.css`). Fonts: `DM_Sans` (`--font-dm-sans`) + `JetBrains_Mono` (`--font-jetbrains-mono`) loaded centrally in `frontend/app/layout.tsx`. Icons: `lucide-react`. Variants: `class-variance-authority`, `clsx`, `tailwind-merge`.
- **Shared Primitives**: Reuse `frontend/app/components/ui/` (`button`, `card`, `badge`, `dialog`, `form-field`, `empty-state`, `snackbar`, `chat-message`) and `frontend/app/components/` (`Tabs`, `Tooltip`, `Alert`, `SearchFilterBar`, `MetricCard`, `Skeleton`, `Breadcrumb`, `HasPermission`, `ChoiceCheckboxList`) before creating new UI elements. Do not mix `@mui/material` into new Tailwind/`ui/` components.
- **Security & Testing**: Never store raw provider secrets in client state/`localStorage`/`console.log`. Frontend has no Vitest/RTL yet — verify via `pnpm --dir frontend exec tsc --noEmit`, targeted Playwright specs (`e2e/specs/<domain>/`), and `qa/coverage-matrix.yaml` mappings.

## 2. MD3 Unified UI & Accessibility Invariants
- **Single token source**: Consume semantic CSS variables from `frontend/app/globals.css` (`--primary`, `--surface-container*`, `--on-surface*`, `--outline*`, `--error-container`, `--message-*`, `--shape-*`). Never scatter raw hex values (`#...`), arbitrary font sizes (`text-[13px]`), `!important`, or ad-hoc corner radii; use rounded MD3 shape tokens (no accidental square-corner controls).
- **Components & RSC**: Default to Server Components; add `"use client"` only for hooks/browser events. Meet WCAG 2.2 AA: semantic HTML, explicit `<label>`s (never placeholder-only), keyboard/Escape support, visible focus, and non-color-only status indicators.

## 3. Data Fetching & TanStack Query v5 Invariants
- **Single root `QueryClientProvider`**: Configured once in `frontend/app/components/Providers.tsx` (`staleTime: 60_000`, `gcTime: 600_000`, `refetchOnWindowFocus: false`, no retry on `400/401/403/404/422`). Never nest providers.
- **Transport (`frontend/lib/api.ts`)**: Use `BACKEND_URL` (never hardcode `http://localhost:8000`), route every read/write through `handleResponse(res)` throwing `ApiError`, and forward `signal?: AbortSignal` to `fetch`. Zero new `useEffect` + `useState` fetch loops.
- **Queries & Auth (`frontend/lib/queries/`)**: Centralize `queryOptions(...)` factories (`auth.ts`, `admin.ts`, `studio.ts`, `workflows.ts`) with `customerId` + filter params in `queryKey` and `skipToken` when required IDs are absent. Consume `authQueries.me()` everywhere; call `queryClient.clear()` on logout or `401`.
- **Mutations & Polling**: Wrap writes in `useMutation` + `queryClient.invalidateQueries` in `onSuccess` (disable submit via `isPending`). Poll live runs only via `useQuery` dynamic `refetchInterval` stopping on terminal states (`refetchIntervalInBackground: false`), never `setInterval`.
