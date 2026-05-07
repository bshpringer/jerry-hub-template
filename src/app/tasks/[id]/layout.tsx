import type { Metadata } from "next";
import { getAdminDb } from "@/lib/firebase-admin";

const FALLBACK_METADATA: Metadata = {
  title: "Jerry Hub",
  openGraph: { title: "Jerry Hub", description: "Jerry Hub", images: ["/jerry-portrait-new.png"] },
  twitter: { title: "Jerry Hub", description: "Jerry Hub", images: ["/jerry-portrait-new.png"] },
};

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  try {
    const snap = await getAdminDb().collection("tasks").doc(id).get();
    if (!snap.exists) return FALLBACK_METADATA;
    const data = snap.data() as { title?: string; isPrivate?: boolean } | undefined;
    if (!data || data.isPrivate) return FALLBACK_METADATA;
    const title = data.title || "Jerry Hub";
    return {
      title,
      description: "Jerry Hub",
      openGraph: { title, description: "Jerry Hub", images: ["/jerry-portrait-new.png"] },
      twitter: { title, description: "Jerry Hub", images: ["/jerry-portrait-new.png"] },
    };
  } catch {
    return FALLBACK_METADATA;
  }
}

export default function TaskLayout({ children }: { children: React.ReactNode }) {
  return children;
}
