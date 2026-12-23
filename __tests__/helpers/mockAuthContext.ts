/**
 * Mock `auth/AuthContext` module for Jest screen tests (P0.9).
 *
 * Import this FIRST in a test file (mock-prefixed, per the repo's
 * Jest conventions) and register it with:
 *
 *   jest.mock("../../auth/AuthContext", () => mockAuthContextModule);
 *
 * The context's value reads through getters into `mockAuthUiState`,
 * so a test sets the session/profile/server state it wants before
 * rendering, without needing the real provider (whose Firebase and
 * API wiring belongs to the node suites). Only the surface the auth
 * screens consume is modeled.
 */
import { createContext } from "react";
import type { ProfileState } from "../../auth/profile";
import type { SessionState } from "../../auth/session";

export interface MockFirebaseUser {
  uid: string;
  email: string | null;
}

export const mockAuthUiState: {
  session: SessionState;
  user: MockFirebaseUser | null;
  serverConnected: boolean;
  profile: ProfileState;
  createUser: MockFirebaseUser | null;
  userExists: { exists: boolean; type: "email" | "username" };
  setCreateUserCalls: unknown[];
  retryProfileCalls: number;
  refreshProfileCalls: number;
  linkNotice: string | null;
  dismissLinkNoticeCalls: number;
} = {
  session: { status: "signedOut" },
  user: null,
  serverConnected: true,
  profile: { status: "idle" },
  createUser: null,
  userExists: { exists: false, type: "email" },
  setCreateUserCalls: [],
  retryProfileCalls: 0,
  refreshProfileCalls: 0,
  linkNotice: null,
  dismissLinkNoticeCalls: 0,
};

export function resetMockAuthUiState(): void {
  mockAuthUiState.session = { status: "signedOut" };
  mockAuthUiState.user = null;
  mockAuthUiState.serverConnected = true;
  mockAuthUiState.profile = { status: "idle" };
  mockAuthUiState.createUser = null;
  mockAuthUiState.userExists = { exists: false, type: "email" };
  mockAuthUiState.setCreateUserCalls = [];
  mockAuthUiState.retryProfileCalls = 0;
  mockAuthUiState.refreshProfileCalls = 0;
  mockAuthUiState.linkNotice = null;
  mockAuthUiState.dismissLinkNoticeCalls = 0;
}

const contextValue: Record<string, unknown> = {};
for (const key of [
  "session",
  "user",
  "serverConnected",
  "profile",
  "createUser",
  "userExists",
  "linkNotice",
] as const) {
  Object.defineProperty(contextValue, key, {
    get: () => mockAuthUiState[key],
    enumerable: true,
  });
}
contextValue.retryProfile = () => {
  mockAuthUiState.retryProfileCalls += 1;
};
contextValue.refreshProfile = () => {
  mockAuthUiState.refreshProfileCalls += 1;
};
contextValue.dismissLinkNotice = () => {
  mockAuthUiState.dismissLinkNoticeCalls += 1;
};
contextValue.retrySession = () => undefined;
contextValue.setServerConnected = () => undefined;
contextValue.setCreateUser = (user: unknown) => {
  mockAuthUiState.setCreateUserCalls.push(user);
};
contextValue.setUserExists = () => undefined;

export const mockCheckUserExistsCalls: { email: string; username: string }[] =
  [];

export const mockAuthContextModule = {
  __esModule: true,
  default: createContext(contextValue as never),
  checkUserExists: async (email: string, username: string) => {
    mockCheckUserExistsCalls.push({ email, username });
    return mockAuthUiState.userExists;
  },
};
