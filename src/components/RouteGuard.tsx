"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "./AuthProvider";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { registerMember } from "@/lib/firestore";
import { CONFIG } from "@/config";

export const RouteGuard = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading) return;

    const whitelist = (process.env.NEXT_PUBLIC_WHITELIST_EMAILS?.split(",") || []).map(e => e.trim());
    const isWhitelisted = user?.email && whitelist.includes(user.email);

    if (!user && pathname !== "/login") {
      router.push("/login");
    } else if (user && !isWhitelisted && pathname !== "/access-denied") {
      router.push("/access-denied");
    } else if (user && isWhitelisted && pathname === "/login") {
      router.push("/");
    } else if (user && isWhitelisted) {
      // Auto-register on first sign-in using email position in the whitelist.
      // Email order matches member order (member 1 email first, member 2 second).
      getDoc(doc(db, "members", user.uid)).then((snap) => {
        if (!snap.exists()) {
          const slot = (whitelist.indexOf(user.email!) + 1) as 1 | 2;
          registerMember(user.uid, CONFIG.members[slot - 1].name, slot);
        }
      });
    }
  }, [user, loading, router, pathname]);

  if (loading) {
    return (
      <div className="fullscreen-center">
        <div style={{ color: '#37352f', fontSize: '14px', fontWeight: 500 }}>Fetching a treat...</div>
      </div>
    );
  }

  return <>{children}</>;
};
