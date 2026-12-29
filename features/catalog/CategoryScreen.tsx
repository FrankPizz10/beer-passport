import React from "react";
import type { CategoryProps } from "../../app/navigationTypes";
import { CatalogScreen, catalogReturnLabel } from "./CatalogScreen";
export default function CategoryScreen({ navigation, route }: CategoryProps) {
  const routes = navigation.getState().routes;
  const routeIndex = routes.findIndex(({ key }) => key === route.key);
  return (
    <CatalogScreen
      kind="categories"
      id={route.params.cat_id}
      backLabel={catalogReturnLabel(routes[routeIndex - 1]?.name)}
      onBack={() => {
        if (navigation.canGoBack()) navigation.goBack();
        else navigation.navigate("HomeTab");
      }}
      onBeer={(beer_id) => navigation.navigate("Beer", { beer_id })}
    />
  );
}
