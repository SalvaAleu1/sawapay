import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { renderMerchantQrSvg } from "@/lib/qr";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ merchantCode: string }> }
) {
  const { merchantCode: rawMerchantCode } = await params;
  const merchantCode = rawMerchantCode.toUpperCase();

  if (!/^SPM\d{5,}$/.test(merchantCode)) {
    return NextResponse.json({ error: "Invalid merchant code." }, { status: 404 });
  }

  const business = await prisma.businessAccount.findUnique({ where: { merchantCode } });
  if (!business || business.kybStatus !== "APPROVED") {
    return NextResponse.json({ error: "Merchant not available." }, { status: 404 });
  }

  const base = (process.env.APP_URL || req.nextUrl.origin).replace(/\/$/, "");

  try {
    const svg = renderMerchantQrSvg(base + "/m/" + encodeURIComponent(merchantCode));
    const headers = new Headers({
      "content-type": "image/svg+xml; charset=utf-8",
      "cache-control": "public, max-age=300",
      "x-content-type-options": "nosniff"
    });

    if (req.nextUrl.searchParams.get("download") === "1") {
      headers.set("content-disposition", 'attachment; filename="sawapay-' + merchantCode + '.svg"');
    }

    return new NextResponse(svg, { status: 200, headers });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not generate QR." },
      { status: 422 }
    );
  }
}
