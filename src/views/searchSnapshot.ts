export type Keyword = {
  keyword: string;
  volume: number | null;
  difficulty: number | null;
  cpc: number | null;
  desktop: number | null;
  mobile: number | null;
  previous: number | null;
};
const metric = (v: unknown, max = 1e12) =>
  typeof v === "number" && v >= 0 && v <= max ? v : null;
const rank = (v: unknown) =>
  typeof v === "number" && Number.isSafeInteger(v) && v > 0 ? v : null;
export function snapshot(value: any) {
  const response = value?.result ?? value;
  if (response?.isError || value?.error)
    throw Error("Conqueror returned an error.");
  const data = response?.structuredContent ?? response?.data ?? response;
  const tracked = Array.isArray(data?.results?.rows);
  const rows = tracked ? data.results.rows : data?.rows;
  if (!Array.isArray(rows) || rows.length > 10000)
    throw Error(
      "Choose a Conqueror keyword or rank tracker result with up to 10,000 rows.",
    );
  const items: Keyword[] = rows.map((r: any) => {
    if (
      typeof r?.keyword !== "string" ||
      !r.keyword.trim() ||
      r.keyword.length > 500
    )
      throw Error("Each row must contain one keyword.");
    return {
      keyword: r.keyword.trim(),
      volume: metric(r.searchVolume),
      difficulty: metric(r.keywordDifficulty, 100),
      cpc: metric(r.cpc),
      desktop: rank(r.desktop?.position),
      mobile: rank(r.mobile?.position),
      previous: rank(r.desktop?.previousPosition),
    };
  });
  return { items, tracked, total: metric(data.totalCount) ?? items.length };
}
