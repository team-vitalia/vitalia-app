import { Ionicons } from "@expo/vector-icons";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useTheme, type Theme } from "../theme/theme";
import { sombra } from "../utils/sombra";

export type AppAlertVariant =
  | "success"
  | "error"
  | "warning"
  | "info"
  | "confirmation";

export type AppAlertButton = {
  text: string;
  onPress?: () => void;
  style?: "default" | "cancel" | "destructive";
};

type AppAlertState = {
  title: string;
  message: string;
  buttons: AppAlertButton[];
  variant: AppAlertVariant;
};

type AlertIconName = ComponentProps<typeof Ionicons>["name"];

type ShowAppAlert = (
  title: string,
  message?: string,
  buttons?: AppAlertButton[],
  variant?: AppAlertVariant
) => void;

const AppAlertContext = createContext<ShowAppAlert | null>(null);

const APPEARANCE: Record<
  AppAlertVariant,
  {
    icon: AlertIconName;
    color: (theme: Theme) => string;
    background: (theme: Theme) => string;
  }
> = {
  success: {
    icon: "checkmark-circle",
    color: (theme) => theme.success,
    background: (theme) => theme.successBg,
  },
  error: {
    icon: "close-circle",
    color: (theme) => theme.error,
    background: (theme) => theme.errorBg,
  },
  warning: {
    icon: "alert-circle",
    color: (theme) => theme.warning,
    background: (theme) => theme.warningBg,
  },
  info: {
    icon: "information-circle",
    color: (theme) => theme.info,
    background: (theme) => theme.tileBg,
  },
  confirmation: {
    icon: "help-circle",
    color: (theme) => theme.primary,
    background: (theme) => theme.activeBg,
  },
};

export function useAppAlert() {
  const showAlert = useContext(AppAlertContext);
  if (!showAlert) {
    throw new Error("useAppAlert must be used within AppAlertProvider.");
  }
  return showAlert;
}

export function AppAlertProvider({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const { width, height } = useWindowDimensions();
  const [alert, setAlert] = useState<AppAlertState | null>(null);
  const compact = width < 520;
  const styles = useMemo(() => createStyles(theme, height), [theme, height]);

  const showAlert = useCallback<ShowAppAlert>(
    (title, message = "", buttons, variant = "info") => {
      setAlert({
        title,
        message,
        buttons: buttons?.length ? buttons : [{ text: "Entendido" }],
        variant,
      });
    },
    []
  );

  const closeAlert = () => setAlert(null);
  const appearance = alert ? APPEARANCE[alert.variant] : APPEARANCE.info;
  const visibleButtons = alert?.buttons ?? [];

  return (
    <AppAlertContext.Provider value={showAlert}>
      {children}
      <Modal
        visible={alert !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closeAlert}
      >
        <View style={styles.overlay}>
          <View
            style={styles.card}
            accessibilityViewIsModal
            accessibilityLabel={`${alert?.title || ""}. ${alert?.message || ""}`}
          >
            <View
              style={[
                styles.iconContainer,
                { backgroundColor: appearance.background(theme) },
              ]}
            >
              <Ionicons
                name={appearance.icon}
                size={32}
                color={appearance.color(theme)}
              />
            </View>
            <Text style={styles.title}>{alert?.title}</Text>
            {!!alert?.message && (
              <ScrollView
                style={styles.messageScroll}
                contentContainerStyle={styles.messageContent}
                showsVerticalScrollIndicator={false}
              >
                <Text style={styles.message}>{alert.message}</Text>
              </ScrollView>
            )}
            <View
              style={[
                styles.actions,
                compact && visibleButtons.length > 1 && styles.actionsCompact,
              ]}
            >
              {visibleButtons.map((button, index) => (
                <Pressable
                  key={`${button.text}-${index}`}
                  accessibilityRole="button"
                  accessibilityLabel={button.text}
                  onPress={() => {
                    closeAlert();
                    button.onPress?.();
                  }}
                  style={[
                    styles.actionButton,
                    visibleButtons.length === 1 && styles.singleAction,
                    compact && visibleButtons.length > 1 && styles.actionButtonCompact,
                    button.style === "cancel" && styles.cancelButton,
                    button.style === "destructive" && styles.destructiveButton,
                  ]}
                >
                  <Text
                    style={[
                      styles.actionText,
                      button.style === "cancel" && styles.cancelText,
                    ]}
                  >
                    {button.text}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      </Modal>
    </AppAlertContext.Provider>
  );
}

const createStyles = (theme: Theme, screenHeight: number) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: 20,
      paddingVertical: 24,
      backgroundColor:
        theme.mode === "dark"
          ? "rgba(0,0,0,0.68)"
          : "rgba(15,35,32,0.48)",
    },
    card: {
      width: "100%",
      maxWidth: 430,
      maxHeight: "100%",
      alignItems: "center",
      padding: 26,
      borderRadius: 24,
      backgroundColor: theme.card,
      borderWidth: 1,
      borderColor: theme.border,
      ...sombra({
        color: theme.glassShadow,
        opacity: theme.mode === "dark" ? 0.35 : 0.18,
        radius: 18,
        y: 8,
      }),
    },
    iconContainer: {
      width: 66,
      height: 66,
      borderRadius: 33,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 16,
    },
    title: {
      color: theme.text,
      fontSize: 20,
      lineHeight: 26,
      fontWeight: "900",
      textAlign: "center",
      marginBottom: 8,
    },
    messageScroll: {
      width: "100%",
      flexShrink: 1,
      maxHeight: Math.min(screenHeight * 0.38, 260),
      marginBottom: 22,
    },
    messageContent: {
      flexGrow: 1,
      justifyContent: "center",
    },
    message: {
      color: theme.muted,
      fontSize: 14,
      lineHeight: 21,
      textAlign: "center",
    },
    actions: {
      width: "100%",
      flexDirection: "row",
      alignItems: "stretch",
      justifyContent: "center",
      gap: 10,
    },
    actionsCompact: {
      flexDirection: "column-reverse",
    },
    actionButton: {
      flex: 1,
      minWidth: 140,
      minHeight: 48,
      alignItems: "center",
      justifyContent: "center",
      alignSelf: "stretch",
      paddingHorizontal: 16,
      borderRadius: 13,
      backgroundColor: theme.primary,
    },
    singleAction: {
      flex: 0,
      width: "100%",
    },
    actionButtonCompact: {
      flex: 0,
      width: "100%",
    },
    cancelButton: {
      backgroundColor: theme.bgSoft,
      borderWidth: 1,
      borderColor: theme.border,
    },
    destructiveButton: {
      backgroundColor: theme.error,
    },
    actionText: {
      color: theme.onPrimary,
      fontSize: 14,
      fontWeight: "800",
      textAlign: "center",
    },
    cancelText: {
      color: theme.text,
    },
  });
