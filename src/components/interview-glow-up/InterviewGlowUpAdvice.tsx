import type * as React from 'react';

/** One idea: its heading stays in the left column while the prose scrolls past. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-x-14 gap-y-4 border-t border-border/40 pt-10 lg:grid-cols-[0.8fr_1.2fr]">
      <h2 className="font-display text-2xl font-semibold tracking-tight text-foreground lg:sticky lg:top-24 lg:self-start">
        {title}
      </h2>
      <div className="max-w-prose min-w-0 space-y-4 leading-relaxed text-muted-foreground">
        {children}
      </div>
    </section>
  );
}

/** Terms and what they mean, divided by hairlines. */
function Terms({ items }: { items: readonly (readonly [string, string])[] }) {
  return (
    <dl className="divide-y divide-border/40 border-y border-border/40">
      {items.map(([term, meaning]) => (
        <div key={term} className="grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <dt className="font-semibold text-foreground">{term}</dt>
          <dd>{meaning}</dd>
        </div>
      ))}
    </dl>
  );
}

const CALLOUT = 'rounded-xl border border-border/60 bg-card/50 p-5 text-foreground';

const STORY_PARTS = [
  ['Trigger', 'A short name that reminds you which story this is, like "holiday schedule".'],
  ['Hook', 'One sentence on the setup: what was going on or what broke.'],
  ['Play', 'What you did and decided. Keep it brief, and say "I" so your part is clear.'],
  [
    'Proof',
    'What happened afterward: a real number, a clear before and after, a problem that went away, or feedback you got.',
  ],
] as const;

const SCHOOL = [
  [
    'Class projects',
    'The part you owned, the call you made when the plan fell apart, or the mistake you caught the night before it was due.',
  ],
  [
    'Internships',
    'Small tasks still work well if you can explain why they mattered, what you did, and what happened next.',
  ],
  [
    'Clubs and volunteering',
    'Running an event, managing a club budget, or recruiting new members all show real follow-through.',
  ],
  [
    'Campus and part-time jobs',
    "Dealing with a rush, calming down an upset customer, or training a new hire. People trust these stories because they're grounded and hard to fake.",
  ],
] as const;

const LAST_JOB = [
  ['Schedules and shifts', 'A schedule you built or held together when people called out.'],
  ['Customers', 'A rough complaint you resolved or an account you kept from leaving.'],
  ['Inventory and counts', "Numbers that wouldn't line up until you tracked down why."],
  ['A process you fixed', 'How it worked before, what you changed, and who still uses it.'],
] as const;

const AROUND_THE_CALL = [
  [
    'Before',
    'Skim your cheat sheet once, close the extra tabs, and keep a glass of water nearby. Cramming new answers ten minutes before the call usually only makes you more anxious.',
  ],
  [
    'During',
    'If you draw a blank, take a second and glance at your notes. Pausing for two seconds always looks better than rambling.',
  ],
  [
    'After',
    "Write down any question that tripped you up while it's still fresh so you have a better answer ready for the next interview.",
  ],
] as const;

const POSTINGS = [
  {
    from: 'A student posting',
    line: 'Schedule and confirm volunteers each week',
    skills: 'Scheduling, Communication',
    question: 'Walk me through how you would schedule and confirm volunteers each week.',
  },
  {
    from: 'An operations posting',
    line: 'Coordinate daily shipment schedules with carriers',
    skills: 'Logistics, Scheduling, Vendor and carrier coordination',
    question: 'Tell me about a time you had to coordinate schedules with people outside your team.',
  },
];

const linkBase =
  'inline-flex min-h-11 items-center justify-center rounded-lg px-5 py-2.5 text-center text-sm font-semibold transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';
const quietLink = `${linkBase} border border-border text-foreground hover:bg-overlay/40`;

