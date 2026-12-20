import { appIcon } from "@/lib/app-icon";

const ICONS: Record<string, { size: number; fullBleed: boolean }> = {
  "192.png": { size: 192, fullBleed: false },
  "512.png": { size: 512, fullBleed: false },
  "maskable-512.png": { size: 512, fullBleed: true },
};

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(ICONS).map((file) => ({ file }));
}

export async function GET(_: Request, { params }: { params: Promise<{ file: string }> }) {
  const icon = ICONS[(await params).file];
  if (!icon) return new Response("Not found", { status: 404 });
  return appIcon(icon.size, { fullBleed: icon.fullBleed });
}
