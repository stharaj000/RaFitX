
# RaFitX - Project Instructions

## Project Overview
RaFitX is a fitness progress tracking web application.
The goal is to help users manage workouts, body weight,
fitness goals, progress photos and workout consistency
in one place.

## Technology Stack
- Frontend: HTML, CSS and Vanilla JavaScript
- Backend: Node.js and Express.js
- Database: MongoDB and Mongoose
- Authentication: JWT and bcrypt
- Image storage: Cloudinary for progress photos, configured through environment variables

## Project Structure

- `backend/server.js`: Express entry point, CORS and route registration.
- `backend/config/db.js`: MongoDB connection.
- `backend/models/`: Mongoose models (`User`, `OnboardingProfile`, `Workout`, `WeightEntry`, `ProgressPhoto`).
- `backend/controllers/`: request handlers for auth, onboarding, workouts, weight entries and progress photos.
- `backend/routes/`: API routes mounted under `/api/auth`, `/api/onboarding`, `/api/workouts`, `/api/weights`, `/api/photos`.
- `backend/middleware/authMiddleware.js`: JWT authentication middleware.
- `frontend/html/`: HTML pages for auth, onboarding, dashboard, workouts, weight tracking and progress photos.
- `frontend/css/`: page-specific styles plus shared `dark-theme.css`.
- `frontend/js/`: vanilla JavaScript for each page (`workoutForm.js`, `workoutHistory.js`, `weightTracking.js`, `progressPhotos.js`, etc.). The dashboard is still static and should use a new `dashboard.js` when connected to APIs.
- `frontend/img/`: static images.

## Local Development
- Backend runs from `backend/` with `npm run dev` (nodemon) or `npm start` (node) on port `5000` by default.
- Frontend is static HTML/CSS/JS and must be served on port `3000` (CORS allows `http://localhost:3000` and `http://127.0.0.1:3000`).
- Frontend API calls point to `http://localhost:5000`.
- Do not commit real credentials or `.env` values.

## Developer Instructions

1. Prioritize readable, maintainable and beginner-friendly code.
2. Do not introduce unnecessary abstractions or complex patterns.
3. Follow the existing project architecture and naming conventions.
4. Reuse existing functions and components where appropriate.
5. Do not rewrite working code without a valid reason.
6. Do not install new dependencies without explaining why.
7. Do not introduce a new framework or change the technology stack.
8. Keep frontend, backend and database responsibilities separated.
9. Use async/await for asynchronous operations.
10. Handle errors properly and validate user inputs.

## Database Rules

1. Every fitness record must belong to an authenticated user.
2. Never trust user IDs supplied directly by the frontend.
3. Use the authenticated JWT identity to identify the current user.
4. Validate incoming data before saving it.
5. Do not expose passwords, tokens or sensitive information.

## Security Rules

1. Never expose environment variables or API secrets.
2. Never hardcode database credentials.
3. Never remove authentication or authorization checks.
4. Never weaken existing security to make a feature work.
5. Do not modify .env files unless explicitly authorized.

## Dashboard Data & Consistency Tracker

### Current dashboard state

- `frontend/html/dashboard.html` and `frontend/js/dashboard.js` render the dashboard from real data.
- The backend exposes a protected, owner-scoped `GET /api/dashboard/summary` endpoint (see `backend/routes/dashboardRoutes.js` and `backend/controllers/dashboardController.js`). It returns every workout and weight entry belonging to the authenticated user, plus the real all-time workout count and the onboarding profile when present.
- Do not keep hard-coded dashboard values as fallback data. Use loading, empty and error states instead.

### Available data sources

- Use the JWT in `localStorage` under `token` and send `Authorization: Bearer <token>`. Redirect to the login page when the token is missing or an API returns `401`.
- Workouts: `GET /api/workouts?limit=1..50` returns `{ success, workouts }`, sorted by `completedAt` descending. Important fields are `_id`, `title`, `focus`, `startedAt`, `completedAt`, `durationSeconds`, `exercises`, `createdAt`.
- Weight entries: `GET /api/weights` returns `{ success, entries }`, sorted by `recordedAt` descending. Important fields are `_id`, `weightKg`, `recordedAt`.
- Onboarding profile: `GET /api/onboarding/profile` returns `{ success, profile }`; a missing profile returns `404`. Use `profile.currentWeight` only as the user's starting/profile weight context, not as a real weight-entry record.
- Progress photos are not required for dashboard stats unless the user explicitly asks for them.
- Dashboard summary: `GET /api/dashboard/summary` returns `{ success, summary }` with `totalWorkouts`, all `workouts` and all `weights` for the authenticated user, plus the `profile` when available. The dashboard uses this endpoint because the workout list endpoint is capped at 50 records.

