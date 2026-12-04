import { useEffect, useRef, useState } from 'react';
import { mapHtml, type MapDonor, type MapPoint } from '@/lib/mapHtml';
import { colors, radius } from '@/lib/theme';

// Web: the same Leaflet map page in an iframe (WebView doesn't run on web).
// "Directions" opens Google Maps in a new tab. The page is built once and new
// positions are sent with postMessage, so the map doesn't reload.
export function DonorMap({ me, donors, height = 260 }: { me: MapPoint | null; donors: MapDonor[]; height?: number }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [html] = useState(() => mapHtml(me, donors));
  const data = JSON.stringify({ me, donors });
  const latest = useRef(data);

  const send = () => frame.current?.contentWindow?.postMessage({ type: 'thalai-map', data: JSON.parse(latest.current) }, '*');

  useEffect(() => {
    latest.current = data;
    frame.current?.contentWindow?.postMessage({ type: 'thalai-map', data: JSON.parse(data) }, '*');
  }, [data]);

  return (
    <iframe
      ref={frame}
      title="Donor map"
      srcDoc={html}
      sandbox="allow-scripts allow-popups"
      onLoad={send}
      style={{ width: '100%', height, border: `1px solid ${colors.border}`, borderRadius: radius.md }}
    />
  );
}
