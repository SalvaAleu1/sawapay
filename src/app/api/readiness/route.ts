import { NextResponse } from "next/server";
import { getReadinessSnapshot, publicReadiness } from "@/lib/ops/readiness";

export async function GET() {
  const snapshot = await getReadinessSnapshot();
  return NextResponse.json(
    publicReadiness(snapshot),
    { status: snapshot.ready ? 200 : 503 }
  );
}
