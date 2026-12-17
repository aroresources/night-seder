'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { isBirthdayOn, isBirthdayWeek } from '@/lib/dates';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { AttendanceTable, Group, Role } from '@/lib/types';
import { useToast } from './toast';

export interface BoardPerson {
  id: string;
  name: string;
  role: Role;
  /**
   * For the cake. Optional because a caller may build a BoardPerson by hand,
   * but both screens pass whole Person rows, which already carry it.
   */
  birthday?: string | null;
}

export interface BoardGroup {
  key: string;
  title: string | null;
  people: BoardPerson[];
  /**
   * A real pair, rather than a catch-all like "Not paired" or "Everyone".
   *
   * Pairs get a one-tap "mark both" on the heading — on a long list that
   * would be a mass-mark one stray tap away — and a search that matches any
   * man in a pair brings up his chavrusa with him, so both can be ticked.
   */
  isPair?: boolean;
}

type View = 'pairs' | 'flat';

/*
 * Which view you last chose, remembered between nights.
 *
 * localStorage is an external store, not React state: reading it in an effect
 * would render twice, and reading it while rendering would disagree with the
 * server. useSyncExternalStore is the thing that handles both — the server and
 * the first client render both say "pairs", then it settles on what's stored.
 */
const VIEW_KEY = 'night-seder:tonight-view';

const viewListeners = new Set<() => void>();

function readView(): View {
  try {
    return window.localStorage.getItem(VIEW_KEY) === 'flat' ? 'flat' : 'pairs';
  } catch {
    // Private browsing, blocked site data. The default view is fine.
    return 'pairs';
  }
}

function serverView(): View {
  return 'pairs';
}

function subscribeToView(listener: () => void) {
  viewListeners.add(listener);
  return () => {
    viewListeners.delete(listener);
  };
}

function writeView(view: View) {
  try {
    window.localStorage.setItem(VIEW_KEY, view);
  } catch {
    // Not worth saying anything about: the view still changes for this visit.
  }
  for (const listener of viewListeners) listener();
}

/**
 * The tap-to-mark list behind Tonight and Daf.
 *
 * Attendance is per person, not per pair: the same person may appear in more
 * than one group, marking him anywhere marks him everywhere, and the footer
 * counts him once.
 *
 * Writes go straight to Supabase from the browser so the tap feels instant.
 * The row changes first; if the write fails it changes back and says so.
 */
