APNI MOTION STUDIO - UPGRADE TO PRO PAGE

Copy these files into D:\ApniMotionStudio, keeping the same relative paths:

1. src/pages/DashboardPage/DashboardPage.tsx  (replace existing file)
2. src/pages/UpgradePlansPage/UpgradePlansPage.tsx  (new file)
3. src/pages/UpgradePlansPage/UpgradePlansPage.css  (new file)
4. src/services/plansApi.ts  (new file)

DashboardPage.css is included for reference and can remain unchanged. The ZIP includes the same CSS from the current My Workspace Step 1 package.

The Media Library sidebar item now opens the Upgrade to Pro plans page. The page fetches active plan rows from GET /api/plans and displays the database values. Back to workspace returns to My Workspace.

Checkout is intentionally disabled. No plan is purchased or activated in this phase.

The API base URL uses VITE_API_BASE_URL if configured; otherwise it uses http://localhost:5000/api.

After copying files:
  npm run build
  npm run dev

Keep the backend running separately with:
  cd D:\ApniMotionStudioBackend
  npm run dev
