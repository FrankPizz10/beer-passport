import React from "react";
import type { BreweryProps } from "../../app/navigationTypes";
import { CatalogScreen, catalogReturnLabel } from "./CatalogScreen";
export default function BreweryScreen({ navigation, route }: BreweryProps) {
  const routes = navigation.getState().routes;
  const routeIndex = routes.findIndex(({ key }) => key === route.key);
  return (
    <CatalogScreen
      kind="breweries"
      id={route.params.brewery_id}
      backLabel={catalogReturnLabel(routes[routeIndex - 1]?.name)}
      onBack={() => {
        if (navigation.canGoBack()) navigation.goBack();
        else navigation.navigate("HomeTab");
      }}
      onBeer={(beer_id) => navigation.navigate("Beer", { beer_id })}
    />
  );
}
