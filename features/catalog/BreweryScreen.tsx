import React from "react";
import type { BreweryProps } from "../../app/navigationTypes";
import { CatalogScreen } from "./CatalogScreen";
export default function BreweryScreen({ navigation, route }: BreweryProps) {
  return (
    <CatalogScreen
      kind="breweries"
      id={route.params.brewery_id}
      onBack={() => {
        if (navigation.canGoBack()) navigation.goBack();
        else navigation.navigate("BottomTabNavigator", { screen: "Home" });
      }}
      onBeer={(beer_id) => navigation.navigate("Beer", { beer_id })}
    />
  );
}
