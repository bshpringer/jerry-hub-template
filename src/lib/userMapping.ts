import { getMemberName } from "./firestore";
import type { TaskOwner } from "./firestore";

/**
 * Maps a Firebase User UID to a household member name via Firestore lookup.
 * Members are auto-registered on first sign-in via RouteGuard.
 */
export async function getOwnerFromUid(uid: string | null | undefined): Promise<TaskOwner> {
  if (!uid) return "Unassigned";
  return getMemberName(uid);
}
