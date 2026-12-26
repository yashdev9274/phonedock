import { ThemeSwitch } from './ThemeSwitch';

export function Nav() {
  return (
    <header className="fixed inset-x-0 top-0 z-10 bg-linear-to-b from-desk from-55% to-transparent">
      <div className="page flex items-center justify-between py-4">
        <a href="#top" aria-label="Phone Dock, back to top" className="flex items-center gap-3 font-display text-[19px] font-semibold tracking-tight">
          <svg viewBox="0 0 30 16" width="30" height="16" aria-hidden="true">
            <path fill="currentColor" d="M0 1.5A1.5 1.5 0 011.5 0h3A1.5 1.5 0 016 1.5v4A1.5 1.5 0 014.5 7h-3A1.5 1.5 0 010 5.5zM8 1.5A1.5 1.5 0 019.5 0h3A1.5 1.5 0 0114 1.5v4A1.5 1.5 0 0112.5 7h-3A1.5 1.5 0 018 5.5zM16 1.5A1.5 1.5 0 0117.5 0h3A1.5 1.5 0 0122 1.5v4A1.5 1.5 0 0120.5 7h-3A1.5 1.5 0 0116 5.5zM24 1.5A1.5 1.5 0 0125.5 0h3A1.5 1.5 0 0130 1.5v4A1.5 1.5 0 0128.5 7h-3A1.5 1.5 0 0124 5.5zM0 10.5A1.5 1.5 0 011.5 9h3A1.5 1.5 0 016 10.5v4A1.5 1.5 0 014.5 16h-3A1.5 1.5 0 010 14.5zM8 10.5A1.5 1.5 0 019.5 9h3a1.5 1.5 0 011.5 1.5v4a1.5 1.5 0 01-1.5 1.5h-3A1.5 1.5 0 018 14.5zM16 10.5A1.5 1.5 0 0117.5 9h3a1.5 1.5 0 011.5 1.5v4a1.5 1.5 0 01-1.5 1.5h-3a1.5 1.5 0 01-1.5-1.5z" />
            <rect x="24" y="9" width="6" height="7" rx="1.5" className="fill-signal" />
          </svg>
          Phone Dock
        </a>
        <nav aria-label="Main" className="flex items-center gap-3 text-base text-quiet">
          <a href="#how" className="mr-4 transition-colors hover:text-ink max-md:hidden">
            How it works
          </a>
          <a href="#questions" className="mr-4 transition-colors hover:text-ink max-md:hidden">
            Questions
          </a>
          <ThemeSwitch />
          <a href="#download" className="pressable flex h-[42px] items-center rounded-xl bg-action px-[18px] font-semibold text-on-action hover:bg-action-hover">
            Download
          </a>
        </nav>
      </div>
    </header>
  );
}
