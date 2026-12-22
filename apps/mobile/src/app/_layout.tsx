import { useHostBadgeInset } from "@/lib/hostBadge";
import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
} from "@expo-google-fonts/dm-sans";
import {
  Fraunces_500Medium,
  Fraunces_600SemiBold,
} from "@expo-google-fonts/fraunces";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { useFonts } from "expo-font";
import { SplashScreen, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Text } from "@/components/ui";
import { AuthProvider, useAuth } from "@/features/auth/AuthProvider";
import { useActiveMembership } from "@/features/family/hooks";
import { env } from "@/lib/env";
import { queryClient, queryPersister } from "@/lib/query";
import { colors, spacing } from "@/theme/tokens";

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Fraunces_500Medium,
    Fraunces_600SemiBold,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
  });

  if (!fontsLoaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.canvas }}>
      <SafeAreaProvider>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={{
            persister: queryPersister,
            maxAge: 1000 * 60 * 60 * 24 * 7,
            buster: "v2",
          }}
        >
          <AuthProvider>
            <StatusBar style="dark" />
            {env.isConfigured ? <Gate /> : <MissingConfig />}
          </AuthProvider>
        </PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Decides which part of the app this device sees:
 * signed-out → auth; signed-in without family → onboarding;
 * parent → tabs; paired tablet → dashboard.
 */
function Gate() {
  const { session, initializing, isDevice } = useAuth();
  const { membership, isLoading } = useActiveMembership();
  const ready = !initializing && (!session || !isLoading);

  const badgeInset = useHostBadgeInset();
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  const signedIn = Boolean(session);
  const isDashboard = membership?.member.role === "dashboard";
  const isParentApp =
    signedIn && !isDevice && Boolean(membership) && !isDashboard;

  return (
    <View
      style={{
        flex: 1,
        paddingBottom: badgeInset,
        backgroundColor: colors.canvas,
      }}
    >
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.canvas },
        }}
      >
        <Stack.Protected guard={!signedIn || (isDevice && !membership)}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !isDevice && !membership}>
          <Stack.Screen name="(onboarding)" />
        </Stack.Protected>
        <Stack.Protected guard={isParentApp}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && isDashboard}>
          <Stack.Screen name="(dashboard)" />
        </Stack.Protected>
        <Stack.Screen
          name="invite/[token]"
          options={{ presentation: "modal" }}
        />
      </Stack>
    </View>
  );
}

function MissingConfig() {
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        padding: spacing.xxl,
        gap: spacing.sm,
      }}
    >
      <Text variant="title">KIDLOG isn't configured</Text>
      <Text color={colors.textMuted} align="center">
        Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in
        apps/mobile/.env.local, then restart.
      </Text>
    </View>
  );
}
