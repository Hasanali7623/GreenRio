# Green Rio Stock Management System

A frontend-only Green Rio banquet and kitchen inventory workspace developed by Halitech with React JSX, Vite, Tailwind CSS, React Router and Lucide React.

## Run locally

Use Node.js 22 or newer.

```bash
npm install
npm run dev
```

Open the URL printed by Vite. Run the checks and production build with

```bash
npm test
npm run build
npm run preview
```

## Demo sign-in

| Admin | Username | Demo password |
| --- | --- | --- |
| Aarav Mehta | `admin1` | `Demo@123` |
| Nisha Patel | `admin2` | `Demo@456` |

The sign-in page can fill either demo account. Both admins have the same access. Their names and credentials are configured in `src/data/admins.json`. Older browser sessions with a previously changed demo password continue to use that password.

Authentication and persistence are simulated in the browser. The demo credentials are public in the source. Do not enter real passwords or client information. There is no backend or database connection.

## Everyday workflows

- **Dashboard** shows inventory summaries, today's department usage, recent entries and low-stock alerts. Select a department's details to review its usage.
- **Banquet Management** contains inventory, monthly counts and history. Record purchases or damage and loss from the inventory page. Open an item to issue or return reusable stock and review its history.
- **Kitchen Management** contains Cold Items, Kirana Items, Daily Usage, Daily Count and History. Record usage and wastage directly against central stock for Punjabi, Pantry, Chinese, Tandoor or Chapati. Existing South Indian records remain available as archived history.
- **Reports** offers daily kitchen stock, department daily usage, department wastage and monthly banquet stock. Select a date or month and export the filtered results as CSV.
- **Activity Logs** preserves the admin, time, action and quantity changes. Open a record for the full details.

Kitchen usage and wastage deduct from central inventory once. Departments identify usage and do not hold separate stock balances. Daily kitchen and monthly banquet counts create traceable adjustments when quantities differ, and finalized counts are locked. Opening balances come from the recorded ledger, including prior adjustments.

Inventory deletion archives the item and preserves its history. Resolve remaining stock and outstanding issues before archiving. Corrections to usage retain the original records in the audit trail.

## Demo data

Sample data is seeded on first use and saved in this browser's localStorage. Existing version-one inventory, transactions, counts and activity logs are retained. When an existing department ledger is first opened, outstanding balances are reconciled to central stock with paired, audited adjustments. Earlier transfers, usage and counts remain available as history. Earlier usage and department counts are read-only.

To reset the demo, clear this site's browser storage. This also removes the browser's saved changes.

## Project layout

```text
src/
  components/  Layout, forms, tables and stock controls
  context/     Demo authentication, inventory and notifications
  data/        Fixed demo admins and inventory catalogue
  pages/       Dashboard, management, reports and activity
  routes/      Simulated route protection
  services/    Mock persistence, stock ledgers and reports
  utils/       Dates, units and CSV export
tests/         Stock, department, usage and report tests
```

The centralized mock service in `src/services/mockService.js` is the integration point for a future API. Stock calculations live in `src/services/ledger.js` and `src/services/departmentLedger.js`.

Inter and Playfair Display are bundled locally under the SIL Open Font License. Their licenses are in `src/assets/fonts/green-rio/`. Noto Sans remains available as a fallback. The login uses the supplied `public/image/Pasted image.png` photograph and a temporary Green Rio monogram.
# GreenRio
