This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Live intelligence notifications

The authenticated app shell subscribes to Supabase Realtime on `public.intelligence_notifications`. The notification center reads only the active workspace's records, shows digital changes as **Technology** and industrial discoveries as **Industrial**, and includes operational alerts in the global notification tray.

Configure these public browser settings in `.env.local` and in the frontend deployment environment:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-supabase-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-publishable-or-anon-key
```

These values must point to the same Supabase project where the `intelligence_notifications` table, organization-member RLS policies, and Realtime publication were installed. Do not use a service-role key in `NEXT_PUBLIC_*` variables. The user must be signed in and a member of the active workspace for notification reads and read-state updates to pass RLS.

The floating purple bell can be dragged anywhere within the viewport. Click it or the topbar bell to open the feed. Browser audio is blocked until a user gesture, so choose **Enable sound** once in the notification tray; new live notifications then play a short chime. Alerts are throttled to avoid playing a sound for every row during a large industrial discovery burst. The Technology page also shows recent Technology/Digital and Industrial updates with separate filters.

Personal notification state (per-user dismissals and reminders) is defined in `20261026_notification_user_state.sql`. Apply that additive migration to the same Supabase project before enabling the updated notification UI. The table is protected by RLS and keeps shared intelligence records intact: **Remove** hides an alert only from the current user's inbox, while the Dismissed filter can restore it. Reminders are stored per user and trigger in-app while a RivalMap tab is open; they are not guaranteed to fire when the browser is fully closed. Sound profile and volume settings are saved locally in the current browser.

Run the frontend checks from this directory:

```bash
npm ci
npx tsc --noEmit
npm run lint
npm run build
```
