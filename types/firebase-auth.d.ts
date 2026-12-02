// Firebase JS SDK v13 type gap (verified against firebase@13.4.0 /
// @firebase/auth@1.13.11 in node_modules):
//
// `getReactNativePersistence` exists only in the React Native build of
// @firebase/auth (dist/rn). Metro resolves that build at runtime through the
// "react-native" export condition of @firebase/auth, but the published
// "types" entry for the 'firebase/auth' module (dist/auth/index.d.ts, which
// re-exports @firebase/auth's public types) does not declare it, so
// TypeScript reports it as missing. This augmentation adds the declaration
// with the exact signature from @firebase/auth's React Native types
// (dist/src/platform_react_native/persistence/react_native.d.ts).
import type { Persistence, ReactNativeAsyncStorage } from "firebase/auth";

declare module "firebase/auth" {
  function getReactNativePersistence(
    storage: ReactNativeAsyncStorage,
  ): Persistence;
}
