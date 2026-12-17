'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { markManyPresent } from '@/app/actions/attendance';
import { matchRoster } from '@/lib/roster';
import type { Candidate, Roster } from '@/lib/roster';
import type { AttendanceTable } from '@/lib/types';

import { Button, inputClasses } from './ui';

/**
 * Pasting a list of who was here.
 *
 * Nothing is written until the list has been shown back: matched men by the
 * name the app knows them by rather than the line that was typed, the ones
 * that fit more than one man as a question, and the ones that fit nobody as
 * they were written. A wrong tick is invisible afterwards, which is why it
 * is made visible beforehand.
 */
export function PasteAttendance({
  table,
  date,
  people,
  present,
  backHref,
  label,
}: {
  table: AttendanceTable;
  date: string;
  /** The men eligible on this date, in the order the board shows them. */
  people: Candidate[];
  /** Who is already marked, so the list can say so instead of counting him. */
  present: string[];
  backHref: string;
  /** "Tonight", "Daf" — what this list is, for the sentence at the end. */
  label: string;
}) {
  const [text, setText] = useState('');
  const [roster, setRoster] = useState<Roster | null>(null);
  /** Men resolved by hand out of the "not sure" list. */
  const [resolved, setResolved] = useState<Candidate[]>([]);
  /** Unticked by hand before marking. */
  const [dropped, setDropped] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const already = new Set(present);

  function check() {
    setError(null);
    setResolved([]);
    setDropped(new Set());
    setRoster(matchRoster(text, people));
  }

  function startOver() {
    setRoster(null);
    setResolved([]);
    setDropped(new Set());
    setError(null);
  }

  if (roster === null) {
    return (
      <div className="px-4 pt-4">
        <div className="rounded-xl bg-surface p-4">
          <label className="block">
            <span className="mb-1 block text-[13px] text-ink-secondary">
              One name per line
            </span>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={10}
              autoFocus
              placeholder={'Yosef Rubinfeld\nDovi Schwed\nAvraham Abishour'}
              className={inputClasses}
            />
            <span className="mt-1 block text-[13px] text-ink-tertiary">
              Numbering and bullets are fine. Nothing is marked until you have seen what
              each name matched.
            </span>
          </label>

          <div className="pt-3">
            <Button
              type="button"
              variant="filled"
              disabled={text.trim().length === 0}
              onClick={check}
            >
              Check the list
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // Everyone the paste resolved to, by hand or on its own, minus the ones
  // unticked and the ones already standing in the room.
  const found = [...roster.matched.map((hit) => hit.person), ...resolved];
  const toMark = found.filter((person) => !dropped.has(person.id) && !already.has(person.id));
  const standing = found.filter((person) => already.has(person.id));

  /** The questions that have not been answered or waved off yet. */
  const open = roster.ambiguous.filter(
    (question) => !resolved.some((person) => question.options.some((o) => o.id === person.id)),
  );

  function mark() {
    setError(null);
    startTransition(async () => {
      try {
        await markManyPresent(table, date, toMark.map((person) => person.id));
        router.push(backHref);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Couldn't mark them.");
      }
    });
  }

  return (
    <div className="pb-4">
      <section className="px-4 pt-4">
        <h2 className="px-1 pb-2 text-[13px] font-medium text-ink-secondary">
          Ready to mark · {toMark.length}
        </h2>
        <div className="divide-hairline overflow-hidden rounded-xl bg-surface">
          {found.length === 0 ? (
            <p className="px-4 py-3 text-[15px] text-ink-secondary">
              Nothing matched a man on {label}.
            </p>
          ) : (
            found.map((person) => {
              const here = already.has(person.id);
              const off = dropped.has(person.id);
              return (
                <button
                  key={person.id}
                  type="button"
                  disabled={here}
                  onClick={() =>
                    setDropped((current) => {
                      const next = new Set(current);
                      if (off) next.delete(person.id);
                      else next.add(person.id);
                      return next;
                    })
                  }
                  className="flex min-h-[2.75rem] w-full items-center gap-3 px-4 py-2 text-left"
                >
                  <span
                    aria-hidden
                    className="w-4 shrink-0 text-center text-[17px] text-accent"
                  >
                    {here ? '·' : off ? '' : '✓'}
                  </span>
                  <span
                    className={`min-w-0 flex-1 truncate text-[17px] ${
                      here || off ? 'text-ink-tertiary' : ''
                    }`}
                  >
                    {person.name}
                  </span>
                  {here ? (
                    <span className="shrink-0 text-[13px] text-ink-tertiary">already here</span>
                  ) : null}
                </button>
              );
            })
          )}
        </div>
        {standing.length > 0 ? (
          <p className="px-1 pt-2 text-[13px] text-ink-secondary">
            {standing.length} of them {standing.length === 1 ? 'was' : 'were'} already
            marked. Tap any of the others to leave him out.
          </p>
        ) : found.length > 0 ? (
          <p className="px-1 pt-2 text-[13px] text-ink-secondary">
            Tap a name to leave him out.
          </p>
        ) : null}
      </section>

      {open.length > 0 ? (
        <section className="px-4">
          <h2 className="px-1 pt-5 pb-2 text-[13px] font-medium text-ink-secondary">
            Not sure · {open.length}
          </h2>
          <div className="flex flex-col gap-2">
            {open.map((question) => (
              <div key={question.line} className="rounded-xl bg-surface p-4">
                <p className="text-[15px]">
                  <span className="text-ink-secondary">You wrote</span> {question.line}
                </p>
                <div className="flex flex-wrap gap-2 pt-2">
                  {question.options.map((person) => (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => setResolved((current) => [...current, person])}
                      className="min-h-[2.25rem] rounded-full bg-surface-pressed px-3 text-[15px]"
                    >
                      {person.name}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="px-1 pt-2 text-[13px] text-ink-secondary">
            Each of these fits more than one man. Pick one, or leave it — nobody is
            marked from a line you do not answer.
          </p>
        </section>
      ) : null}

      {roster.unmatched.length > 0 ? (
        <section className="px-4">
          <h2 className="px-1 pt-5 pb-2 text-[13px] font-medium text-ink-secondary">
            Couldn&apos;t place · {roster.unmatched.length}
          </h2>
          <div className="divide-hairline overflow-hidden rounded-xl bg-surface">
            {roster.unmatched.map((line, index) => (
              <p key={`${line}-${index}`} className="px-4 py-2.5 text-[17px] text-ink-tertiary">
                {line}
              </p>
            ))}
          </div>
          <p className="px-1 pt-2 text-[13px] text-ink-secondary">
            Nobody on {label} fits these. They are shown as you wrote them — fix the
            spelling and check again, or mark him on the board by hand.
          </p>
        </section>
      ) : null}

      <section className="px-4 pt-5">
        {error ? <p className="pb-2 text-[15px] text-danger">{error}</p> : null}
        <div className="flex gap-2">
          <Button
            type="button"
            variant="filled"
            disabled={pending || toMark.length === 0}
            onClick={mark}
          >
            {pending ? 'Marking' : `Mark ${toMark.length} present`}
          </Button>
          <Button type="button" disabled={pending} onClick={startOver}>
            Start over
          </Button>
        </div>
      </section>
    </div>
  );
}
