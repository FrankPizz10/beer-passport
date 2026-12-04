/**
 * App entry component.
 *
 * Composition lives in app/AppProviders.tsx (provider order and why
 * it matters) and the route table in app/RootNavigator.tsx; this
 * file only joins the two. Monitoring is initialized even earlier,
 * in index.ts, before the root component registers.
 */
import React from "react";
import AppProviders from "./app/AppProviders";
import RootNavigator from "./app/RootNavigator";

export default function App() {
  return (
    <AppProviders>
      <RootNavigator />
    </AppProviders>
  );
}
