import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from "@jest/globals";
import React from "react";
import { cleanup, render, userEvent } from "@testing-library/react-native";
import type { BeerProps } from "../../app/navigationTypes";
import BeerScreen from "../../features/catalog/BeerScreen";
import { ThemeProvider } from "../../theme/ThemeProvider";

const mockBeer = {
  id: 17,
  name: "Harbor Ale",
  brewery_id: null,
  cat_id: null,
  style_id: null,
  abv: null,
  descript: null,
};
const mockUserBeerState: { data: null | { id: number; liked: boolean } } = {
  data: null,
};
type TriedInput = { beerId: number; liked: boolean; collectionId?: number };
type MutationCallbacks = {
  onSuccess?: (
    data: { id: number; liked: boolean },
    variables: TriedInput,
    onMutateResult: unknown,
    context: unknown,
  ) => void;
};
const mockSetUserBeer = {
  isPending: false,
  error: null,
  mutate: jest.fn((_input: TriedInput, _callbacks?: MutationCallbacks) => {}),
};

jest.mock("../../features/beers/hooks", () => ({
  useBeer: () => ({ data: mockBeer, isPending: false, isError: false }),
  useUserBeer: () => ({
    data: mockUserBeerState.data,
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  }),
  useSetUserBeer: () => mockSetUserBeer,
  useRemoveUserBeer: () => ({
    isPending: false,
    error: null,
    mutate: jest.fn(),
  }),
}));

jest.mock("../../api/legacyRequests", () => ({
  fetchCollection: jest.fn(() => Promise.resolve(null)),
  fetchCollectionBeersByBeerId: jest.fn(() => Promise.resolve([])),
}));

jest.mock("@expo/vector-icons", () => ({
  Entypo: () => null,
  Ionicons: () => null,
}));

jest.mock("@expo/vector-icons/MaterialIcons", () => ({
  __esModule: true,
  default: () => null,
}));

afterEach(cleanup);

const mockNavigate = jest.fn();
const mockGoBack = jest.fn();
const props = {
  navigation: { navigate: mockNavigate, goBack: mockGoBack },
  route: { key: "Beer-17", name: "Beer", params: { beer_id: 17 } },
} as unknown as BeerProps;

function renderBeer() {
  return render(
    <ThemeProvider appearance="light">
      <BeerScreen {...props} />
    </ThemeProvider>,
  );
}

beforeEach(() => {
  mockUserBeerState.data = null;
  mockSetUserBeer.mutate.mockReset();
});

describe("BeerScreen tried-save confirmation", () => {
  it("shows Passport confirmation only after the server confirms the Tried save", async () => {
    const screen = await renderBeer();
    expect(screen.queryByText("Saved to your Passport")).toBeNull();

    mockSetUserBeer.mutate.mockImplementation((_input, callbacks) => {
      const row = { id: 91, liked: false };
      mockUserBeerState.data = row;
      callbacks?.onSuccess?.(
        row,
        { beerId: 17, liked: false },
        undefined,
        undefined,
      );
    });
    await userEvent.setup().press(screen.getByLabelText("Mark beer as tried"));

    expect(await screen.findByText("Saved to your Passport")).toBeTruthy();
    expect(screen.getByText("Harbor Ale is now in Tried.")).toBeTruthy();
    await userEvent
      .setup()
      .press(screen.getByLabelText("Continue discovering beers"));
    expect(mockGoBack).toHaveBeenCalledTimes(1);
  });

  it("does not show Passport confirmation when the save has no success response", async () => {
    const screen = await renderBeer();
    await userEvent.setup().press(screen.getByLabelText("Mark beer as tried"));

    expect(screen.queryByText("Saved to your Passport")).toBeNull();
  });
});
