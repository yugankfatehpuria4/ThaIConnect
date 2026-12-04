import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { mapHtml, mapUpdateScript, type MapDonor, type MapPoint } from '@/lib/mapHtml';
import { colors, radius } from '@/lib/theme';

// Phones: the Leaflet map in a WebView. "Directions" opens Google Maps.
// (Web uses DonorMap.web.tsx.)
//
// The page is built once; new positions are sent into it, so the map doesn't
// reload (and flash) every time the phone's position updates.
export function DonorMap({ me, donors, height = 260 }: { me: MapPoint | null; donors: MapDonor[]; height?: number }) {
  const webview = useRef<ComponentRef<typeof WebView>>(null);
  const [html] = useState(() => mapHtml(me, donors));
  const loaded = useRef(false);
  const update = mapUpdateScript(me, donors);
  const latest = useRef(update);

  useEffect(() => {
    latest.current = update;
    if (loaded.current) webview.current?.injectJavaScript(update);
  }, [update]);

  return (
    <View style={[styles.frame, { height }]}>
      <WebView
        ref={webview}
        originWhitelist={['*']}
        source={{ html }}
        onLoadEnd={() => {
          loaded.current = true;
          // Anything that changed while the page was loading.
          webview.current?.injectJavaScript(latest.current);
        }}
        onShouldStartLoadWithRequest={(req) => {
          if (req.url.startsWith('https://www.google.com/maps')) {
            void Linking.openURL(req.url);
            return false;
          }
          return true;
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
});
