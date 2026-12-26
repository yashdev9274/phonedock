import Image from 'next/image';

import { iconUrl, type App } from '@/lib/apps';

export function AppIcon({ app, className }: { app: App; className?: string }) {
  return <Image src={iconUrl(app)} alt="" width={224} height={224} unoptimized className={className} />;
}
