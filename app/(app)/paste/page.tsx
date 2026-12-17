import { PasteAttendance } from '@/components/paste-attendance';
import { ScreenHeader } from '@/components/ui';
import { formatShortDate, isCalendarDate, today, withinWindow } from '@/lib/dates';
import { getAttendanceOn, getPeople } from '@/lib/queries';
import { MORNING_PROGRAMS, morningProgram } from '@/lib/types';
import type { AttendanceTable, Person } from '@/lib/types';

function param(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

/**
 * Which list is being marked, and where the screen goes back to.
 *
 * Night is the default because it is the one with fifty men on it and the one
 * somebody is most likely to be handed a list for.
 */
function list(event: string | undefined, date: string): {
  table: AttendanceTable;
  flag: 'in_night_seder' | 'in_daf' | 'in_shachris' | 'in_misc';
  label: string;
  backHref: string;
} {
  if (event && MORNING_PROGRAMS.some((program) => program.value === event)) {
    const program = morningProgram(event);
    return {
      table: program.table,
      flag: program.flag,
      label: program.label,
      backHref: `/morning?event=${program.value}&date=${date}`,
    };
  }
  return {
    table: 'night_attendance',
    flag: 'in_night_seder',
    label: 'Tonight',
    backHref: `/?date=${date}`,
  };
}

export default async function PasteAttendancePage(props: PageProps<'/paste'>) {
  const searchParams = await props.searchParams;
  const dateParam = param(searchParams.date);
  const date = isCalendarDate(dateParam) ? dateParam : today();
  const { table, flag, label, backHref } = list(param(searchParams.event), date);

  const [people, attendance] = await Promise.all([getPeople(), getAttendanceOn(table, date)]);

  // The same men the board itself is showing, filtered the same way: a list
  // must not be able to mark somebody the board would not let you tap.
  const eligible = people.filter(
    (person: Person) =>
      person.active && person[flag] && withinWindow(date, person.start_date, person.end_date),
  );

  return (
    <>
      <ScreenHeader
        title="Paste who was here"
        subtitle={`${label} · ${formatShortDate(date)}`}
        back={{ href: backHref, label }}
      />

      <div className="mx-auto w-full max-w-[480px] pb-tabbar">
        <PasteAttendance
          table={table}
          date={date}
          people={eligible.map((person) => ({ id: person.id, name: person.name }))}
          present={attendance.map((row) => row.person_id)}
          backHref={backHref}
          label={label}
        />
      </div>
    </>
  );
}
