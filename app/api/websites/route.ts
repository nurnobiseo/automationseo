import { NextRequest, NextResponse } from "next/server";
import { getUserFromRequest, listWebsitesServer } from "../../../lib/supabase-server";

export const dynamic = "force-dynamic";

/** GET /api/websites — list the signed-in user's connected websites. */
export async function GET(req: NextRequest) {
  const user = await getUserFromRequest(req);
  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Sign in to see your connected websites." },
      { status: 401 },
    );
  }
  const sites = await listWebsitesServer(user.id);
  return NextResponse.json({
    ok: true,
    websites: sites.map((s) => ({
      id: s.id,
      url: s.url,
      cms: s.cms,
      seoPlugin: s.seo_plugin,
      connectedAt: s.connected_at,
    })),
  });
}
