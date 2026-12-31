import React, { useRef } from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  Modal,
  ScrollView,
  View,
} from "react-native";
import { useTheme } from "../theme/ThemeProvider";
import { AppText } from "./AppText";
import { Button } from "./Button";
import { useStackedControls } from "./ResponsiveControlRow";

/** Native modal confines accessibility focus to the confirmation surface. */
export function ConfirmationDialog({
  visible,
  title,
  detail,
  artwork,
  destructive = false,
  busy = false,
  onCancel,
  onConfirm,
  confirmLabel = "Confirm",
  cancelLabel,
  children,
}: {
  visible: boolean;
  title: string;
  detail: string;
  artwork?: React.ReactNode;
  destructive?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm?: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  children?: React.ReactNode;
}) {
  const theme = useTheme();
  const stacked = useStackedControls();
  const heading = useRef<React.ComponentRef<typeof View>>(null);
  const cancel = () => {
    if (!busy) onCancel();
  };
  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={cancel}
      onShow={() => {
        const node = findNodeHandle(heading.current);
        if (node) AccessibilityInfo.setAccessibilityFocus(node);
      }}
    >
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          padding: theme.spacing.xl,
          backgroundColor: theme.colors.overlay,
        }}
        accessibilityViewIsModal
      >
        <View
          style={{
            maxHeight: "90%",
            backgroundColor: theme.colors.surface,
            borderRadius: theme.radii.xl,
            padding: theme.spacing.xl,
          }}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: theme.spacing.md }}
          >
            {artwork}
            <View
              ref={heading}
              accessible
              accessibilityRole="header"
              accessibilityLabel={title}
            >
              <AppText
                variant="title"
                color="title"
                adjustsFontSizeToFit={stacked}
                numberOfLines={stacked ? 4 : undefined}
                style={{
                  fontFamily: theme.fontFamilies.display,
                  fontWeight: "normal",
                }}
              >
                {title}
              </AppText>
            </View>
            <AppText color="textSecondary">{detail}</AppText>
            {onConfirm && (
              <Button
                variant={destructive ? "danger" : "highlight"}
                label={confirmLabel}
                accessibilityLabel={confirmLabel}
                loading={busy}
                onPress={() => {
                  if (!busy) onConfirm();
                }}
              />
            )}
            {children}
            <Button
              variant="ghost"
              label="Cancel"
              accessibilityLabel={cancelLabel ?? `Cancel ${title}`}
              disabled={busy}
              onPress={cancel}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
