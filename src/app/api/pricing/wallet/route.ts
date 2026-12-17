import type { NextRequest } from "next/server";
import { handleWallet } from "@/features/pricing/wallet-route";

export function GET(request: NextRequest) {
  return handleWallet(request);
}

export function POST(request: NextRequest) {
  return handleWallet(request);
}
