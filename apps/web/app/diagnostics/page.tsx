import { notFound } from "next/navigation";
import { DiagnosticsPanel } from "./diagnostics-panel";

export default function DiagnosticsPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <DiagnosticsPanel />;
}
