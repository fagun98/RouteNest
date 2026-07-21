"use client";

import { diagnosticsSchema, type Diagnostics } from "@routenest/contracts";
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  CircleAlert,
  Database,
  Map,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

export function DiagnosticsPanel() {
  const [data, setData] = useState<Diagnostics | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    void fetch("/api/diagnostics", { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("Diagnostics unavailable");
        return response.json();
      })
      .then((value) => setData(diagnosticsSchema.parse(value)))
      .catch(() => setError(true));
  }, []);
  if (error)
    return <p className="diagnostics-error">Diagnostics are unavailable.</p>;
  if (!data)
    return <p className="diagnostics-loading">Loading safe diagnostics…</p>;
  const rows = [
    [
      "Supabase public configuration",
      data.supabaseConfigured,
      data.supabaseConfigured ? "Configured" : "Missing",
    ],
    [
      "Map style",
      data.mapStyleConfigured,
      `${data.mapStyleProvider} · ${data.mapStyleConfigured ? "configured" : "default"}`,
    ],
    [
      "TfL response cache",
      data.cacheDirectoryPresent,
      `${data.cacheEntryCount} cached responses`,
    ],
    [
      "Database RPC",
      Boolean(data.status),
      data.status ? "Connected" : "Unavailable",
    ],
  ] as const;
  return (
    <div className="diagnostics-page">
      <Link href="/" className="back-link">
        <ArrowLeft size={16} /> Back to map
      </Link>
      <header>
        <span>
          <Activity size={24} />
        </span>
        <div>
          <p className="eyebrow">Development only</p>
          <h1>RouteNest diagnostics</h1>
          <p>
            Safe status only. Credentials and raw errors are never displayed.
          </p>
        </div>
      </header>
      <section className="diagnostic-grid">
        {rows.map(([label, healthy, detail]) => (
          <article key={label}>
            {healthy ? (
              <CheckCircle2 className="healthy" />
            ) : (
              <CircleAlert className="warning" />
            )}
            <div>
              <strong>{label}</strong>
              <p>{detail}</p>
            </div>
          </article>
        ))}
      </section>
      {data.status ? (
        <section className="diagnostic-detail">
          <h2>
            <Database size={20} /> Synchronized data
          </h2>
          <dl>
            <div>
              <dt>Active routes</dt>
              <dd>{data.status.activeRouteCount}</dd>
            </div>
            <div>
              <dt>Active variants</dt>
              <dd>{data.status.activeVariantCount}</dd>
            </div>
            <div>
              <dt>Stops</dt>
              <dd>{data.status.stopCount}</dd>
            </div>
            <div>
              <dt>Fallback routes</dt>
              <dd>{data.status.routesMissingTflGeometry}</dd>
            </div>
          </dl>
          <h3>
            <Map size={18} /> Geometry sources
          </h3>
          <ul>
            {Object.entries(data.status.geometrySources).map(
              ([source, count]) => (
                <li key={source}>
                  <span>{source.replaceAll("_", " ")}</span>
                  <b>{count}</b>
                </li>
              ),
            )}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
