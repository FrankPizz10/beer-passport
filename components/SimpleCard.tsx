/**
 * SimpleCard (P0.10 migration slice): a tappable named card,
 * migrated from the legacy shared styles (theme/styles.ts
 * basicCard) onto the shared primitives.
 *
 * Parity: the Card defaults (surfaceMuted background, card
 * elevation, sm radius, md padding) reproduce basicCard's values
 * exactly; the frame keeps basicCard's margin/min-height/centering
 * as a local layout override, and the name keeps basicCardText's
 * Dimensions-relative size via the AppText `plain` variant (tokens
 * own its color and weight). Rendered appearance is unchanged.
 */
import { Dimensions, StyleSheet, TouchableOpacity } from "react-native";
import { AppText } from "./AppText";
import { Card } from "./Card";

type CardT = {
  id: number;
  name: string;
};

interface SimpleCardProps {
  item: CardT;
  handleCardPress: (itemId: number) => void;
}

const SimpleCard: React.FC<SimpleCardProps> = ({ item, handleCardPress }) => {
  const handlePress = () => {
    handleCardPress(item.id);
  };

  return (
    <Card style={styles.frame}>
      <TouchableOpacity onPress={() => handlePress()}>
        <AppText
          variant="plain"
          weight="bold"
          maxFontSizeMultiplier={1.3}
          style={styles.name}
        >
          {item.name}
        </AppText>
      </TouchableOpacity>
    </Card>
  );
};

export default SimpleCard;

const styles = StyleSheet.create({
  // basicCard's layout values that are not token concerns (margin,
  // window-relative height, centering) stay local to this component.
  frame: {
    margin: 10,
    minHeight: Dimensions.get("window").height / 15,
    alignContent: "center",
    justifyContent: "center",
  },
  // basicCardText's window-relative size; see AppText `plain`.
  name: {
    fontSize: Dimensions.get("window").width * 0.05,
  },
});
