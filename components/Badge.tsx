import { Text, TouchableOpacity, StyleSheet, Dimensions } from "react-native";
import { decimalToPercent } from "../shared/utils";
import { standardStyles } from "../theme/styles";
import { MainButtonColor } from "../theme/colors";
import { UserBadge } from "../types/models";

interface BadgeProps {
  badge: UserBadge;
  handleBadgePress: (collectionId: number) => void;
}

const Badge: React.FC<BadgeProps> = ({ badge, handleBadgePress }) => {
  const handlePress = () => {
    handleBadgePress(badge.collection.id);
  };

  return (
    <TouchableOpacity
      style={[styles.badge, badge.earned ? styles.goldenBadge : null]}
      onPress={() => handlePress()}
    >
      <Text style={styles.badgeTitle} maxFontSizeMultiplier={1.2}>
        {badge.collection.name.toUpperCase()}
      </Text>
      <Text
        style={[standardStyles.basicCardText, styles.badgeDescription]}
        maxFontSizeMultiplier={1.2}
      >
        {badge.collection.description}
      </Text>
      <Text
        style={[standardStyles.basicCardText, styles.badgeText]}
        maxFontSizeMultiplier={1.2}
      >
        Difficulty: {badge.collection.difficulty}
      </Text>
      <Text
        style={[standardStyles.basicCardText, styles.badgeText]}
        maxFontSizeMultiplier={1.2}
      >
        Progress: {decimalToPercent(badge.progress)}
      </Text>
    </TouchableOpacity>
  );
};

export default Badge;

const styles = StyleSheet.create({
  badgeTitle: {
    fontSize: Dimensions.get("window").width / 15,
    fontWeight: "bold",
    justifyContent: "center",
    textAlign: "center",
    paddingTop: 5,
  },
  badge: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: MainButtonColor,
    borderRadius: 12,
    margin: 5,
    width: Dimensions.get("window").width - 50,
    minHeight: Dimensions.get("window").height / 4,
    padding: 10,
  },
  badgeDescription: {
    padding: 10,
  },
  badgeText: {
    padding: 5,
  },
  goldenBadge: {
    backgroundColor: "gold",
  },
});
