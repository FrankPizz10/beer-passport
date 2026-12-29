import { describe, expect, it } from "@jest/globals";
import { render } from "@testing-library/react-native";
import { BeerArtwork, resolveBeerArtwork } from "../../components/BeerArtwork";
import { ThemeProvider } from "../../theme/ThemeProvider";

const product = { light: 101, dark: 102 };
const categoryOrStyle = { light: 201, dark: 202 };

describe("beer artwork", () => {
  it("prefers an explicitly approved product, then category or style", () => {
    expect(resolveBeerArtwork("light", { product, categoryOrStyle })).toBe(101);
    expect(resolveBeerArtwork("dark", { product, categoryOrStyle })).toBe(102);
    expect(resolveBeerArtwork("dark", { categoryOrStyle })).toBe(202);
  });

  it("uses the bundled appearance-specific glass when no art is assigned", async () => {
    const light = resolveBeerArtwork("light");
    const dark = resolveBeerArtwork("dark");
    expect(light).toBeDefined();
    expect(dark).toBeDefined();
    expect(light).not.toEqual(dark);
    const screen = await render(
      <ThemeProvider appearance="dark">
        <BeerArtwork size={104} />
      </ThemeProvider>,
    );
    expect(
      screen.getByTestId("beer-artwork", { includeHiddenElements: true }).props
        .source,
    ).toEqual(dark);
    expect(
      screen.getByTestId("beer-artwork", { includeHiddenElements: true }).props
        .resizeMode,
    ).toBe("contain");
  });
});
