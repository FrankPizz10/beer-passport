import { expect, it, jest } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import BreweryScreen from "../../features/catalog/BreweryScreen";
import CategoryScreen from "../../features/catalog/CategoryScreen";
import type { BreweryProps, CategoryProps } from "../../app/navigationTypes";

jest.mock("../../features/catalog/CatalogScreen", () => ({
  catalogReturnLabel: (name: string) => `Back to ${name}`,
  CatalogScreen: ({
    id,
    backLabel,
    onBack,
    onBeer,
  }: {
    id: number;
    backLabel: string;
    onBack: () => void;
    onBeer: (id: number) => void;
  }) => {
    const { Text } =
      jest.requireActual<typeof import("react-native")>("react-native");
    return (
      <>
        <Text onPress={onBack}>
          {backLabel} {id}
        </Text>
        <Text onPress={() => onBeer(42)}>Open beer</Text>
      </>
    );
  },
}));

it.each(["Brewery", "Category"] as const)(
  "pushes the beer from %s and returns to the source",
  async (kind) => {
    const push = jest.fn();
    const goBack = jest.fn();
    const navigate = jest.fn();
    const navigation = {
      getState: () => ({
        routes: [
          { key: "source", name: "Collection" },
          { key: "current", name: kind },
        ],
      }),
      canGoBack: () => true,
      push,
      goBack,
      navigate,
    };
    const route = {
      key: "current",
      params: kind === "Brewery" ? { brewery_id: 8 } : { cat_id: 8 },
    };
    await render(
      kind === "Brewery" ? (
        <BreweryScreen
          {...({ navigation, route } as unknown as BreweryProps)}
        />
      ) : (
        <CategoryScreen
          {...({ navigation, route } as unknown as CategoryProps)}
        />
      ),
    );
    await fireEvent.press(screen.getByText("Open beer"));
    expect(push).toHaveBeenCalledWith("Beer", { beer_id: 42 });
    await fireEvent.press(screen.getByText("Back to Collection 8"));
    expect(goBack).toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  },
);