### Backend calculation rule

- The existing workout list endpoint is capped at 50 records. Do not calculate all-time workout totals, long streaks, monthly consistency or long date-range charts from that capped list.
- The dashboard uses the protected `GET /api/dashboard/summary` endpoint. It returns every workout and weight entry belonging to the authenticated user, so totals, calendar days, streaks and monthly consistency can be computed from the full record set.
- Every dashboard aggregation must filter by `req.user._id`. Never accept a user ID from the frontend for selecting another user's data.

### Consistency rules for the first version

- The consistency tracker represents workout consistency. A calendar day is active when the authenticated user has at least one workout with an effective workout date on that day.
- Use `completedAt` as the effective workout date; fall back to `startedAt` only if `completedAt` is missing.
- Display calendar days in the browser's local timezone. If consistency is aggregated on the server, pass an explicit timezone offset/date range or store a user timezone; do not silently group local days by UTC.
- Daily level: each calendar cell shows whether that local day has a workout. The month label and blank leading/trailing cells must be generated from real dates.
- The calendar should default to the current real month. If month navigation is added, the daily cells and monthly summary must update together for the selected month; future months must not contain fabricated activity.
- Monthly level: show the real month plus active workout days, total workouts in that month and a consistency percentage. For a completed month, use the number of days in that month as the denominator. For the current month, use days elapsed through today and label it as month-to-date.
- Streak: count consecutive active days. If today has no workout yet but yesterday did, the current streak may remain visible, but avoid showing a fake increase.
- Weight check-ins do not count as workout-active days in the first version unless the user explicitly changes this product rule.

### Dashboard content rules

- Total Workouts must be the user's real all-time workout count, not `workouts.length` from a capped response.
- Current Weight must come from the latest weight entry. If no entry exists, show an empty state or the onboarding weight clearly labeled as the starting/profile weight. Weight deltas must compare real entries, or compare the latest entry with onboarding `currentWeight` only when labeled as starting weight.
- The streak/consistency card must use calculated data. Remove hard-coded values such as `42`, `79.4 kg`, `5 days`, `88%`, `+12%` and `-1.1 kg`.
- The Weight Progress chart must use real weight entries sorted chronologically and always show the last 1 year (12 months). It must show an empty state when there are no entries in that period. Do not add a chart library; follow the Weight page's inline SVG approach.
- Recent Activities must merge real workouts and weight entries, sort them by effective date descending, and show a small number such as 5-8 items. Remove fake runs, fake durations and static activity names.
- The greeting may use `profile.name`; use a neutral greeting when the profile is unavailable. The Log Workout button should go to the existing workout option/form flow, and Upload Photo should navigate to the Progress Photos page.

### Dashboard visual target

- Use the Weight page as the main in-repo reference: `frontend/html/Weight/weightPage.html`, `frontend/css/weightPage.css` and `frontend/js/weightTracking.js`.
- Match its page header, refresh action, overview grid, solid cards, border/radius hierarchy, state blocks, spacing and responsive collapse.
- Top-level dashboard cards should use solid theme surfaces (`var(--panel)` or `var(--panel-2)`) with a clear `1px solid var(--border)` border and 14-16px radius. Nested rows, icons and calendar cells may use `var(--panel-2)` or `var(--panel-3)`.
- Avoid dashboard-only translucent gradients, large radial glows and decorative card `::after` halos. If the shared `.panel, .stat-card` gradient must be neutralized for the dashboard, scope the override to `.dashboard-page` in `dark-theme.css` and check every other page.
- Keep layout CSS in `dashboard.css`, shared colors/overrides in `dark-theme.css`, and do not change API URLs, authentication logic or existing element IDs solely for visual styling.

## Development Workflow

Before implementing a feature:
1. Explore the existing codebase.
2. Identify relevant frontend and backend files.
3. Understand existing APIs and database models.
4. Explain the proposed implementation.
5. Wait for approval before major architectural changes.

