import type { NextRequest } from "next/server";

import { proxyToBackend } from "@/lib/backend-proxy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export function GET(request: NextRequest) {
  return proxyToBackend(request);
}

export function POST(request: NextRequest) {
  return proxyToBackend(request);
}

export function PUT(request: NextRequest) {
  return proxyToBackend(request);
}

export function PATCH(request: NextRequest) {
  return proxyToBackend(request);
}

export function DELETE(request: NextRequest) {
  return proxyToBackend(request);
}

export function HEAD(request: NextRequest) {
  return proxyToBackend(request);
}

export function OPTIONS(request: NextRequest) {
  return proxyToBackend(request);
}
