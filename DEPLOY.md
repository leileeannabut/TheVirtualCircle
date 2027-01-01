# Deploying The Virtual Circle yourself, step by step

This guide assumes no coding experience. You need a **Cloudflare** account and a **Google** account, both on free plans (GitHub is optional). Budget about an hour the first time.

> **The one rule:** never rename or retype file names. The site only works when every file keeps its exact name (`join.html`, `tokens.css`, `_worker.js`…). On Windows, turn on **File Explorer → View → Show → File name extensions** first, so you see the real names.

---

## Part A: The site files

Unzip the download. Everything Cloudflare needs is in **one folder: `public`**. It holds every page, the styles, the logo and icons, and **`_worker.js`, the whole server** (sign-up, the database, payments) in a single file. The other folders (`src`, `dev`) are the source code and tests for developers; Cloudflare doesn't need them.

You also get **`TheVirtualCircle-site.zip`**, which is the same `public` folder already zipped. That's the easiest thing to upload.

---

## Part B: Cloudflare (website, server and database)

### B1. Create the database
1. Sign in at **dash.cloudflare.com**.
2. In the left menu: **Storage & Databases → D1 SQL Database → Create**.
3. Name it `virtual-circle` and click **Create**. You don't need to add any tables; the site creates them itself.

### B2. Put the website online (choose one way)

**Way 1, drag and drop (easiest, no GitHub):**
1. Left menu: **Workers & Pages → Create → Pages tab → Use direct upload** (it may say *Drag and drop your files*).
2. Give the project a name (this becomes `your-name.pages.dev`) and click **Create project**.
3. Drag **`TheVirtualCircle-site.zip`** (or the `public` folder) into the box and click **Deploy site**.
4. **To update the site later:** open the project → **Create new deployment** → drag in the new zip.

> Already have a project connected to GitHub? Cloudflare doesn't allow drag and drop on those. Either create a new project this way (it gets a new address; then repeat B3 and B4 for it, and update the Google redirect address in Part C), or use Way 2.

**Way 2, GitHub (updates automatically when you change files on GitHub):**
1. On **github.com**, open your repository (or click **New** to create one).
2. Click **Add file → Upload files**, drag in the **`public` folder itself** from your computer (plus the other folders and files if you like), and click **Commit changes**. GitHub keeps the folder and names as long as you drag them in rather than creating files by hand.
3. Check: open `public` on GitHub. You must see `_worker.js`, `index.html`, `join.html`, and the folders `css`, `js` and `img`.
4. In Cloudflare, left menu: **Workers & Pages → Create → Pages tab → Connect to Git**, choose the repository, and use exactly these settings:
   | Setting | Value |
   |---|---|
   | Production branch | `main` |
   | Framework preset | **None** |
   | Build command | *(leave empty)* |
   | Build output directory | `public` |
5. Click **Save and Deploy**. The first build takes about a minute.

> **Fixing a repository with broken file names** (pages ending in `.js` instead of `.html`, files without extensions): you don't need to delete or rename anything. Do step 2 again with the new `public` folder: GitHub replaces the files that share a name and adds the missing ones. Old wrongly named files are simply ignored. Cloudflare redeploys by itself within a minute or two.

### B3. Connect the database to the website
1. Open your Pages project → **Settings → Bindings → Add → D1 database**.
2. Variable name: `DB` (capital letters). Database: `virtual-circle`. Save.

### B4. Add your secret keys
Open **Settings → Variables and Secrets → Add**. Choose type **Secret** for each one.

| Name | What to put | Required? |
|---|---|---|
| `PEPPER` | A long random string of 40+ characters. Use a password manager's generator, or random.org/strings. Save a copy somewhere safe and **never change it**. | **Yes** |
| `SETUP_CODE` | 20+ random characters from a password generator (16 minimum), like `PEPPER` but a **different** value. Save it in your password manager. You type it once at `/setup.html` to become the Founder (Part D). After 20 wrong tries the claim locks until you set a new code. | **Yes**, for admin access |
| `PORTAL_URL` | Only if the VA Bootcamp (LMS) moves to another address: that address, for "Sign in with The Virtual Circle" | No |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From Part C | Yes, for ID uploads |
| `SEMAPHORE_KEY` | Your Semaphore SMS API key (semaphore.co) | Optional (see note) |
| `GEMINI_API_KEY` | Free key from aistudio.google.com → Get API key | Optional (better AI practice clients and Circle Host replies; simple built-in answers are used without it) |
| `PAYMONGO_SECRET_KEY`, `PAYMONGO_WEBHOOK_SECRET` | From the PayMongo dashboard (Part E) | When you start charging |
| `XENDIT_SECRET_KEY`, `XENDIT_CALLBACK_TOKEN` | From the Xendit dashboard (Part E) | For USD invoices and payouts |