export default function InterviewGlowUpAdvice() {
  return (
    <article className="space-y-10" data-editorial>
      {/* The things the tool does come first; the advice below can wait. */}
      <div className="space-y-5 pt-2">
        <p className="font-display text-3xl leading-tight font-semibold text-foreground sm:text-4xl">
          Got an interview tomorrow?{' '}
          <span className="block text-muted-foreground">Build your cheat sheet tonight.</span>
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap" data-testid="glowup-start">
          <a
            href="/interview-glow-up/workspace/?guide=1"
            className={`${linkBase} bg-primary text-primary-foreground hover:bg-primary/90`}
          >
            Prepare for a posting
          </a>
          <a href="/interview-glow-up/workspace/?tab=stories&new=1" className={quietLink}>
            Write an interview story
          </a>
          <a href="/interview-glow-up/rehearse/" className={quietLink}>
            Rehearse questions
          </a>
        </div>
        <p className="max-w-prose text-sm text-muted-foreground">
          Paste a job posting to see what questions are likely to come up and line up stories for
          them, or jump straight into practicing answers out loud or in writing. The notes below are
          optional. Nothing you write leaves this browser; it saves on this device.
        </p>
      </div>

      <Section title="Being nervous is normal">
        <p>
          Almost everyone gets tense before an interview. Most of the time it happens because an
          interview feels like an oral exam where one wrong sentence sinks you, and that pressure
          makes people lock up.
        </p>
        <p>
          The easiest way to lower the stress is having a few concrete stories ready ahead of time
          so you aren't scrambling to invent an example on the spot.
        </p>
      </Section>

      <Section title="Why interviews feel so awkward">
        <p className="font-display text-xl leading-snug text-foreground">
          When you treat an interview like a test you have to pass from memory, it's easy to freeze
          up. You talk too fast, blank on projects you know well, and lose track of what they asked.
        </p>
        <p>You can usually tell that's happening when you start doing things like:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Memorizing answers word for word, then freezing the second you forget a line</li>
          <li>Talking in circles because you haven't landed on the point yet</li>
          <li>Saying "I don't know" on something you've handled before</li>
          <li>Forgetting your strongest examples until ten minutes after the call ends</li>
          <li>Downplaying real work because you didn't have a fancy title</li>
        </ul>
      </Section>

      <Section title="What the interviewer is checking">
        <p>
          <strong className="text-foreground">They want to find someone and be done hiring.</strong>{' '}
          Running interviews takes time away from their regular job, so they're hoping you're the
          person who works out.
        </p>
        <div className={CALLOUT}>
          <p className="font-medium">Most questions come down to three things:</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>
              <strong>Can you do the work?</strong> Your skills and what you've already handled.
            </li>
            <li>
              <strong>Do you want to do it?</strong> Your interest and follow-through.
            </li>
            <li>
              <strong>What's it like to work with you?</strong> Day to day, and when something goes
              wrong.
            </li>
          </ol>
        </div>
        <p>
          They're rarely trying to trick you. Even odd questions are usually asking for an example
          of one of those three things.
        </p>
      </Section>

      <Section title="Talk through real examples">
        <p>
          An interview works much better as a normal back-and-forth than a speech. The interviewer
          asks whether you can handle something, and you give them a real example of a time you did.
        </p>
        <Terms
          items={[
            ['Skip this', 'Memorizing full scripts and reciting them'],
            ['Do this', 'Keep a few short notes ready and talk like yourself'],
          ]}
        />
      </Section>

      <Section title="Read the job posting for what it's going to test">
        <p>
          The job posting tells you most of what they're going to ask about. Once you get past the
          corporate wording, almost every bullet points to a specific skill. The decoder sorts each
          line into required items, nice to haves, and day-to-day duties so you can see them
          clearly.
        </p>
        <ul className="divide-y divide-border/40 border-y border-border/40">
          {POSTINGS.map((posting) => (
            <li key={posting.from} className="py-4">
              <p className="text-sm">{posting.from}</p>
              <p className="font-display text-lg leading-snug text-foreground">"{posting.line}"</p>
              <p className="mt-2 text-sm">
                <strong className="text-foreground">Skills:</strong> {posting.skills}
              </p>
              <p className="text-sm">
                <strong className="text-foreground">Likely question:</strong> "{posting.question}"
              </p>
            </li>
          ))}
        </ul>
        <p>Once you break a posting down like this, very few questions catch you off guard.</p>
      </Section>

      <Section title="Keep stories short and backed up">
        <p>
          For each skill the posting brings up, prepare{' '}
          <strong className="text-foreground">one true story</strong> you can tell in a minute or
          two. Each one has four parts:
        </p>
        <Terms items={STORY_PARTS} />
        <div className={`${CALLOUT} space-y-3`}>
          <p className="font-display text-lg leading-snug">
            <strong className="block font-sans text-sm">From a job</strong>"Trucks were sitting half
            unloaded at the end of every shift, so I set a dock schedule with the distribution
            center and moved breaks around it (Play). From then on the trucks were worked the same
            day (Proof)."
          </p>
          <p className="font-display text-lg leading-snug">
            <strong className="block font-sans text-sm">From school</strong>"Our club kept losing
            volunteers between sign-up and the event, so I rebuilt the sign-up form and sent a
            reminder the day before (Play). Fewer people missed their shifts, and the club still
            uses the form (Proof)."
          </p>
        </div>
        <p>
          If you've heard of STAR, Situation and Task are the Hook, Action is the Play, and Result
          is the Proof.
        </p>
      </Section>

      <Section title="Still in school? You still have real examples">
        <p>
          Interviewers mostly care that you can walk through something specific you did and what
          changed because of it. Even without full-time office work, students usually have plenty of
          good material in four places:
        </p>
        <Terms items={SCHOOL} />
        <p>Ways to show results without corporate metrics:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>A grade or specific feedback from an instructor</li>
          <li>The scope of the work: how many people, how long it ran, or the budget involved</li>
          <li>A simple before and after: "sign-ups took three forms, now they take one"</li>
          <li>People continuing to use something you built or set up</li>
        </ul>
      </Section>

      <Section title="Changing careers? Your last job already has examples">
        <p>
          Running a shift, managing a store, or leading a crew takes real coordination, and a lot of
          it carries over. The main step is explaining it in the new field's terms without
          stretching what you did.
        </p>
        <Terms items={LAST_JOB} />
        <p>
          You'll probably get asked why you're switching fields and why you left your last job. The
          rehearsal room includes both so you can practice giving a clean, plain answer.
        </p>
      </Section>

      <Section title="A few things to keep in mind">
        <Terms items={AROUND_THE_CALL} />
      </Section>

      <Section title="Ready to put your packet together?">
        <p>
          Paste a real job posting, write the stories it asks for, and open the HUD, a one-screen
          cheat sheet for the call.
        </p>
        <a href="/interview-glow-up/workspace/" className={quietLink}>
          Open the workspace
        </a>
      </Section>
    </article>
  );
}
