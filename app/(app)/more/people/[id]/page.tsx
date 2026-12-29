import Link from 'next/link';
import { notFound } from 'next/navigation';

import { snoozeForDays } from '@/app/actions/contact';
import { deletePerson, setPersonActive, setTrackContact } from '@/app/actions/people';
import { ContactLog, SnoozeButtons } from '@/components/contact-log';
import { PersonFiles, PersonPhoto } from '@/components/person-uploads';
import { Chip, Group, LinkRow, Row, ScreenHeader } from '@/components/ui';
import {
  attendanceByPerson,
  heldDates,
  heldDatesInRange,
  missedStreak,
  personStats,
  type PersonWindow,
} from '@/lib/attendance';
import { ageOn, formatCompactDate, formatShortDate, minDate, today } from '@/lib/dates';
import { summarise } from '@/lib/donations';
import { maritalLabel, paymentMethodLabel } from '@/lib/types';
import { formatCents } from '@/lib/money';
import {
  getAllAttendance,
  getCorrespondence,
  getCurrentZman,
  getDonations,
  getDonorForPerson,
  getGroupMembership,
  getGroups,
  getPairs,
  getPeople,
  getPerson,
  getPersonFiles,
  getSettings,
  signedUrl,
} from '@/lib/queries';

/** What the screens an attendance board lives on are called. */
const BOARDS: Record<string, string> = { '/': 'Tonight', '/morning': 'Morning' };

/**
 * Where the back arrow goes.
 *
 * Holding a name on Tonight opens this page, and the way back has to be the
 * screen you came from. Only an in-app path is accepted — never an absolute
 * or protocol-relative URL — so the parameter cannot be used to point the
 * arrow off the site.
 */
function backTo(from: string | string[] | undefined): { href: string; label: string } {
  const value = typeof from === 'string' ? from : null;
  if (!value || !value.startsWith('/') || value.startsWith('//')) {
    return { href: '/more/people', label: 'People' };
  }
  const label = BOARDS[value.split('?')[0]];
  return label ? { href: value, label } : { href: '/more/people', label: 'People' };
}

