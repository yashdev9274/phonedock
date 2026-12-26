const QUESTIONS = [
  ['What do I need?', 'A Mac with macOS 13 or later, and a 64-bit phone with Android 9 or later. Both have to be on the same Wi-Fi network.'],
  ['Does it work with an iPhone?', 'Not yet. An iPhone version is being built. Apple doesn’t let an app open itself, so on iPhone the dock will only show while Phone Dock is open.'],
  ['Will it pop up when I watch a video sideways?', 'Yes, because that’s also a sideways phone. Press Back and the dock stays away until you turn the phone upright again. You can also pause it from its notification.'],
  ['Why does my Mac warn me about DockHelper?', 'This early version hasn’t been checked by Apple. After the warning, open System Settings, then Privacy & Security, and choose Open Anyway.'],
  ['Can I use it away from home?', 'Yes, on any Wi-Fi network that lets your phone and Mac see each other. Guest and office networks often don’t.'],
];

export function Questions() {
  return (
    <section id="questions" aria-labelledby="questions-title" className="page mt-32 grid gap-10 md:mt-48 md:grid-cols-[1fr_1.7fr]">
      <h2 id="questions-title" className="title">
        Questions
      </h2>
      <div>
        {QUESTIONS.map(([question, answer]) => (
          <details key={question} className="group border-b border-line">
            <summary className="flex cursor-pointer list-none justify-between gap-6 py-[22px] text-xl leading-snug font-semibold">
              {question}
              <span aria-hidden="true" className="font-display text-[26px] leading-none font-medium text-signal-deep transition-[rotate] duration-200 ease-strong group-open:rotate-45 motion-reduce:transition-none">
                +
              </span>
            </summary>
            <p className="max-w-[36em] pr-12 pb-6 text-quiet">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
