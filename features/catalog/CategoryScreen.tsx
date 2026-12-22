import React from "react";
import type { CategoryProps } from "../../app/navigationTypes";
import { CatalogScreen } from "./CatalogScreen";
export default function CategoryScreen({ navigation, route }: CategoryProps) {
  return (
    <CatalogScreen
      kind="categories"
      id={route.params.cat_id}
      onBack={() => {
        if (navigation.canGoBack()) navigation.goBack();
        else navigation.navigate("BottomTabNavigator", { screen: "Home" });
      }}
      onBeer={(beer_id) => navigation.navigate("Beer", { beer_id })}
    />
  );
}
