const FACTS = [
  ['No account and no cloud.', 'The two talk straight to each other over your own Wi-Fi, and everything they say is encrypted.'],
  ['It only handles apps.', 'The phone can open, hide and quit them. It can’t see your screen, type, or reach your files.'],
  ['Quit is polite.', 'It works like Command-Q, so an app can still ask about unsaved work.'],
];

export function Private() {
  return (
    <section aria-labelledby="private-title" className="page mt-32 md:mt-48">
      <h2 id="private-title" className="title max-w-[11em]">
        Just your phone and your Mac
      </h2>
      <div className="mt-14 grid gap-10 border-t-2 border-ink pt-7 md:grid-cols-3">
        {FACTS.map(([title, detail]) => (
          <div key={title}>
            <h3 className="mb-1.5">{title}</h3>
            <p className="text-quiet">{detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