While implementing:
1. Work on one feature at a time.
2. Make small, focused changes.
3. Preserve existing functionality.
4. Follow existing coding conventions.

After implementing:
1. Explain every important file changed.
2. Run relevant tests and validation commands.
3. Fix errors introduced by your changes.
4. Summarize what was implemented.
5. Mention anything that remains unfinished.

## Code Quality

Write code that a junior developer can understand.
Avoid unnecessary one-liners and overly clever logic.
Use meaningful variable and function names.
Add comments where logic is not self-explanatory.
Prefer simple CSS instead of unnecessary root variables (use very minimal variables only where needed).
Keep styling changes in CSS; do not change HTML IDs, JavaScript hooks, API URLs or authentication logic just for visual updates.

## UI/UX Design Reference

- Take design inspiration from the Hevy website (https://hevy.com/).
- Use Hevy's browser website as a reference for modern fitness-focused UI/UX.
- Pay attention to its visual hierarchy, layout, navigation, workout presentation, cards, typography, spacing, and overall user experience.
- Aim for a clean, modern, minimal and professional fitness dashboard.
- Keep the interface intuitive and easy to use, especially for users with limited technical knowledge.
- Adapt design ideas to RaFitX's existing branding, color palette and project requirements.
- Do not directly copy Hevy's website, source code, branding, logos or proprietary assets.
- Before creating or modifying a UI, inspect the relevant Hevy page and the existing RaFitX interface, then propose a design that fits RaFitX.
- For the dashboard redesign, inspect the Weight page first and reuse its card, state, chart and spacing patterns before adding new dashboard-only styles.
- Maintain consistent design patterns across all RaFitX pages.

## Dark Theme & Visual Rules

- RaFitX uses a dark theme across all pages.
- Every HTML page must load `frontend/css/dark-theme.css` after its page-specific stylesheet.
- Page-specific layout CSS stays in its existing file; shared colors, components and overrides live in `dark-theme.css`.
- Background balance: about 80% near-black (`#070908`) and 20% muted dark green (`#0b1a13`). Avoid making the whole background bright green.
- Core palette: accent emerald `#5ee6a8`, panels `#111815` / `#151e1a`, borders `#24312b`, primary text `#f2f7f4`, muted text `#94a39d`.
- Status colors: danger `#ff7a7a`, warning `#ffb454`, info `#78c6ff`.
- Keep glows subtle. Use small, low-opacity shadows and clear borders instead of large neon halos or strong `drop-shadow` effects.
- Primary buttons use the emerald gradient with dark contrast text.
- Maintain responsive layouts: app sidebar stacks above content on small screens, dashboard cards and activity lists collapse gracefully.

## Icon Conventions

- Use inline SVG icons with Lucide-style strokes (`viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `stroke-width="1.8"` to `2.2`, rounded caps/joins).
- Keep the sidebar icon set consistent between `dashboard.html` and `workoutPage.html`:
  - Dashboard: layout/grid panels
  - Workouts: dumbbell
  - Weight: kettlebell/weight
  - Progress Photos: stacked images
  - Profile: user
- Dashboard stat icons: Total Workouts = dumbbell, Current Weight = scale, Streak/Consistency = flame or calendar-check, Progress/Monthly Consistency = trending-up.
- Do not add Calories or Steps cards/icons unless those data sources and calculations actually exist.
- Recent activity icons: workout = dumbbell, weight = scale or activity pulse. Do not show running/footprint activities unless real cardio/step data exists.
- Use Material Symbols only for rare secondary icons when a Lucide-style SVG is not suitable.
- Add `aria-hidden="true"` to decorative SVG icons.
- Do not use random or inconsistent icons for repeated navigation items.

## Validation Checklist

Before finishing a change:
1. Run `node --check` on changed JavaScript files.
2. Confirm every HTML page still includes `dark-theme.css`.
3. Check CSS braces are balanced and `git diff --check` passes.
4. Test affected pages in the browser (desktop and mobile widths if UI changed).
5. Verify existing login, onboarding, workout creation and workout history flows still work.
6. For dashboard data changes, test zero, one and multiple workouts/weights; loading, empty and error states; month boundaries; refresh; `401` handling; and confirm no hard-coded stats or activities remain.
7. Keep changes uncommitted unless the user explicitly asks to commit or push.