export default async function PersonPage(props: PageProps<'/more/people/[id]'>) {
  const { id } = await props.params;
  const now = today();

  const [
    person,
    settings,
    zman,
    nightAttendance,
    dafAttendance,
    shachrisAttendance,
    miscAttendance,
    entries,
    groups,
    membership,
    people,
    files,
    donor,
  ] =
    await Promise.all([
      getPerson(id),
      getSettings(),
      getCurrentZman(),
      getAllAttendance('night_attendance'),
      getAllAttendance('daf_attendance'),
      getAllAttendance('shachris_attendance'),
      getAllAttendance('misc_attendance'),
      getCorrespondence(id),
      getGroups(),
      getGroupMembership(),
      getPeople(),
      getPersonFiles(id),
      getDonorForPerson(id),
    ]);
  if (!person) notFound();

  // Read only once there is a donor record to read it for, so the men who
  // have never given cost nothing.
  const donations = donor ? await getDonations(donor.id) : [];
  const given = summarise(donations);

  // Signed here rather than in the component: the links expire, so they are
  // made fresh each time the page is rendered.
  const [photoUrl, fileUrls] = await Promise.all([
    person.photo_path ? signedUrl(person.photo_path) : Promise.resolve(null),
    Promise.all(files.map((file) => signedUrl(file.path))),
  ]);

  // Who he learns with this zman. The pair is the unit, so a pair of three
  // shows both of the others.
  const pairs = zman ? await getPairs(zman.id) : [];
  const myPair = pairs.find((pair) => pair.members.some((member) => member.person_id === id));
  const chavrusas = (myPair?.members ?? [])
    .filter((member) => member.person_id !== id)
    .map((member) => people.find((p) => p.id === member.person_id))
    .filter((p) => p !== undefined);

  const memberOf = new Set(membership.get(id) ?? []);
  const myGroups = groups.filter((group) => memberOf.has(group.id));

  const window: PersonWindow = {
    id: person.id,
    start_date: person.start_date,
    end_date: person.end_date,
  };

  const nightByPerson = attendanceByPerson(nightAttendance).get(id);
  const dafByPerson = attendanceByPerson(dafAttendance).get(id);
  const shachrisByPerson = attendanceByPerson(shachrisAttendance).get(id);
  // Misc is counted, not scored: nobody is expected, so there is no out-of.
  const miscTimes = attendanceByPerson(miscAttendance).get(id)?.size ?? 0;

  const nightHeldAll = heldDates(nightAttendance);
  const dafHeldAll = heldDates(dafAttendance);
  const shachrisHeldAll = heldDates(shachrisAttendance);

  const zmanStats = zman
    ? personStats(
        window,
        heldDatesInRange(nightAttendance, zman.start_date, minDate(zman.end_date, now)),
        nightByPerson,
      )
    : null;
  const allTime = personStats(window, nightHeldAll, nightByPerson);
  const dafStats = personStats(window, dafHeldAll, dafByPerson);
  const shachrisStats = personStats(window, shachrisHeldAll, shachrisByPerson);

  const nightStreak = missedStreak(window, nightHeldAll, nightByPerson);
  const dafStreak = missedStreak(window, dafHeldAll, dafByPerson);
  const shachrisStreak = missedStreak(window, shachrisHeldAll, shachrisByPerson);

  const recent = [
    ...[...(nightByPerson ?? [])].map((date) => ({ date, program: 'Night' })),
    ...[...(dafByPerson ?? [])].map((date) => ({ date, program: 'Daf' })),
    ...[...(shachrisByPerson ?? [])].map((date) => ({ date, program: 'Shachris' })),
    ...[...(attendanceByPerson(miscAttendance).get(id) ?? [])].map((date) => ({
      date,
      program: 'Misc',
    })),
  ]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, 20);

  const hasHistory =
    miscTimes > 0 ||
    (nightByPerson?.size ?? 0) > 0 ||
    (dafByPerson?.size ?? 0) > 0 ||
    (shachrisByPerson?.size ?? 0) > 0 ||
    entries.length > 0;

  return (
    <>
      <ScreenHeader
        title={person.name}
        subtitle={[
          person.role === 'yeshiva' ? 'Yeshiva' : 'Working',
          person.active ? null : 'inactive',
        ]
          .filter(Boolean)
          .join(' · ')}
        back={backTo((await props.searchParams).from)}
        action={
          <Link href={`/more/people/${id}/edit`} className="text-[17px] text-accent">
            Edit
          </Link>
        }
      />

      <div className="mx-auto w-full max-w-[480px] pb-tabbar">
        <Group title="Attendance">
          {zman && zmanStats ? (
            <Row>
              <span className="flex-1 text-[15px]">{zman.name}</span>
              <span className="text-[15px] tabular-nums text-ink-secondary">
                {zmanStats.attended}/{zmanStats.expected} · {zmanStats.percent}%
              </span>
            </Row>
          ) : null}
          <Row>
            <span className="flex-1 text-[15px]">Night seder, all time</span>
            <span className="text-[15px] tabular-nums text-ink-secondary">
              {allTime.attended}/{allTime.expected} · {allTime.percent}%
            </span>
          </Row>
          <Row>
            <span className="flex-1 text-[15px]">Daf</span>
            <span className="text-[15px] tabular-nums text-ink-secondary">
              {dafStats.attended}/{dafStats.expected} · {dafStats.percent}%
            </span>
          </Row>
          <Row>
            <span className="flex-1 text-[15px]">Shachris</span>
            <span className="text-[15px] tabular-nums text-ink-secondary">
              {shachrisStats.attended}/{shachrisStats.expected} · {shachrisStats.percent}%
            </span>
          </Row>
          {person.in_misc || miscTimes > 0 ? (
            <Row>
              <span className="flex-1 text-[15px]">Misc</span>
              <span className="text-[15px] tabular-nums text-ink-secondary">
                {miscTimes === 1 ? 'Came once' : `Came ${miscTimes} times`}
              </span>
            </Row>
          ) : null}
          {zman && person.in_night_seder ? (
            <Row>
              <span className="flex-1 text-[15px]">Chavrusa</span>
              {chavrusas.length === 0 ? (
                <Link href={`/more/zmanim/${zman.id}`} className="text-[15px] text-accent">
                  Not paired
                </Link>
              ) : (
                <span className="max-w-[60%] text-right text-[15px]">
                  {chavrusas.map((chavrusa, index) => (
                    <span key={chavrusa.id}>
                      {index > 0 ? ', ' : ''}
                      <Link href={`/more/people/${chavrusa.id}`} className="text-accent">
                        {chavrusa.name}
                      </Link>
                    </span>
                  ))}
                </span>
              )}
            </Row>
          ) : null}
          {person.gets_paid ? (
            <Row>
              <span className="flex-1 text-[15px]">Gets paid</span>
              <Link href="/more/payments" className="text-[15px] text-accent">
                {person.monthly_amount_cents != null
                  ? `${formatCents(person.monthly_amount_cents)} a month`
                  : 'No usual amount'}
                {person.usual_payment_method
                  ? ` · ${paymentMethodLabel(person.usual_payment_method)}`
                  : ''}
              </Link>
            </Row>
          ) : null}
          {person.payment_note ? (
            <Row>
              <span className="flex-1 text-[15px]">When paying</span>
              <span className="text-[15px] text-ink-secondary">{person.payment_note}</span>
            </Row>
          ) : null}
          {!person.gets_paid && person.paid_until ? (
            <Row>
              <span className="flex-1 text-[15px]">Paid until</span>
              <span className="text-[15px] text-ink-secondary">
                {formatShortDate(person.paid_until)}
              </span>
            </Row>
          ) : null}
          {myGroups.length > 0 ? (
            <Row>
              <span className="flex-1 text-[15px]">Groups</span>
              <span className="text-[15px] text-ink-secondary">
                {myGroups.map((group) => group.name).join(', ')}
              </span>
            </Row>
          ) : null}
          <Row>
            <span className="flex-1 text-[15px]">Member since</span>
            <span className="text-[15px] text-ink-secondary">
              {formatShortDate(person.start_date)}
              {person.end_date ? ` – ${formatShortDate(person.end_date)}` : ''}
            </span>
          </Row>
        </Group>

        <Group title="Shidduch">
          <PersonPhoto personId={id} url={photoUrl} name={person.name} />
          <Row>
            <span className="flex-1 text-[15px]">Status</span>
            <span className="text-[15px] text-ink-secondary">
              {person.marital_status ? maritalLabel(person.marital_status) : 'Not said'}
            </span>
          </Row>
          <Row>
            <span className="flex-1 text-[15px]">Age</span>
            <span className="text-[15px] text-ink-secondary">
              {person.birthday
                ? `${ageOn(person.birthday, now)} · ${formatShortDate(person.birthday)}`
                : 'No birthday'}
            </span>
          </Row>
          {person.job ? (
            <Row>
              <span className="flex-1 text-[15px]">Job</span>
              <span className="max-w-[60%] text-right text-[15px] text-ink-secondary">
                {person.job}
              </span>
            </Row>
          ) : null}
          {person.rebbe ? (
            <Row>
              <span className="flex-1 text-[15px]">Rebbe</span>
              <span className="max-w-[60%] text-right text-[15px] text-ink-secondary">
                {person.rebbe}
              </span>
            </Row>
          ) : null}
          {person.looking_for ? (
            <Row>
              <div className="flex-1">
                <span className="block text-[15px]">Looking for</span>
                <p className="mt-1 text-[15px] whitespace-pre-wrap text-ink-secondary">
                  {person.looking_for}
                </p>
              </div>
            </Row>
          ) : null}
          <PersonFiles
            personId={id}
            files={files.map((file, index) => ({
              id: file.id,
              name: file.name,
              created_at: file.created_at,
              size_bytes: file.size_bytes,
              url: fileUrls[index],
            }))}
          />
        </Group>

        <Group title="Contact">
          {person.phone ? (
            <Row>
              <span className="flex-1 text-[15px]">Phone</span>
              <a href={`tel:${person.phone}`} className="text-[15px] text-accent">
                {person.phone}
              </a>
            </Row>
          ) : null}
          {person.address ? (
            <Row>
              <span className="flex-1 text-[15px]">Address</span>
              <span className="max-w-[60%] text-right text-[15px] whitespace-pre-wrap text-ink-secondary">
                {person.address}
              </span>
            </Row>
          ) : null}
          {person.email ? (
            <Row>
              <span className="flex-1 text-[15px]">Email</span>
              <a
                href={`mailto:${person.email}`}
                className="truncate text-[15px] text-accent"
              >
                {person.email}
              </a>
            </Row>
          ) : null}
          <Row>
            <span className="flex-1 text-[15px]">Last contact</span>
            <span className="text-[15px] text-ink-secondary">
              {entries[0] ? formatShortDate(entries[0].date) : 'Never'}
            </span>
          </Row>
          <Row>
            <span className="flex-1 text-[15px]">Missed streak</span>
            <div className="flex gap-1.5">
              {person.in_night_seder ? (
                <Chip tone={nightStreak >= settings.night_absence_threshold ? 'accent' : 'plain'}>
                  {nightStreak} nights
                </Chip>
              ) : null}
              {person.in_daf ? (
                <Chip tone={dafStreak >= settings.daf_absence_threshold ? 'accent' : 'plain'}>
                  {dafStreak} Daf
                </Chip>
              ) : null}
              {person.in_shachris ? (
                <Chip
                  tone={shachrisStreak >= settings.shachris_absence_threshold ? 'accent' : 'plain'}
                >
                  {shachrisStreak} Shachris
                </Chip>
              ) : null}
            </div>
          </Row>
          <Row>
            <div className="flex-1">
              {person.snoozed_until ? (
                <span className="text-[15px] text-ink-secondary">
                  Snoozed until {formatShortDate(person.snoozed_until)}
                </span>
              ) : (
                <span className="text-[15px]">Snooze</span>
              )}
            </div>
            <SnoozeButtons
              personId={person.id}
              snoozedUntil={person.snoozed_until}
              onSnooze={snoozeForDays}
            />
          </Row>
          <Row>
            <span className="flex-1 text-[15px]">
              {person.track_contact ? 'Shown on Contact' : 'Hidden from Contact'}
            </span>
            <form action={setTrackContact.bind(null, id, !person.track_contact)}>
              <button type="submit" className="min-h-[2.75rem] px-2 text-[15px] text-accent">
                {person.track_contact ? 'Hide' : 'Show'}
              </button>
            </form>
          </Row>
        </Group>

        {donor ? (
          <Group title="Given">
            <LinkRow
              href={`/more/donors/${donor.id}`}
              detail={
                given.count === 0
                  ? 'nothing yet'
                  : `${formatCents(given.cents)} · ${given.count} ${given.count === 1 ? 'gift' : 'gifts'}`
              }
            >
              Donations
            </LinkRow>
          </Group>
        ) : null}

        <ContactLog personId={person.id} entries={entries} />

        <Group title="Last 20 sessions">
          {recent.length === 0 ? (
            <p className="px-4 py-3 text-[15px] text-ink-secondary">Nothing recorded yet.</p>
          ) : (
            recent.map((item) => (
              <Row key={`${item.program}-${item.date}`}>
                <span className="flex-1 text-[15px]">{formatCompactDate(item.date)}</span>
                <span className="text-[13px] text-ink-secondary">{item.program}</span>
              </Row>
            ))
          )}
        </Group>

        {person.notes ? (
          <Group title="Notes">
            <Row>
              <p className="text-[15px] whitespace-pre-wrap">{person.notes}</p>
            </Row>
          </Group>
        ) : null}

        <Group
          title="Membership"
          footer={
            hasHistory
              ? 'He has history, so he can only be made inactive, never deleted.'
              : undefined
          }
        >
          <form action={setPersonActive.bind(null, id, !person.active)}>
            <button
              type="submit"
              className="flex min-h-[2.75rem] w-full items-center px-4 py-2.5 text-left text-[17px] text-accent active:bg-surface-pressed"
            >
              {person.active ? 'Make inactive' : 'Reactivate'}
            </button>
          </form>

          {!hasHistory ? (
            <form action={deletePerson.bind(null, id)}>
              <button
                type="submit"
                className="flex min-h-[2.75rem] w-full items-center px-4 py-2.5 text-left text-[17px] text-danger active:bg-surface-pressed"
              >
                Delete
              </button>
            </form>
          ) : null}
        </Group>
      </div>
    </>
  );
}
