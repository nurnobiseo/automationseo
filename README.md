# AutomationSEO — AI-Powered SEO Audit & Auto-Fix Platform

Scan a website, detect real SEO issues, and fix them in bulk with one click.
Connect WordPress with an Application Password, run a live multi-page audit,
review rule-based suggested fixes, apply them on the live site, verify, and
roll back any fix.

## What is real, what is honest

- **Audit** (`POST /api/audit`): crawls up to 50 same-origin pages live and
  detects missing/duplicate/long titles and descriptions, H1 problems, thin
  content, missing alt text, missing canonical, missing Open Graph, missing
  schema, broken internal links, sitemap/robots problems and slow TTFB.
  Score 0–100 + grade. No demo data — until a site is audited, every
  dashboard stat shows an honest empty state.
- **Suggested fixes** are rule-based (built from the page's own H1, first
  paragraph, slug or filename) and labelled "Suggested fix". They are not
  AI output. H1/thin-content/broken-link/schema issues are review/manual
  only and are never auto-applied.
- **WordPress connector (v1)**: Application Password auth (never the main
  password), stored AES-256-GCM encrypted (`ENCRYPTION_KEY`). Applies title /
  description / canonical via Yoast or Rank Math meta fields, alt text via
  the media endpoint, then re-fetches the live page to verify. Every fix
  stores its before-value so it can be rolled back.
- **Other CMS** (Shopify, Webflow, Wix, BigCommerce, Magento) are shown as
  "Coming soon" and are never fake-connected.
- **Pricing**: Free plan is the real product (1 website, full audit +
  fixes). Pro/Agency are "Coming soon" — no checkout anywhere.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in Supabase + ENCRYPTION_KEY
npm run build
npm start
```

`ENCRYPTION_KEY` must be 64 hex chars: `openssl rand -hex 32`.
Without it, website connecting is refused with an honest message.
Without Supabase, login and saving websites/fixes stay disabled and the
pages say so — the audit still works.

## Supabase

Run `supabase/schema.sql` once in the Supabase SQL editor. Add the redirect
URL `https://<domain>/**` in Authentication → URL Configuration.

## One unverified step

End-to-end apply-fix / rollback against a real WordPress site needs the
user's own WordPress test site + Application Password. It was not run
against any live site (and never against nurnoby.com). The connect route
with bad credentials and the apply-fix route with no connected website are
verified to return honest errors.
