import { NextRequest } from "next/server";

export async function GET(req: NextRequest): Promise<Response> {
  const query = req.nextUrl.searchParams.get("q")?.trim() || "";
  const lang = req.nextUrl.searchParams.get("lang") || "pt-BR";

  if (!query) {
    return Response.json({ ok: false, summary: "" }, { status: 400 });
  }

  try {
    // 1) Try DuckDuckGo Instant Answer API (free, no key)
    const ddgRes = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`,
      { signal: AbortSignal.timeout(5000) },
    );
    if (ddgRes.ok) {
      const ddg = (await ddgRes.json()) as {
        AbstractText?: string;
        Answer?: string;
        Heading?: string;
        AbstractURL?: string;
        RelatedTopics?: Array<{ Text?: string }>;
      };
      const direct = ddg.AbstractText || ddg.Answer || ddg.RelatedTopics?.[0]?.Text;
      if (direct && direct.trim().length > 10) {
        return Response.json({
          ok: true,
          source: "DuckDuckGo",
          title: ddg.Heading || query,
          summary: direct.trim(),
          url: ddg.AbstractURL || "",
        });
      }
    }

    // 2) Fallback to Wikipedia REST summary (PT or EN)
    const wikiLang = lang.startsWith("pt") ? "pt" : "en";
    const wikiSearchRes = await fetch(
      `https://${wikiLang}.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=1&namespace=0&format=json`,
      { signal: AbortSignal.timeout(5000) },
    );
    if (wikiSearchRes.ok) {
      const searchArr = (await wikiSearchRes.json()) as [string, string[]];
      const topTitle = searchArr?.[1]?.[0];
      if (topTitle) {
        const summaryRes = await fetch(
          `https://${wikiLang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topTitle)}`,
          { signal: AbortSignal.timeout(5000) },
        );
        if (summaryRes.ok) {
          const wiki = (await summaryRes.json()) as {
            title?: string;
            extract?: string;
            content_urls?: { desktop?: { page?: string } };
          };
          if (wiki.extract) {
            return Response.json({
              ok: true,
              source: "Wikipedia",
              title: wiki.title || topTitle,
              summary: wiki.extract.trim(),
              url: wiki.content_urls?.desktop?.page || "",
            });
          }
        }
      }
    }

    return Response.json({
      ok: true,
      source: "none",
      title: query,
      summary: "",
    });
  } catch (err) {
    return Response.json(
      {
        ok: false,
        summary: "",
        error: err instanceof Error ? err.message : "Search failed",
      },
      { status: 502 },
    );
  }
}
