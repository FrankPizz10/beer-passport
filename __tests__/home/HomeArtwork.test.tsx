import React from "react";
import { expect, it } from "@jest/globals";
import { render } from "@testing-library/react-native";
import { HomeArtwork } from "../../features/home/HomeArtwork";
import { ThemeProvider } from "../../theme/ThemeProvider";

it.each(["light", "dark"] as const)(
  "selects decorative %s Home artwork",
  async (appearance) => {
    const screen = await render(
      <ThemeProvider appearance={appearance}>
        <HomeArtwork name="compass" size={40} />
        <HomeArtwork name="ship" size={140} />
        <HomeArtwork name="tried" size={48} />
        <HomeArtwork name="likes" size={48} />
        <HomeArtwork name="badges" size={48} />
      </ThemeProvider>,
    );
    const images = ["compass", "ship", "tried", "likes", "badges"].map((name) =>
      screen.getByTestId(`home-artwork-${name}`, {
        includeHiddenElements: true,
      }),
    );
    const day = [
      require("../../assets/heritage/home/ui01-day.png"),
      require("../../assets/heritage/home/hero-day.png"),
      require("../../assets/heritage/home/av10-day.png"),
      require("../../assets/heritage/home/ui03-day.png"),
      require("../../assets/heritage/home/ui04-day.png"),
    ];
    const night = [
      require("../../assets/heritage/home/ui01-night.png"),
      require("../../assets/heritage/home/hero-night.png"),
      require("../../assets/heritage/home/av10-night.png"),
      require("../../assets/heritage/home/ui03-night.png"),
      require("../../assets/heritage/home/ui04-night.png"),
    ];
    expect(images.map((image) => image.props.source)).toEqual(
      appearance === "light" ? day : night,
    );
    expect(images.every((image) => image.props.accessible === false)).toBe(
      true,
    );
  },
);
