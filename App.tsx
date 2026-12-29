/**
 * App entry component.
 *
 * Composition lives in app/AppProviders.tsx (provider order and why
 * it matters) and the route table in app/RootNavigator.tsx; this
 * file only joins the two. Monitoring is initialized even earlier,
 * in index.ts, before the root component registers.
 */
import React from "react";
import { useFonts } from "expo-font";
import AppProviders from "./app/AppProviders";
import RootNavigator from "./app/RootNavigator";

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Fraunces: require("@expo-google-fonts/fraunces/600SemiBold/Fraunces_600SemiBold.ttf"),
  });

  // A font load failure must leave the app usable with the platform fallback.
  if (!fontsLoaded && !fontError) return null;
  return (
    <AppProviders>
      <RootNavigator />
    </AppProviders>
  );
}
