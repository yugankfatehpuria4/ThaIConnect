'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, Monitor, Smartphone, X } from 'lucide-react';

type Platform = 'mac' | 'android' | 'other';

// The app files live in frontend/public/downloads/. Drop a new build there with
// the same file name and the button starts offering it automatically.
const APPS = [
  {
    id: 'mac' as const,
    label: 'macOS',
    detail: 'For Macs with Apple silicon',
    file: '/downloads/ThalAIConnect-mac.zip',
    icon: Monitor,
  },
  {
    id: 'android' as const,
    label: 'Android',
    detail: 'Android 8.0 or newer',
    file: '/downloads/ThalAIConnect-android.apk',
    icon: Smartphone,
  },
];

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'android';
  // iPads also report "Macintosh", but they have a touch screen.
  if (/Macintosh|Mac OS X/i.test(ua) && navigator.maxTouchPoints <= 1) return 'mac';
  return 'other';
}

export default function DownloadAppButton() {
  const [platform, setPlatform] = useState<Platform>('other');
  const [open, setOpen] = useState(false);
  const [available, setAvailable] = useState<Record<string, boolean>>({});
  const panelRef = useRef<HTMLDivElement>(null);

  // Work out the device and which app files exist, after the page has loaded.
  useEffect(() => {
    const timer = setTimeout(() => setPlatform(detectPlatform()), 0);
    fetch('/app-downloads')
      .then((res) => res.json())
      .then((data) => setAvailable(data))
      .catch(() => setAvailable({}));
    return () => clearTimeout(timer);
  }, []);

  // Close the panel when clicking anywhere outside it.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  const buttonLabel =
    platform === 'mac' ? 'Download for Mac' : platform === 'android' ? 'Download for Android' : 'Get the app';

  // Show the visitor's own platform first.
  const apps = [...APPS].sort((a, b) => Number(b.id === platform) - Number(a.id === platform));

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex items-center gap-2 text-sm font-semibold text-gray-700 bg-white border border-gray-200 hover:border-red hover:text-red px-4 py-2.5 rounded-xl transition-colors"
      >
        <Download size={16} />
        <span className="hidden sm:inline">{buttonLabel}</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 rounded-xl border border-gray-100 bg-white p-3 shadow-xl">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-sm font-bold text-gray-800">Get ThalAI Connect</span>
            <button onClick={() => setOpen(false)} aria-label="Close" className="text-gray-400 hover:text-gray-600">
              <X size={16} />
            </button>
          </div>

          {apps.map((app) => {
            const Icon = app.icon;
            const ready = available[app.id];
            const isYours = app.id === platform;
            return (
              <div key={app.id} className={`flex items-center gap-3 rounded-lg p-2.5 ${isYours ? 'bg-red-50' : ''}`}>
                <Icon size={22} className="shrink-0 text-gray-500" />
                <div className="flex-1">
                  <div className="text-sm font-semibold text-gray-800">
                    {app.label}
                    {isYours ? <span className="ml-1.5 text-[10px] font-semibold text-red">your device</span> : null}
                  </div>
                  <div className="text-[11px] text-gray-500">{app.detail}</div>
                </div>
                {ready ? (
                  <a href={app.file} download className="rounded-lg bg-red px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-dark">
                    Download
                  </a>
                ) : (
                  <span className="rounded-lg bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-500">Coming soon</span>
                )}
              </div>
            );
          })}

          <p className="mt-2 px-1 text-[11px] text-gray-400">
            Windows and iPhone apps are on the way. You can always use ThalAI Connect in your browser.
          </p>
        </div>
      )}
    </div>
  );
}
