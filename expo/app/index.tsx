import { useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { SlideInLeft, SlideOutLeft, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BottomBar } from "@/components/browser/BottomBar";
import { PaneGrid } from "@/components/browser/PaneGrid";
import { Sidebar, SIDEBAR_WIDTH } from "@/components/browser/Sidebar";
import { browser, loadBrowser, useBrowser } from "@/lib/browser/store";
import { tempo } from "@/lib/motion";

export default function BrowserScreen() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const { width } = useWindowDimensions();
  const mode = useBrowser((s) => s.sidebar);
  // On a phone the full sidebar slides over the page; the slim rail, and a wide screen, make room beside it.
  const over = mode === "full" && width < 700;
  const docked = over ? 0 : SIDEBAR_WIDTH[mode] + (mode === "hidden" ? 0 : insets.left);
  const dock = useSharedValue(docked);
  const dockStyle = useAnimatedStyle(() => ({ width: dock.value }));

  useEffect(() => {
    loadBrowser();
  }, []);
  useEffect(() => {
    dock.value = withSpring(docked, { dampingRatio: 1, duration: tempo.card });
  }, [dock, docked]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      {focused ? <StatusBar style="light" /> : null}
      <View className="flex-1 flex-row bg-chrome">
        <Animated.View style={[{ overflow: "hidden" }, dockStyle]}>{mode !== "hidden" && !over ? <Sidebar mode={mode} /> : null}</Animated.View>
        <View className="flex-1" style={{ paddingTop: insets.top }}>
          <PaneGrid />
          <BottomBar />
        </View>
        {over ? (
          <>
            <Pressable accessibilityRole="button" accessibilityLabel="Hide tabs" onPress={() => browser.setSidebar("hidden")} style={StyleSheet.absoluteFill} className="bg-black/50" />
            <Animated.View entering={SlideInLeft.duration(tempo.card)} exiting={SlideOutLeft.duration(tempo.press)} style={{ position: "absolute", left: 0, top: 0, bottom: 0 }}>
              <Sidebar mode="full" />
            </Animated.View>
          </>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}
