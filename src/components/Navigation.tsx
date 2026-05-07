"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { Home, ListTodo, Dog, Settings, Sparkles } from "lucide-react";
import Image from "next/image";
import { CONFIG } from "@/config";

const PROJECTS_MEMORY_KEY = "lastProjectsPath";
const ASK_JERRY_MEMORY_KEY = "lastAskJerryPath";

export function Navigation() {
  const pathname = usePathname();
  const router = useRouter();

  // Remember the last position within the projects flow so the Projects
  // bottom-nav button can return the user to where they left off. Chain:
  // /projects → /projects/[id] → /tasks/[id]?fromProject=… (task pages only
  // count when reached from a project, signalled by the fromProject param).
  // Also remember Ask Jerry positions: /ask-jerry → /ask-jerry?convId=… etc.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const isProjectsPath = pathname.startsWith("/projects");
    const isTaskFromProject =
      pathname.startsWith("/tasks/") &&
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).has("fromProject");
    const isAskJerryPath = pathname === "/ask-jerry";

    if (isProjectsPath) {
      sessionStorage.setItem(PROJECTS_MEMORY_KEY, pathname);
    } else if (isTaskFromProject) {
      sessionStorage.setItem(PROJECTS_MEMORY_KEY, pathname + window.location.search);
    }

    // Only update Ask Jerry memory when actually in a conversation (has params), not on home
    if (isAskJerryPath && window.location.search) {
      sessionStorage.setItem(ASK_JERRY_MEMORY_KEY, pathname + window.location.search);
    }
  }, [pathname]);

  if (pathname === "/login" || pathname === "/access-denied") {
    return null;
  }

  const navItems = [
    { href: "/", icon: Home, label: "Home" },
    { href: "/projects", icon: ListTodo, label: "Projects" },
    ...(CONFIG.features.jerryLog ? [{ href: "/jerry-log", icon: Dog, label: "Jerry Log" }] : []),
    ...(CONFIG.features.askJerry ? [{ href: "/ask-jerry", icon: Sparkles, label: "Ask Jerry" }] : []),
  ];

  const handleAskJerryClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (typeof window === "undefined") return;
    const isOnAskJerry = pathname === "/ask-jerry";

    // If in an Ask Jerry conversation, clear memory and go to index
    if (isOnAskJerry && typeof window !== "undefined" && window.location.search !== "") {
      sessionStorage.removeItem(ASK_JERRY_MEMORY_KEY);
      router.push("/ask-jerry");
      return;
    }

    // Otherwise always go to Ask Jerry home
    router.push("/ask-jerry");
  };

  const handleProjectsClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (typeof window === "undefined") return;
    const remembered = sessionStorage.getItem(PROJECTS_MEMORY_KEY);
    const here = pathname + window.location.search;
    // Tapping Projects while already on the remembered page (a project or
    // a task reached from a project) promotes the user up to the projects
    // index. Skip when already on /projects since there's nowhere to go up.
    if (remembered && remembered === here && pathname !== "/projects") {
      sessionStorage.setItem(PROJECTS_MEMORY_KEY, "/projects");
      router.push("/projects");
      return;
    }
    router.push(remembered || "/projects");
  };

  return (
    <nav className="bottom-nav">
      <div className="bottom-nav-inner">
        {navItems.map((item) => {
          const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
          const isProjects = item.href === "/projects";
          const isAskJerry = item.href === "/ask-jerry";
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={isProjects ? handleProjectsClick : isAskJerry ? handleAskJerryClick : undefined}
              className={`nav-item ${isActive ? "active" : ""}`}
            >
              {item.label === "Ask Jerry" ? (
                <div style={{ position: 'relative', width: '28px', height: '28px', marginBottom: '2px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <div
                    style={{
                      width: '28px',
                      height: '28px',
                      backgroundColor: isActive ? 'var(--accent-rust)' : 'var(--text-light)',
                      WebkitMaskImage: "url('/jerry-nav-icon-transparent.png')",
                      maskImage: "url('/jerry-nav-icon-transparent.png')",
                      WebkitMaskSize: 'contain',
                      maskSize: 'contain',
                      WebkitMaskRepeat: 'no-repeat',
                      maskRepeat: 'no-repeat',
                      WebkitMaskPosition: 'center',
                      maskPosition: 'center',
                      transform: 'scale(1.8)',
                      opacity: isActive ? 1 : 0.6,
                      transition: 'background-color 0.2s'
                    }}
                  />
                </div>
              ) : (
                <item.icon size={28} strokeWidth={isActive ? 2.5 : 2} />
              )}
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
