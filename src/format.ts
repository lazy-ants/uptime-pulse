import type { CheckResult } from "./types.js";

export function formatTable(results: CheckResult[]): string {
  const header = ["STATUS", "CODE", "LATENCY", "URL"];
  const withErrors = results.some((r) => r.error !== undefined);
  if (withErrors) header.push("ERROR");
  const rows = results.map((r) => [
    r.status.toUpperCase(),
    r.httpStatus === null ? "-" : String(r.httpStatus),
    `${r.latencyMs}ms`,
    r.url,
    ...(withErrors ? [(r.error ?? "").replace(/\s+/g, " ").trim()] : []),
  ]);
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((row) => row[i]!.length)));
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i]!)).join("  ").trimEnd();
  return [line(header), ...rows.map(line)].join("\n");
}

export function summarize(results: CheckResult[]): string {
  const up = results.filter((r) => r.status === "up").length;
  return `${up}/${results.length} up`;
}
