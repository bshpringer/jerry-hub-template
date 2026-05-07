"use client";

import { auth } from "@/lib/firebase";
import { signOut } from "firebase/auth";
import { useRouter } from "next/navigation";

export default function AccessDenied() {
  const router = useRouter();

  const handleSignOut = async () => {
    await signOut(auth);
    router.push("/login");
  };

  return (
    <div className="fullscreen-center">
      <div className="card auth-box text-center" style={{borderTop: '4px solid #ef4444'}}>
        <div className="flex-center mb-4" style={{margin: '0 auto', height: '48px', width: '48px', background: '#fee2e2', borderRadius: '50%'}}>
          <svg style={{height: '24px', width: '24px', color: '#dc2626'}} fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        </div>
        <h1 className="mb-2" style={{fontSize: '20px'}}>Access Denied</h1>
        <p className="text-muted text-sm mb-8">
          Sorry, your email address is not on the authorized whitelist for The Project Hub.
        </p>
        
        <button 
          onClick={handleSignOut} 
          className="btn btn-primary"
        >
          Sign Out & Try Again
        </button>
      </div>
    </div>
  );
}
