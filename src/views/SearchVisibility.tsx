import { useEffect, useState } from "react";
import { isDemoMode } from "../demo/demoMode";
import { fetchSearchVisibility } from "../services/api";
import { snapshot } from "./searchSnapshot";
import "./search-visibility.css";
const example = {
  rows: [
    ["b2b audience segmentation", 1300, 39, 6.5],
    ["account scoring model", 720, 33, 4],
    ["marketing operations", 5400, 72, 9],
    ["customer match list", 480, 27, null],
    ["incrementality testing", 2400, 58, 5.3],
    ["lead scoring automation", 880, 41, 7.1],
  ].map(([keyword, searchVolume, keywordDifficulty, cpc]) => ({
    keyword,
    searchVolume,
    keywordDifficulty,
    cpc,
  })),
};
const format = (n: number | null) =>
  n === null ? "—" : n.toLocaleString("en-US");
export default function SearchVisibility() {
  const demo = isDemoMode();
  const [data, setData] = useState<ReturnType<typeof snapshot> | null>(null);
  const [source, setSource] = useState(""),
    [message, setMessage] = useState(""),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(0),
    [busy, setBusy] = useState(true);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setBusy(true);
      setMessage("");
      setPage(0);
      setData(null);
      setQuery("");
      try {
        const raw = demo
          ? example
          : await fetchSearchVisibility(controller.signal);
        if (controller.signal.aborted) return;
        if (!demo && raw.status !== "ready") {
          setMessage(
            raw.status === "unconfigured"
              ? "Connect a Conqueror project or open a saved result below."
              : raw.status === "approval_required"
                ? "The workspace owner needs to approve list_saved_keywords."
                : "Verify the workspace’s Conqueror connection.",
          );
          return;
        }
        setData(snapshot(raw));
        setSource(demo ? "Sample keywords" : "Conqueror SEO · Saved keywords");
      } catch (err) {
        if (!controller.signal.aborted)
          setMessage(
            err instanceof Error ? err.message : "Could not load keywords.",
          );
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [demo, reload]);
  const tracked = data?.tracked;
  const items = (data?.items ?? [])
    .filter((r) => r.keyword.toLowerCase().includes(query.toLowerCase().trim()))
    .sort((a, b) =>
      tracked
        ? (a.desktop ?? Infinity) - (b.desktop ?? Infinity)
        : (b.volume ?? -1) - (a.volume ?? -1),
    );
  const size = 25;
  return (
    <section className="sv">
      <header className="dm-page-heading">
        <div>
          <h1>Search visibility</h1>
          <p>
            Review keyword demand and rankings before planning your next
            campaign.
          </p>
        </div>
        <button
          className="dm-button"
          disabled={busy}
          onClick={() => setReload((n) => n + 1)}
        >
          {busy
            ? "Loading…"
            : source === "Local report"
              ? "Close local report"
              : "Refresh"}
        </button>
      </header>
      {message && <p role="status">{message}</p>}
      {data && (
        <article>
          <div className="sv-bar">
            <div>
              <h2>{source}</h2>
              <p>
                {items.length} shown · {data.items.length} loaded of{" "}
                {data.total} · Read only
              </p>
            </div>
            <input
              type="search"
              aria-label="Filter keywords"
              placeholder="Filter keywords"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
          </div>
          <div className="sv-table">
            <table>
              <thead>
                <tr>
                  <th>Keyword</th>
                  {(tracked
                    ? ["Desktop", "Change", "Mobile"]
                    : ["Search volume", "Difficulty", "CPC (USD)"]
                  ).map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.slice(page * size, (page + 1) * size).map((r, i) => {
                  const delta =
                    r.desktop && r.previous ? r.previous - r.desktop : null;
                  return (
                    <tr key={i}>
                      <td>{r.keyword}</td>
                      {tracked ? (
                        <>
                          <td>{format(r.desktop)}</td>
                          <td>
                            {delta !== null && delta > 0 ? "+" : ""}
                            {format(delta)}
                          </td>
                          <td>{format(r.mobile)}</td>
                        </>
                      ) : (
                        <>
                          <td>{format(r.volume)}</td>
                          <td>{format(r.difficulty)}</td>
                          <td>{r.cpc === null ? "—" : r.cpc.toFixed(2)}</td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!items.length && <p>No keywords to display.</p>}
          <div className="sv-bar">
            <p>
              {tracked
                ? "Positive change means a higher desktop ranking."
                : "Sorted by search volume. CPC is estimated."}{" "}
              A dash means no data.
            </p>
            {items.length > size && (
              <div>
                <button
                  className="dm-button"
                  disabled={!page}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </button>{" "}
                {page + 1} / {Math.ceil(items.length / size)}{" "}
                <button
                  className="dm-button"
                  disabled={(page + 1) * size >= items.length}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </article>
      )}
      <details open={!data && !busy}>
        <summary>Use Conqueror SEO data</summary>
        <p>
          Ask your workspace administrator to register a project-scoped
          Conqueror MCP connection named{" "}
          <code>Conqueror SEO:&lt;projectId&gt;</code> and approve{" "}
          <code>list_saved_keywords</code>. Refresh reads the latest 250 saved
          keywords. No crawls or paid queries run.
        </p>
        <p>
          For a one-time review, open a JSON result from{" "}
          <code>list_saved_keywords</code> or <code>get_rank_tracker</code> with
          a tracker selected. The file stays in this tab. Do not include keys or
          credentials.
        </p>
        <label>
          Open local report{" "}
          <input
            disabled={busy}
            type="file"
            accept=".json,application/json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              setBusy(true);
              try {
                if (file.size > 5000000) throw Error();
                const parsed = snapshot(JSON.parse(await file.text()));
                setData(parsed);
                setSource("Local report");
                setMessage("");
                setQuery("");
                setPage(0);
              } catch {
                setMessage(
                  "Choose a valid Conqueror JSON result under 5 MB with up to 10,000 keywords.",
                );
              } finally {
                setBusy(false);
              }
            }}
          />
        </label>
      </details>
    </section>
  );
}
