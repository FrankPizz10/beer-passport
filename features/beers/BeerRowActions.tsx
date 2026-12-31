import React, { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { AppText } from "../../components/AppText";
import { useConnectivity } from "../../monitoring/connectivity";
import { isOffline } from "../../monitoring/connectivityState";
import { BeerActionToggle } from "./BeerActionToggle";
import {
  useRemoveUserBeer,
  useSetUserBeer,
  useUserBeerWritePending,
} from "./hooks";

export type BeerRowActivity = {
  tried?: boolean;
  liked?: boolean;
  ready: boolean;
};

export function BeerRowActions({
  beerId,
  name,
  activity,
  source,
}: {
  beerId: number;
  name: string;
  activity: BeerRowActivity;
  source: "search" | "collection";
}) {
  const setBeer = useSetUserBeer(beerId, source);
  const removeBeer = useRemoveUserBeer(beerId, source);
  const writePending = useUserBeerWritePending(beerId);
  const submitting = useRef(false);
  const [pending, setPending] = useState<{
    kind: "tried" | "liked";
    tried: boolean;
    liked: boolean;
  }>();
  const [failed, setFailed] = useState(false);
  const tried = pending?.tried ?? activity.tried ?? false;
  const liked = pending?.liked ?? activity.liked ?? false;
  const offline = isOffline(useConnectivity());
  const disabled =
    offline || !activity.ready || writePending || pending !== undefined;

  async function toggle(kind: "tried" | "liked") {
    if (disabled || submitting.current) return;
    submitting.current = true;
    setPending({ kind, tried, liked });
    setFailed(false);
    try {
      if (kind === "tried" && tried) await removeBeer.mutateAsync(beerId);
      else
        await setBeer.mutateAsync({
          beerId,
          liked: kind === "liked" && !liked,
        });
    } catch {
      setFailed(true);
    } finally {
      submitting.current = false;
      setPending(undefined);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.actions}>
        <BeerActionToggle
          kind="tried"
          selected={tried}
          disabled={disabled}
          loading={pending?.kind === "tried" || (writePending && !pending)}
          compact
          onPress={() => void toggle("tried")}
          accessibilityLabel={
            tried ? `Remove ${name} from Tried` : `Try ${name}`
          }
        />
        <BeerActionToggle
          kind="liked"
          selected={liked}
          disabled={disabled}
          loading={pending?.kind === "liked"}
          compact
          onPress={() => void toggle("liked")}
          accessibilityLabel={liked ? `Unlike ${name}` : `Like ${name}`}
        />
      </View>
      {failed && (
        <View accessibilityRole="alert">
          <AppText variant="bodySmall" color="danger">
            Couldn’t update. Try again.
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 4, flexShrink: 0 },
  actions: { flexDirection: "row", gap: 4 },
});
