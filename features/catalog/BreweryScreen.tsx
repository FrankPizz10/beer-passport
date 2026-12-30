import React from "react";
import type { BreweryProps } from "../../app/navigationTypes";
import { CatalogScreen, catalogReturnLabel } from "./CatalogScreen";
export default function BreweryScreen({ navigation, route }: BreweryProps) {
  const routes = navigation.getState().routes;
  const routeIndex = routes.findIndex(({ key }) => key === route.key);
  return (
    <CatalogScreen
      key={route.params.brewery_id}
      kind="breweries"
      id={route.params.brewery_id}
      backLabel={catalogReturnLabel(routes[routeIndex - 1]?.name)}
      onBack={() => {
        if (navigation.canGoBack()) navigation.goBack();
        else navigation.navigate("HomeTab");
      }}
      onBeer={(beer_id) => navigation.push("Beer", { beer_id })}
    />
  );
}
