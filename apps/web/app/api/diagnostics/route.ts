import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { diagnosticsSchema } from "@routenest/contracts";
import { NextResponse } from "next/server";
import { getSyncStatus } from "@/lib/data";

export const runtime = "nodejs";

export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }
  const candidates = [
    path.resolve(process.cwd(), "data/cache/tfl"),
    path.resolve(process.cwd(), "../../data/cache/tfl"),
  ];
  const cacheDirectory = candidates.find((candidate) => existsSync(candidate));
  let status = null;
  try {
    status = await getSyncStatus();
  } catch {
    status = null;
  }
  const response = diagnosticsSchema.parse({
    supabaseConfigured: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    ),
    mapStyleConfigured: Boolean(process.env.NEXT_PUBLIC_MAP_STYLE_URL),
    mapStyleProvider: (process.env.NEXT_PUBLIC_MAP_STYLE_URL ?? "").includes(
      "openfreemap",
    )
      ? "OpenFreeMap"
      : "Custom or fixture",
    cacheDirectoryPresent: Boolean(cacheDirectory),
    cacheEntryCount: cacheDirectory
      ? readdirSync(cacheDirectory).filter((name) => name.endsWith(".json"))
          .length
      : 0,
    status,
  });
  return NextResponse.json(response, {
    headers: { "Cache-Control": "no-store" },
  });
}
