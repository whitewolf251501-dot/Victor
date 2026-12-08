import { executeWebSearch } from '../capabilities/adapters/web-search.adapter';
import { webFetchAdapter } from '../capabilities/adapters/web-fetch.adapter';

export interface DeepResearchSource {
  title: string;
  url: string;
  snippet: string;
  fetchedText?: string;
}

export interface DeepResearchReport {
  query: string;
  searchBackend: string;
  sources: DeepResearchSource[];
  summaryPoints: string[];
  generatedAt: string;
}

/**
 * M6.5 — Advanced Multi-Step Research Pipeline
 * Combines live web search with SSRF-guarded page fetching and source synthesis.
 */
export async function runDeepResearch(
  query: string,
  options?: { maxFetchPages?: number; timeoutMs?: number }
): Promise<DeepResearchReport> {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    throw new Error('Research query cannot be empty.');
  }

  const searchRes = await executeWebSearch(cleanQuery, { timeoutMs: options?.timeoutMs });
  const topHits = searchRes.results.slice(0, 5);
  const maxFetch = Math.min(2, options?.maxFetchPages ?? 2);

  const sources: DeepResearchSource[] = [];
  for (let i = 0; i < topHits.length; i++) {
    const hit = topHits[i];
    let fetchedText: string | undefined;
    if (i < maxFetch && hit.url) {
      try {
        const fetched = await webFetchAdapter.execute(
          { url: hit.url },
          { timeoutMs: options?.timeoutMs ?? 8000 }
        );
        const text = (fetched.data as { text?: string })?.text;
        if (text) fetchedText = text.slice(0, 1500);
      } catch {
        // Non-fatal: keep snippet if target page blocks bot fetch or fails SSRF check
      }
    }
    sources.push({
      title: hit.title,
      url: hit.url,
      snippet: hit.snippet,
      fetchedText,
    });
  }

  const summaryPoints = sources
    .filter((s) => s.snippet.trim().length > 0)
    .map((s) => `${s.title}: ${s.snippet}`);

  return {
    query: cleanQuery,
    searchBackend: searchRes.source,
    sources,
    summaryPoints,
    generatedAt: new Date().toISOString(),
  };
}