> **About SMS:** with `SEMAPHORE_KEY`, members confirm their mobile number with a texted code. Semaphore is prepaid per message, so it's the one small running cost; check their current rates. **Without it, sign-up simply skips the code step** and the ID + selfie review is the identity check (Circle Ops marks those members "mobile not verified"). The code step switches on by itself as soon as you add the key.

### B5. Redeploy
Secrets and bindings only take effect after a new deployment. **Way 1:** open the project → **Create new deployment** → drag the zip in again. **Way 2:** **Deployments** → **⋯** next to the latest one → **Retry deployment**.

Open your site. If it says *"Setup needed: add the D1 database binding"*, recheck B3 and redeploy.

---

## Part C: Google Drive for private paperwork (free)

ID photos, selfies, proof-of-work files and BIR 2307 PDFs are saved in **your own Google Drive**.

1. Go to **console.cloud.google.com** and sign in with the Google account that should hold the files.
2. At the top, click the project picker → **New project**, name it `Virtual Circle`, and click **Create**. Make sure it's selected.
3. **APIs & Services → Library**, search for **Google Drive API**, and click **Enable**.
4. **APIs & Services → OAuth consent screen** (or *Google Auth Platform → Branding*):
   - User type: **External**.
   - App name `The Virtual Circle`, your email for support and developer contact. Save.
   - **Data access / Scopes → Add scopes**: tick `.../auth/drive.file` ("See, edit, create and delete only the specific Google Drive files you use with this app"). Save.
   - **Audience / Publishing status → Publish app → Confirm** so it says **In production**. This matters: in *Testing*, Google disconnects you every 7 days. `drive.file` doesn't require Google's review.
5. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**.
   - Authorized redirect URIs → **Add URI**: `https://YOUR-SITE.pages.dev/api/oauth/google/callback` (use your real address from B2; add your custom domain too if you have one).
   - Click **Create** and copy the **Client ID** and **Client secret**.
6. Put them into Cloudflare as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (B4), then **Retry deployment** (B5).
7. You'll click **Connect Google Drive** in Part D. Google may show "Google hasn't verified this app": click **Advanced → Go to The Virtual Circle**. It's your own app.

---

## Part D: Become the Founder (admin access)

