import { Download } from '@/components/Download';
import { Experience } from '@/components/Experience';
import { HowItWorks } from '@/components/HowItWorks';
import { KeySizes } from '@/components/KeySizes';
import { Nav } from '@/components/Nav';
import { Private } from '@/components/Private';
import { Questions } from '@/components/Questions';

export default function Home() {
  return (
    <>
      <Nav />
      <main id="top">
        <Experience />
        <HowItWorks />
        <KeySizes />
        <Private />
        <Questions />
        <Download />
      </main>
      <footer className="page flex justify-between pt-10 pb-14 text-base text-quiet">
        <span>Phone Dock</span>
        <a href="#top" className="underline-offset-4 hover:text-ink">
          Back to top
        </a>
      </footer>
    </>
  );
}
