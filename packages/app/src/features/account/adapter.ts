export interface AccountSnapshot {
  profile: {
    accountId: string;
    email: string;
    emailVerified: boolean;
    displayName: string;
    version: number;
    sessionId: string;
  };
  sessions: {
    id: string;
    label: string;
    createdAt: string;
    lastUsedAt: string;
    current: boolean;
  }[];
  services: { id: string; name: string; origin: string }[];
  storage?: "session" | "persistent";
}

/** Only the adapter handles credentials. Configuration and restore hints are strictly local. */
export interface AccountAdapter {
  configured(): Promise<boolean>;
  /** A cancelled browser redirect may still have a previous session to revalidate. */
  hasSession(): Promise<boolean | { resumeWith: "cancelled" | "timeout" | "failed" }>;
  signIn(): Promise<void | "redirecting">;
  cancel(): Promise<void>;
  signOut(): Promise<void>;
  read(): Promise<AccountSnapshot>;
  update(displayName: string, version: number): Promise<void>;
  revoke(sessionId: string): Promise<void>;
  revokeAll(): Promise<void>;
  openService(serviceId: string): Promise<void>;
  removeService(serviceId: string): Promise<void>;
  subscribe?(onChange: () => void): () => void;
}
