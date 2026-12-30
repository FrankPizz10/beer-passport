import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button";
import { AppText } from "../../components/AppText";
import { addFriend, removeFriend } from "../../api/legacyRequests";
import { useFriendStatusReader } from "./friendStatusHooks";
import { resolveFriendRelation } from "./relationship";
import { useOutgoingRequestState } from "./relationshipHooks";
import { analytics } from "../../analytics";

export function SearchRelationship({
  id,
  privateAccount,
}: {
  id: number;
  privateAccount: boolean;
}) {
  const outgoing = useOutgoingRequestState(id);
  const { read, confirm } = useFriendStatusReader();
  const [status, setStatus] = useState<
    | "loading"
    | "unknown"
    | "none"
    | "friend"
    | "pending"
    | "error"
    | "forbidden"
  >("loading");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void read(id)
      .then((result) => {
        if (active)
          setStatus(
            result === "forbidden"
              ? result
              : resolveFriendRelation(
                  result === "friend",
                  privateAccount,
                  outgoing.state,
                ),
          );
      })
      .catch(() => {
        if (active) setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [id, privateAccount, outgoing.state, attempt, read]);
  async function change() {
    setBusy(true);
    setFailed(false);
    try {
      if (status === "friend" || status === "pending") {
        await removeFriend(id);
        confirm(id, "none");
        outgoing.setState("none");
        setStatus("none");
      } else {
        const result = await addFriend(id);
        confirm(id, result.pending ? "none" : "friend");
        if (result.pending) outgoing.setState("pending");
        setStatus(result.pending ? "pending" : "friend");
        analytics.log("friend_request_sent");
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  if (status === "forbidden" || status === "loading") return null;
  return (
    <View>
      {status === "error" ? (
        <Button
          label="Retry status"
          accessibilityLabel="Retry follow status"
          variant="ghost"
          onPress={() => setAttempt((n) => n + 1)}
        />
      ) : (
        <Button
          accessibilityLabel={`Follow control for user ${id}`}
          label={
            status === "friend"
              ? "Following"
              : status === "pending"
                ? "Requested"
                : status === "unknown" && privateAccount
                  ? "Send or check request"
                  : "Follow"
          }
          variant="ghost"
          disabled={busy || (status === "unknown" && !privateAccount)}
          onPress={() => void change()}
        />
      )}
      {failed && (
        <AppText color="danger" variant="bodySmall">
          Could not update follow status. Try again.
        </AppText>
      )}
    </View>
  );
}