1. Open **your-site/setup.html**. It checks your deployment. If it says **"The site's API isn't running"** or **"Connect the database"**, follow the steps it shows, then click **Check again**.
2. When it says **"API and database are working"**, click **Create my account**. Register (choose **A client / recruiter** if you're not joining as a VA). You'll come straight back to the setup page.
3. Enter your `SETUP_CODE` (from B4) and click **Make me the Founder**. You land in **Circle Ops**. This works only once: after that, only the Founder can give anyone admin roles.
4. **Circle Ops → Settings → Connect Google Drive**, sign in, and approve. You should see "Google Drive connected".
5. Still in **Circle Ops → Settings**, set:
   - `site_url`: your site address.
   - `countdown_ends_at`: optional.
   - `company_name`, `company_tin`, `company_address`: for BIR 2307.
   - `crisis_resources`: **call and verify every number** before launch.

> No setup code? You can still do it by hand: Cloudflare → D1 → virtual-circle → Console, run `UPDATE users SET role = 'founder', status = 'active', va_rank = 4 WHERE email = 'you@example.com';` and refresh.

Your team (GM, EA, Admin/IT, CPA): ask them to register, then change their role in **Circle Ops → People**.

---

## Part E: Taking payments (when you're ready)

PayMongo and Xendit require a **registered business**: a DTI-registered sole proprietorship is the usual start, plus BIR registration so you can issue receipts and 2307s. Apply on their sites. Approval takes days to weeks.

**PayMongo** (GCash, Maya, cards, in pesos):
1. In the dashboard, open **Developers → API keys** and copy the secret key into `PAYMONGO_SECRET_KEY`.
2. **Developers → Webhooks → Add**: URL `https://YOUR-SITE/api/webhooks/paymongo`, event `checkout_session.payment.paid`. Copy the webhook secret into `PAYMONGO_WEBHOOK_SECRET`.
3. Donations then confirm themselves (GCash, or QR Ph for GoTyme and other banks). Ask PayMongo to turn on **QR Ph** for your account. With a `sk_test_` key only the owner sees this, and test donations are never counted.

**Xendit** (USD invoices for squad retainers, GCash payouts to members):
1. **Settings → API keys**: create a secret key and put it in `XENDIT_SECRET_KEY`.
2. **Settings → Webhooks / Callbacks**: set the Invoice paid URL to `https://YOUR-SITE/api/webhooks/xendit` and copy the verification token into `XENDIT_CALLBACK_TOKEN`.

Retry the deployment after adding keys. Until payments are configured, paid buttons show "Payments are not configured yet", and everything free keeps working.

---

## Part F: Updating the site later

**Way 1 (drag and drop):** project → **Create new deployment** → drag in the new `TheVirtualCircle-site.zip`. **Way 2 (GitHub):** upload the new `public` folder (Add file → Upload files) and commit; Cloudflare deploys it within a minute or two. Either way, database changes are applied automatically on the next visit and existing data is kept.

## Part G: Your first week after launch

1. **Invite 5–10 trusted co-VAs first.** Approve their ID checks in **Circle Ops → KYC queue** and set each one's rank (proof of work for tenured VAs).
2. **Start the Circle Hosts:** in **Circle Ops → Hosts**, set **Day 1** to your launch date and look over the first week of posts (edit or skip anything). The hosts are labeled AI helpers and start posting on their own; switch them off there any time. See [LAUNCH.md](LAUNCH.md).
3. **Pick your first Founding Ambassadors:** ask your most helpful co-VAs to apply at **More → Founding Ambassadors**, then approve them in **Circle Ops → Creators**. Each gets 90 days of free Tier 2.
4. **Seed the circle yourself too:** post a few real wins and questions on Circle Feed. Staff can also set the weekly Circle Laughs prompt; if nobody has set one that week, Punchline posts one on Monday.
5. **Write one course** from your own experience in the **Circle Academy editor** (More menu), or edit the three starter courses.
6. **Recruit** (use [RECRUITING.md](RECRUITING.md) for who to invite and what to say): Proven VAs to teach on **Circle Mentors** (they need Tier 2), PRC-licensed practitioners for **Circle Wellness** (verify their license in Circle Ops → People), and VA comedians and writers for **Circle Laughs** (approve them in Circle Ops → Creators).
7. **Keep the Mon/Wed/Fri rhythm** in Circle Ops: Monday pulse, Wednesday escalations (reports, disputes, flags), Friday strategy (requests, refunds, squads).

## Troubleshooting

| You see | Fix |
|---|---|
| A button or page does nothing, sign-up goes back to the form, or "The Circle's server isn't answering" | Files were renamed or are missing. Upload the `public` folder again exactly as downloaded (B2), never renaming files. `/setup.html` checks what's wrong |
| "Setup needed: add the D1 database binding" | B3, then redeploy (B5) |
| I can't open Circle Ops | Part D: claim Founder at `/setup.html` with your `SETUP_CODE` |
| "ID uploads open soon" | Circle Ops → Settings → Connect Google Drive (Part C) |
| "Google Drive access was revoked or expired" | Publish the OAuth app to *In production* (C4), then Reconnect in Circle Ops |
| No SMS arrives | Check `SEMAPHORE_KEY` and your Semaphore credit balance. (Without a key, there's no code step at all.) |
| "Payments are not configured yet" | Part E |
| Circle Hosts aren't posting | Circle Ops → Hosts: check they're switched on and Day 1 is set. They post when the site gets visits (any page), at most every 10 minutes |
| A page looks old after an update | Hard refresh (Ctrl+Shift+R / Cmd+Shift+R) |
| Anything else | Pages project → Deployments → latest → Functions logs |
