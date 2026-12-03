# Augnito CS Centre of Excellence on Azure

One site on Azure Static Web Apps with two tools, each at its own link:

- `/` landing page with links to both tools
- `/roster/` CS roster
- `/reports/` CS Report Studio

People sign in with their Augnito Microsoft account. Only people in `api/config/users.json` can open either tool. Report Studio is served by the server only to people on that list, because it contains client names.

```
app/                        the pages and the sign-in rules (staticwebapp.config.json)
app/roster/                 the roster page
app/reports/                a small page that loads Report Studio after checking access
api/                        the server: saves roster data and enforces who can change what
api/pages/reports.html      CS Report Studio itself
api/config/users.json       who can sign in, and their role
api/data/accounts.json      the client list (Enterprise accounts, Oct 2026)
initial-data.json           the current plan, to load once after the first deployment
.github/workflows/          the hourly Keka leave sync (switched on later)
```

## Roles

Regions: GCC (UAE, Qatar, Oman, Bahrain, Kuwait), KSA (Saudi Arabia) and India. A manager can allocate work in their own regions only.


| Role | Who | Can do |
| --- | --- | --- |
| Manager | Iyaz (all regions), Manjari (India), Sam (GCC), Vinayak (KSA) | Allocate work that has nobody assigned, reassign work, edit anyone's work and leave in their regions, book their own work |
| CSM | India: Sonu, Sameer, Sagar, Raghuram, Abhijeet. KSA: Alem Sisay Ghebre Medhin, Ibrahim Yaser, Saleh Salem Alhuraibi | Book, change and delete their own work and leave, set the stage of their own clients, add work with nobody assigned for a manager to allocate. Cannot touch anyone else's records |
| Admin | Rakshith | Settings, team, holidays, clients, loading backups. Cannot allocate work |
| Viewer | Chethan and leadership | See everything, change nothing |

The rules are enforced by the server (`api/src/lib/rules.js`), not just hidden in the page. Every change records who made it and when, and is written to a change log (`/api/audit`, managers and admins).

## Part 1: create the Azure resources (about 20 minutes)

You need an Azure subscription and Contributor rights on a resource group. If someone in IT manages Azure, send them this section.

1. **Resource group.** In the Azure portal, create a resource group, for example `rg-cs-roster`, in Central India.
2. **Storage account.** Create a Storage account in that group (Standard, LRS is enough). Open it, go to **Security + networking > Access keys**, and copy **Connection string** for key1. The app creates its two tables (`roster`, `rosteraudit`) on first use.
3. **Static Web App.** Create a Static Web App in the same group:
   - Plan: **Free** is enough to start. Use **Standard** if you want sign-in locked to the Augnito tenant (see Part 5).
   - Deployment source: **GitHub** (recommended) or **Other** if you will deploy from a laptop (Part 2, option B).
   - Build details: App location `app`, Api location `api`, Output location empty.
4. **App settings.** Open the Static Web App, go to **Settings > Environment variables**, and add:
   - `ROSTER_STORAGE`: the connection string from step 2.

## Part 2: deploy the code

**Option A: GitHub (recommended).** Create a private repository, push the contents of this folder, and connect it when creating the Static Web App (step 3 above). Azure adds a deployment workflow to the repository; every push to `main` redeploys.

**Option B: from a laptop.** Install Node.js 20, then:

```
npm install -g @azure/static-web-apps-cli
cd api && npm install && cd ..
swa deploy ./app --api-location ./api --deployment-token <token from the Static Web App's Overview > Manage deployment token> --env production
```

## Part 3: users and data

1. **Add people.** Edit `api/config/users.json`: replace each `REPLACE-WITH-DOMAIN` email with the exact Microsoft work email the person signs in with, and redeploy. To change users without redeploying, paste the same JSON into an app setting called `ROSTER_USERS_JSON`; it takes priority over the file.
2. **Sign in.** Open the site's URL. You are sent to the Microsoft sign-in page, then to the landing page with links to both tools. Someone not in `users.json` sees "doesn't have access" and can see no data.
3. **Load the current plan.** Signed in as an admin, go to **Settings > Back up or move the data > Load a backup into the shared roster** and choose `initial-data.json`. For the very latest, first click **Download backup** in the claude.ai version of the roster and load that file instead.
4. **Check.** Open GCC, KSA and India and confirm the bookings, leave and the Nobody assigned row match.

## Part 4: Keka leave sync

The code is in place and switched off. It turns on when the Keka settings exist.

1. **Confirm API access with HR.** Keka's API is available on accounts with API access enabled. Ask the Keka admin to generate API credentials: a **client ID**, **client secret** and **API key**.
2. **Add app settings** to the Static Web App:

| Setting | Value |
| --- | --- |
| `KEKA_BASE_URL` | Your Keka address, for example `https://augnito.keka.com` |
| `KEKA_CLIENT_ID` | From Keka |
| `KEKA_CLIENT_SECRET` | From Keka |
| `KEKA_API_KEY` | From Keka |
| `KEKA_SYNC_KEY` | A long random string you make up (at least 24 characters), used by the scheduler |

3. **Map people.** In `users.json`, fill `kekaEmployeeId` for each CSM with the employee identifier Keka uses for them, and redeploy.
4. **Dry run.** This fetches leave from Keka but saves nothing, and shows the first three records so the field names can be checked:

```
curl -X POST -H "x-sync-key: <KEKA_SYNC_KEY>" "https://<your-app>/api/keka/sync?dryRun=1"
```

   Check that each record has an employee identifier, from and to dates, and a status. If Keka's status values differ from the defaults (approved: `1` or `approved`; pending: `0`, `pending` or `requested`), set `KEKA_STATUS_APPROVED` and `KEKA_STATUS_PENDING` as comma-separated lists. If the field names differ, adjust `api/src/lib/keka.js` (one place, marked).
5. **First sync.** Remove `?dryRun=1` and run it again, or click **Sync now** on the Leave and holidays tab. Keka leave appears with source "Keka" and can only be changed in Keka.
6. **Schedule it.** In the GitHub repository, add the secrets `ROSTER_URL` and `KEKA_SYNC_KEY`, then enable the **Keka leave sync** workflow. It runs hourly during Indian working hours. Leave rejected or cancelled in Keka is removed on the next sync.

## Part 5: hardening (optional)

- **Lock sign-in to the Augnito tenant.** On the Free plan, anyone with a Microsoft account can reach the sign-in page, but only people in `users.json` can see or change data. On the Standard plan you can register an app in Microsoft Entra ID and set a custom `aad` provider in `staticwebapp.config.json` pointing at Augnito's tenant, so outsiders cannot sign in at all.
- **Backups.** Admins can download a full backup from Settings at any time. Azure Storage can also keep point-in-time copies.

## Updating Report Studio

Replace `api/pages/reports.html` with the new Report Studio file (keep the name) and redeploy. Nothing else changes.

## Local testing

Install Azure Functions Core Tools and the SWA CLI, run Azurite (`npx azurite-table`), copy `api/local.settings.example.json` to `api/local.settings.json`, then `swa start ./app --api-location ./api`. The SWA CLI shows a mock sign-in page where you can type any email from `users.json`. `cd api && npm test` checks the permission rules.
