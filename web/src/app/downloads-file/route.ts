import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { canOpen, folderById, signedLink } from "@/lib/downloads";

// Hands out one file: checks sign-in and folder role, then redirects to a one-minute signed link.
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user || user.mustReset) return NextResponse.redirect(new URL("/login", req.url));
  const path = req.nextUrl.searchParams.get("path") ?? "";
  const parts = path.split("/");
  const folder = folderById(parts[0] ?? "");
  const ok = folder && parts.length === 4 && parts.every((p) => p && p !== "." && p !== "..") && !path.endsWith("/_batch.json");
  if (!ok) return new NextResponse("Not found", { status: 404 });
  if (!canOpen(folder, user.role)) return new NextResponse("You don't have access to this folder.", { status: 403 });
  const url = await signedLink(path);
  if (!url) return new NextResponse("File not found", { status: 404 });
  console.log(JSON.stringify({ event: "download", user: user.email, role: user.role, path }));
  return NextResponse.redirect(url);
}