export function AttendanceBoard({
  table,
  date,
  groups,
  flatGroup,
  topicGroups = [],
  groupsByPerson = {},
  initialPresent,
  pasteHref,
}: {
  table: AttendanceTable;
  date: string;
  groups: BoardGroup[];
  /** Everyone in one list. Supplying it offers the by-pair / everyone switch. */
  flatGroup?: BoardGroup;
  /** Topic groups to filter by, e.g. Hilchasa. Empty hides the chips. */
  topicGroups?: Group[];
  /** Person id -> the topic groups he is in. */
  groupsByPerson?: Record<string, string[]>;
  initialPresent: string[];
  /** Where "Paste a list" goes, carrying this date and this programme. */
  pasteHref?: string;
}) {
  const toast = useToast();
  const [present, setPresent] = useState<ReadonlySet<string>>(() => new Set(initialPresent));
  const [topic, setTopic] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  /*
   * "Not here yet", held as the men who weren't here at the moment it was
   * switched on rather than as a live condition. Marking somebody then leaves
   * him on screen, turning indigo where he already was, instead of vanishing
   * and sliding every row below him up under your thumb. Switch it off and on
   * to narrow it again.
   */
  const [pending, setPending] = useState<ReadonlySet<string> | null>(null);
  /** Narrow to the men whose birthday falls in this week. */
  const [cakesOnly, setCakesOnly] = useState(false);
  const view = useSyncExternalStore(subscribeToView, readView, serverView);
  const queues = useRef(new Map<string, Promise<unknown>>());
  const router = useRouter();

  /*
   * Holding a name opens his page.
   *
   * Tapping is already spoken for — it is the whole point of this screen —
   * so the way through to a man's details is a press that lasts, or a
   * right-click where there is a mouse. `held` stops the tap that ends the
   * press from also marking him here on the way out.
   */
  const holdTimer = useRef<number | null>(null);
  const held = useRef(false);

  function cancelHold() {
    if (holdTimer.current !== null) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  }

  // Leaving the screen with a finger down should not navigate afterwards.
  useEffect(() => cancelHold, []);

  function openPerson(personId: string) {
    cancelHold();
    held.current = true;
    // A small buzz where the device has one, so a press that worked feels
    // different from one that didn't. Absent on iOS, which is no loss.
    navigator.vibrate?.(10);
    // Where to come back to, so the arrow at the top of his page returns to
    // the night you were taking, on the date you were looking at, rather
    // than dropping you in the People list you were never in.
    const from = `${window.location.pathname}${window.location.search}`;
    router.push(`/more/people/${personId}?from=${encodeURIComponent(from)}`);
  }

  function startHold(personId: string) {
    cancelHold();
    held.current = false;
    holdTimer.current = window.setTimeout(() => openPerson(personId), 500);
  }

  const needle = search.trim().toLowerCase();

  /**
   * A group narrows the room: you are taking Oraysa's attendance, so the
   * footer counts Oraysa. A search only helps you find one man in a long
   * list, so it hides rows without changing what the footer is counting.
   */
  const inTopic = (person: BoardPerson) =>
    !topic || (groupsByPerson[person.id] ?? []).includes(topic);
  const matchesSearch = (person: BoardPerson) =>
    !needle || person.name.toLowerCase().includes(needle);
  const hasCake = (person: BoardPerson) =>
    person.birthday ? isBirthdayWeek(person.birthday, date) : false;

  const base = flatGroup && view === 'flat' ? [flatGroup] : groups;

  /*
   * A pair whose men are all filtered out drops away rather than sitting there
   * empty. Within a pair, a search matches the pair rather than the man: find
   * one of them and his chavrusa comes up beside him, so both get ticked
   * without searching twice. Anywhere else — "Not paired", "Everyone" — a
   * search has to filter people, or finding one man would list all of them.
   */
  const shown = base
    .map((group) => {
      const scoped = group.people.filter(
        (person) =>
          inTopic(person) &&
          (!pending || pending.has(person.id)) &&
          (!cakesOnly || hasCake(person)),
      );
      if (!needle) return { ...group, people: scoped };
      if (group.isPair) {
        return { ...group, people: scoped.some(matchesSearch) ? scoped : [] };
      }
      return { ...group, people: scoped.filter(matchesSearch) };
    })
    .filter((group) => group.people.length > 0);

  const scope = new Set(
    base.flatMap((group) => group.people.filter(inTopic).map((person) => person.id)),
  );
  const hereCount = [...scope].filter((id) => present.has(id)).length;

  /*
   * Counted before the filter is applied, so the chip does not renumber
   * itself the moment you tap it. A man in two pairs is one birthday.
   */
  const cakeCount = new Set(
    base.flatMap((group) =>
      group.people.filter((person) => inTopic(person) && hasCake(person)).map((p) => p.id),
    ),
  ).size;

  /** How many of the men it is showing are still not marked. */
  const stillMissing = pending ? [...pending].filter((id) => !present.has(id)).length : 0;

  function togglePending() {
    setPending(pending ? null : new Set([...scope].filter((id) => !present.has(id))));
  }

  // Not worth a search box over a handful of names.
  const showSearch =
    new Set(base.flatMap((group) => group.people.map((person) => person.id))).size > 8;

  function apply(personId: string, shouldBePresent: boolean) {
    setPresent((current) => {
      const next = new Set(current);
      if (shouldBePresent) next.add(personId);
      else next.delete(personId);
      return next;
    });
  }

  function setPresence(personId: string, shouldBePresent: boolean) {
    const wasPresent = present.has(personId);
    if (wasPresent === shouldBePresent) return;
    apply(personId, shouldBePresent);

    const write = async () => {
      const supabase = supabaseBrowser();
      if (shouldBePresent) {
        const { error } = await supabase.from(table).insert({ date, person_id: personId });
        // 23505 is the unique violation: the row is already there, which is
        // exactly the state we were asking for.
        if (error && error.code !== '23505') throw new Error(error.message);
      } else {
        const { error } = await supabase
          .from(table)
          .delete()
          .eq('date', date)
          .eq('person_id', personId);
        if (error) throw new Error(error.message);
      }
    };

    // One write at a time per person, so fast double taps land in order.
    const queued = (queues.current.get(personId) ?? Promise.resolve()).then(write).catch(() => {
      apply(personId, wasPresent);
      toast("Couldn't save. Check your connection.");
    });
    queues.current.set(personId, queued);
  }

  /** Mark everyone in a pair at once, or clear them if they are all already here. */
  function toggleGroup(group: BoardGroup) {
    const ids = group.people.map((person) => person.id);
    const allPresent = ids.every((id) => present.has(id));
    for (const id of ids) setPresence(id, !allPresent);
  }

  return (
    <>
      {flatGroup ? (
        <div className="flex gap-2 px-4 pt-4">
          {(
            [
              ['pairs', 'By pair'],
              ['flat', 'Everyone'],
            ] as [View, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => writeView(value)}
              aria-pressed={view === value}
              className={`min-h-[2.25rem] rounded-full px-3 text-[15px] ${
                view === value ? 'bg-accent text-on-accent' : 'bg-surface text-ink-secondary'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}

      <div className="flex gap-2 px-4 pt-3">
        <button
          type="button"
          onClick={togglePending}
          aria-pressed={pending !== null}
          className={`min-h-[2.25rem] rounded-full px-3 text-[15px] ${
            pending !== null ? 'bg-accent text-on-accent' : 'bg-surface text-ink-secondary'
          }`}
        >
          {pending !== null ? `Not here yet · ${stillMissing}` : 'Not here yet'}
        </button>

        {pasteHref ? (
          <Link
            href={pasteHref}
            className="flex min-h-[2.25rem] shrink-0 items-center rounded-full bg-surface px-3 text-[15px] text-ink-secondary"
          >
            Paste a list
          </Link>
        ) : null}

        {/* Hidden rather than disabled on a week with no birthdays: a chip
            that is always there and nearly always empty stops being read. */}
        {cakeCount > 0 ? (
          <button
            type="button"
            onClick={() => setCakesOnly(!cakesOnly)}
            aria-pressed={cakesOnly}
            className={`min-h-[2.25rem] shrink-0 rounded-full px-3 text-[15px] ${
              cakesOnly ? 'bg-accent text-on-accent' : 'bg-surface text-ink-secondary'
            }`}
          >
            🎂 Birthdays · {cakeCount}
          </button>
        ) : null}
      </div>

      {topicGroups.length > 0 ? (
        <div className="flex gap-2 overflow-x-auto px-4 pt-3">
          {topicGroups.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setTopic(topic === option.id ? null : option.id)}
              aria-pressed={topic === option.id}
              className={`min-h-[2.25rem] shrink-0 rounded-full px-3 text-[15px] ${
                topic === option.id ? 'bg-accent text-on-accent' : 'bg-surface text-ink-secondary'
              }`}
            >
              {option.name}
            </button>
          ))}
        </div>
      ) : null}

      {showSearch ? (
        <div className="px-4 pt-3">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Find a name"
            aria-label="Find a name"
            className="w-full rounded-lg border border-hairline bg-surface px-3 py-2.5 text-[16px]"
          />
        </div>
      ) : null}

      <div className="pb-14">
        {shown.length === 0 ? (
          <p className="px-5 pt-6 text-[15px] text-ink-secondary">
            {cakesOnly
              ? needle
                ? `Nobody with a birthday this week matching “${search.trim()}”.`
                : 'Nobody with a birthday this week is in that group.'
              : needle
                ? `Nobody matching “${search.trim()}”.`
                : pending
                  ? 'Everybody is here.'
                  : 'Nobody here is in that group.'}
          </p>
        ) : null}
        {shown.map((group) => {
          const allHere =
            group.people.length > 0 && group.people.every((person) => present.has(person.id));

          return (
            <section key={group.key} className="px-4">
              {group.title ? (
                <div className="flex items-center gap-2 px-1 pt-5 pb-2">
                  <h2 className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink-secondary">
                    {group.title}
                  </h2>
                  {group.isPair && group.people.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => toggleGroup(group)}
                      className="shrink-0 text-[13px] text-accent"
                    >
                      {allHere ? 'Clear' : group.people.length > 2 ? 'Mark all' : 'Mark both'}
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="pt-4" />
              )}

              <div className="divide-hairline overflow-hidden rounded-xl bg-surface">
                {group.people.map((person) => {
                  const isPresent = present.has(person.id);
                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => {
                        // The press already did something. Let go without
                        // also marking him here.
                        if (held.current) {
                          held.current = false;
                          return;
                        }
                        setPresence(person.id, !isPresent);
                      }}
                      onPointerDown={(event) => {
                        // Cleared on every press, including a mouse one: a
                        // right-click sets it and no click ever comes to
                        // clear it, which would swallow the next real tap.
                        held.current = false;
                        if (event.pointerType !== 'mouse') startHold(person.id);
                      }}
                      onPointerUp={cancelHold}
                      onPointerLeave={cancelHold}
                      onPointerCancel={cancelHold}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        openPerson(person.id);
                      }}
                      aria-pressed={isPresent}
                      // select-none and the callout rule stop iOS answering a
                      // long press with a magnifier and a Copy menu.
                      className={`flex min-h-[3.25rem] w-full select-none items-center gap-3 px-4 py-2 text-left text-[17px] [-webkit-touch-callout:none] ${
                        isPresent
                          ? 'bg-accent text-on-accent'
                          : 'bg-surface text-ink active:bg-surface-pressed'
                      }`}
                    >
                      <span className="min-w-0 flex-1 truncate">
                        {person.name}
                        {person.birthday && isBirthdayOn(person.birthday, date) ? (
                          // The cake alone is a whole week. This is the day
                          // itself, which is the day to say something.
                          <span
                            className={`block text-[13px] font-medium ${
                              isPresent ? 'text-on-accent/80' : 'text-ink-secondary'
                            }`}
                          >
                            Birthday today
                          </span>
                        ) : null}
                      </span>
                      {person.birthday && isBirthdayWeek(person.birthday, date) ? (
                        // Outside the truncating span: on a long name the cake
                        // is the part you would lose, and it is the point.
                        <span
                          role="img"
                          // On the day itself the line under his name already
                          // says so; the cake would only say it twice.
                          aria-label={
                            isBirthdayOn(person.birthday, date) ? '' : 'Birthday this week'
                          }
                          title={
                            isBirthdayOn(person.birthday, date)
                              ? 'Birthday today'
                              : 'Birthday this week'
                          }
                          className="shrink-0 text-[17px]"
                        >
                          🎂
                        </span>
                      ) : null}
                      <span
                        className={`shrink-0 text-[13px] ${
                          isPresent ? 'text-on-accent/70' : 'text-ink-tertiary'
                        }`}
                      >
                        {person.role === 'yeshiva' ? 'Y' : 'W'}
                      </span>
                      <span aria-hidden className="w-4 shrink-0 text-center text-[17px]">
                        {isPresent ? '✓' : ''}
                      </span>
                    </button>
                  );
                })}
                {group.people.length === 0 ? (
                  <p className="px-4 py-3 text-[15px] text-ink-secondary">Nobody here.</p>
                ) : null}
              </div>
            </section>
          );
        })}
        {/* Nobody discovers a press that lasts on their own. */}
        {shown.length > 0 ? (
          <p className="px-5 pt-4 text-[13px] text-ink-tertiary">
            Tap a name to mark him here. Hold it — or right-click — to open his page.
          </p>
        ) : null}
      </div>

      <div className="fixed inset-x-0 bottom-[calc(3.25rem+env(safe-area-inset-bottom))] z-20 border-t border-hairline bg-canvas/95 backdrop-blur">
        <p className="mx-auto w-full max-w-[480px] px-4 py-3 text-[15px] font-medium">
          {hereCount} of {scope.size} here
        </p>
      </div>
    </>
  );
}
