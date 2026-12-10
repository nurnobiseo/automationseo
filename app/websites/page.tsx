"use client";
import { useEffect, useState } from "react";
import DashboardShell from "../../components/DashboardShell";
import { Card, CardTitle, EmptyState, PageHead } from "../../components/ui";
import { authedFetch, getCurrentUser, isSupabaseConfigured } from "../../lib/supabase";
import { loadWebsites, saveWebsites, type StoredWebsite } from "../../lib/audit";

const COMING_SOON = [
  { name: "Shopify", note: "Admin GraphQL API + metafields" },
  { name: "Webflow", note: "Data API + CMS collections" },
  { name: "Wix", note: "Wix APIs + SEO settings" },
  { name: "BigCommerce", note: "REST Management API" },
  { name: "Magento", note: "REST API + integration tokens" },
];

export default function WebsitesPage() {
  const [sites, setSites] = useState<StoredWebsite[]>([]);
  const [url, setUrl] = useState("");
  const [username, setUsername] = useState("");
  const [appPassword, setAppPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [msgOk, setMsgOk] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    setSites(loadWebsites());
    getCurrentUser().then((u) => setSignedIn(!!u));
    // Refresh the list from the server when signed in.
    void authedFetch("/api/websites")
      .then((r) => r.json())
      .then((d: { ok?: boolean; websites?: { id: string; url: string; cms: string; seoPlugin: string | null; connectedAt: string }[] }) => {
        if (d.ok && d.websites) {
          const mapped: StoredWebsite[] = d.websites.map((w) => ({
            id: w.id,
            url: w.url,
            cms: w.cms,
            seoPlugin: w.seoPlugin || "none",
            connectedAt: w.connectedAt,
          }));
          setSites(mapped);
          saveWebsites(mapped);
        }
      })
      .catch(() => undefined);
  }, []);

  const connect = async () => {
    setBusy(true);
    setMsg("");
    setMsgOk(false);
    try {
      const res = await authedFetch("/api/websites/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, username, appPassword }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        tested?: boolean;
        saved?: boolean;
        websiteId?: string;
        site?: { url: string; cms: string; seoPlugin: string };
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setMsg(data.error || "The connection test failed.");
        return;
      }
      setMsgOk(true);
      setMsg(
        data.message ||
          (data.saved
            ? `Connected — ${data.site?.url} is saved. SEO plugin: ${data.site?.seoPlugin || "none"}.`
            : "Connection test passed."),
      );
      if (data.saved && data.websiteId && data.site) {
        const next = [
          {
            id: data.websiteId,
            url: data.site.url,
            cms: data.site.cms,
            seoPlugin: data.site.seoPlugin,
            connectedAt: new Date().toISOString(),
          },
          ...sites.filter((s) => s.url !== data.site?.url),
        ];
        setSites(next);
        saveWebsites(next);
      }
      setAppPassword("");
    } catch {
      setMsg("The request failed. Check the URL and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DashboardShell>
      <PageHead
        title="Websites"
        sub="Connect a WordPress site with an Application Password — never your main password. AutomationSEO can then apply auto-fixes directly on the site, with rollback."
      />

      <Card className="p-5">
        <h2 className="text-[15px] font-bold text-ink">Connect a WordPress website</h2>
        {!isSupabaseConfigured && (
          <p className="mt-2 rounded-[12px] bg-amberSoft px-3 py-2 text-[13px] text-amber">
            Supabase is not set up on this site yet, so connected websites cannot be saved. The
            connection test below still runs live — sign in and connect Supabase to save websites.
          </p>
        )}
        {isSupabaseConfigured && !signedIn && (
          <p className="mt-2 rounded-[12px] bg-amberSoft px-3 py-2 text-[13px] text-amber">
            You are not signed in. The connection test runs live, but the website will only be
            saved after you sign in.
          </p>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-semibold">
            Website URL
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com"
              className="mt-1 w-full rounded-full border border-line bg-white px-4 py-2.5"
            />
          </label>
          <label className="block text-sm font-semibold">
            WordPress username
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              autoComplete="username"
              className="mt-1 w-full rounded-full border border-line bg-white px-4 py-2.5"
            />
          </label>
          <label className="block text-sm font-semibold sm:col-span-2">
            Application Password
            <input
              value={appPassword}
              onChange={(e) => setAppPassword(e.target.value)}
              placeholder="xxxx xxxx xxxx xxxx"
              type="password"
              autoComplete="new-password"
              className="mt-1 w-full rounded-full border border-line bg-white px-4 py-2.5"
            />
            <span className="mt-1 block text-xs font-normal text-muted">
              In WordPress: Users → Profile → Application Passwords → create a new one. Your main
              password is never asked for, and the Application Password is stored encrypted
              (AES-256-GCM).
            </span>
          </label>
        </div>
        <button
          onClick={() => void connect()}
          disabled={busy}
          className="mt-4 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white hover:bg-primaryDark disabled:opacity-50"
        >
          {busy ? "Testing connection…" : "Test & Connect"}
        </button>
        {msg && (
          <p className={`mt-3 text-sm font-medium ${msgOk ? "text-green" : "text-red"}`}>{msg}</p>
        )}
      </Card>

      <Card className="mt-4">
        <CardTitle>Connected Websites ({sites.length})</CardTitle>
        {sites.length === 0 ? (
          <EmptyState
            title="No websites connected yet"
            body="Connect a WordPress site above. Once connected, audits of that site get Apply Fix buttons, and every fix can be rolled back."
          />
        ) : (
          <ul className="px-5 pb-5 pt-2">
            {sites.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 border-b border-line/60 py-3 last:border-b-0">
                <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-primaryPale text-[15px] font-bold text-primary">
                  W
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-ink">{s.url}</span>
                  <span className="block text-xs text-muted">
                    {s.cms} · SEO plugin: {s.seoPlugin} · connected{" "}
                    {new Date(s.connectedAt).toLocaleDateString()}
                  </span>
                </span>
                <span className="rounded-full bg-greenSoft px-2.5 py-1 text-[11px] font-semibold text-green">
                  Connected
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="mt-4">
        <CardTitle>Other platforms — coming soon</CardTitle>
        <p className="px-5 pb-2 pt-1 text-sm text-muted">
          Only WordPress can be connected in v1. The platforms below are not connected and are
          never shown as connected.
        </p>
        <ul className="px-5 pb-5 pt-1">
          {COMING_SOON.map((p) => (
            <li key={p.name} className="flex items-center gap-3 border-b border-line/60 py-2.5 text-[13px] last:border-b-0">
              <span className="font-semibold text-ink">{p.name}</span>
              <span className="text-muted">{p.note}</span>
              <span className="ml-auto rounded-full bg-[#F1EEF7] px-2.5 py-0.5 text-[11px] font-semibold text-muted">
                Coming soon
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </DashboardShell>
  );
}
