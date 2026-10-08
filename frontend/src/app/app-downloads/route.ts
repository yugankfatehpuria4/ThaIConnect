import { existsSync } from 'fs';
import path from 'path';

// Tells the "Download app" button which app files are in public/downloads,
// so it never has to request a missing file.
export const dynamic = 'force-dynamic';

const FILES = {
  mac: 'ThalAIConnect-mac.zip',
  android: 'ThalAIConnect-android.apk',
};

export function GET() {
  const folder = path.join(process.cwd(), 'public', 'downloads');
  const available = Object.fromEntries(
    Object.entries(FILES).map(([platform, file]) => [platform, existsSync(path.join(folder, file))]),
  );
  return Response.json(available);
}
