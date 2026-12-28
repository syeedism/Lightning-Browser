import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { Text } from "@/components/ui/Text";
import { registerPane } from "@/lib/browser/panes";
import { browser, type Tab } from "@/lib/browser/store";

/**
 * The live page of one tab, in a frame. A frame can't be steered or scripted, so back, forward and scripts are the
 * phone's. Zoom scales the whole frame, which is the closest a web preview can get.
 */
export function PageView({ tab, zoom: drawnAt }: { tab: Tab; zoom: number }) {
  const [src, setSrc] = useState(tab.current || tab.url);
  const [round, setRound] = useState(0);
  const asked = useRef(tab.url);
  const z = drawnAt / 100;

  useEffect(() => {
    if (asked.current === tab.url) return;
    asked.current = tab.url;
    setSrc(tab.url);
  }, [tab.url]);

  useEffect(
    () =>
      registerPane(tab.id, {
        back: () => {},
        forward: () => {},
        reload: () => setRound((n) => n + 1),
        load: (url) => {
          setSrc(url);
          setRound((n) => n + 1);
        },
      }),
    [tab.id],
  );

  return (
    <View className="flex-1 bg-white">
      <View style={{ flex: 1, overflow: "hidden" }}>
        <iframe
          key={round}
          src={src}
          title={tab.title || "Page"}
          style={{ border: 0, width: `${100 / z}%`, height: `${100 / z}%`, transform: `scale(${z})`, transformOrigin: "0 0" }}
          onLoad={() => browser.pageChanged(tab.id, { loading: false })}
        />
      </View>
      <View className="bg-muted px-item py-inline">
        <Text className="text-[13px] text-muted-foreground">Some sites refuse to open inside another page. They open in the phone app.</Text>
      </View>
    </View>
  );
}
