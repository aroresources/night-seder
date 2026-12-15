'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { searchDonors } from '@/lib/donations';
import type { DonorDetails } from '@/lib/donations';

/** How many to put on screen at once. Beyond this, type another letter. */
const SHOWN = 30;

/**
 * Choosing a donor by typing his name.
 *
 * This was a `<select>`, which on a phone means scrolling two hundred and
 * thirty-nine men to reach Zuravin. The whole list still comes down with the
 * page — it is a few kilobytes and filtering in the browser answers on the
 * keystroke — so this is the same data, reached by typing instead.
 *
 * The chosen donor's id rides in a hidden input, so the form around it still
 * submits as an ordinary form. Hidden inputs are exempt from the browser's
 * own `required` checking, so the form validates this field itself.
 */
export function DonorPicker({
  donors,
  value,
  onChange,
  inputRef,
  label,
  name = 'donor_id',
}: {
  /** Already filtered to whoever may be chosen, and in the order to show them. */
  donors: DonorDetails[];
  /** The chosen donor's id, or '' for nobody yet. */
  value: string;
  onChange: (id: string) => void;
  /** So the form can put the cursor back here after saving. */
  inputRef?: React.RefObject<HTMLInputElement | null>;
  /** Names the box for a screen reader, since the list cannot sit in a label. */
  label: string;
  name?: string;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const listId = useId();
  const optionId = (index: number) => `${listId}-${index}`;
  const listRef = useRef<HTMLUListElement>(null);

  const chosen = useMemo(
    () => donors.find((donor) => donor.id === value) ?? null,
    [donors, value],
  );

  const found = useMemo(() => searchDonors(donors, query), [donors, query]);
  const shown = found.slice(0, SHOWN);

  // A highlight moved by the keyboard has to be visible to be any use.
  useEffect(() => {
    if (!open) return;
    const row = listRef.current?.children[highlight];
    row?.scrollIntoView({ block: 'nearest' });
  }, [highlight, open]);

  function choose(donor: DonorDetails) {
    onChange(donor.id);
    setQuery('');
    setOpen(false);
  }

  function keyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) setOpen(true);
      else setHighlight((current) => Math.min(current + 1, shown.length - 1));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlight((current) => Math.max(current - 1, 0));
      return;
    }
    if (event.key === 'Enter') {
      // Enter while the list is open picks a man. It must not also submit
      // the form, or the first gift would save with whatever was half typed.
      if (open && shown[highlight]) {
        event.preventDefault();
        choose(shown[highlight]);
      }
      return;
    }
    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        setQuery('');
        setOpen(false);
      }
      return;
    }
    if (event.key === 'Tab') setOpen(false);
  }

  return (
    <div
      className="relative"
      onBlur={(event) => {
        // Only close when focus has left the picker altogether, or clicking
        // a name in the list would close it before the click landed.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setQuery('');
          setOpen(false);
        }
      }}
    >
      <input type="hidden" name={name} value={value} />

      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && shown[highlight] ? optionId(highlight) : undefined}
          autoComplete="off"
          value={open ? query : chosen?.name ?? ''}
          placeholder={chosen ? chosen.name : 'Type a name'}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            // Back to the top: the old highlight pointed into a list that
            // this keystroke has just replaced.
            setHighlight(0);
            setOpen(true);
          }}
          onKeyDown={keyDown}
          className="w-full rounded-lg border border-hairline bg-canvas px-3 py-2.5 pr-9 text-[16px] text-ink placeholder:text-ink-tertiary"
        />

        {chosen && !open ? (
          <button
            type="button"
            aria-label={`Clear ${chosen.name}`}
            onClick={() => {
              onChange('');
              setQuery('');
            }}
            className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-[17px] text-ink-tertiary"
          >
            &times;
          </button>
        ) : null}
      </div>

      {open ? (
        <div className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-lg border border-hairline bg-surface shadow-lg">
          {shown.length === 0 ? (
            <p className="px-3 py-2.5 text-[15px] text-ink-secondary">
              Nobody matches. Add him on the Donors screen.
            </p>
          ) : (
            <ul ref={listRef} id={listId} role="listbox" className="max-h-64 overflow-y-auto">
              {shown.map((donor, index) => (
                <li key={donor.id} role="none">
                  <button
                    type="button"
                    id={optionId(index)}
                    role="option"
                    aria-selected={donor.id === value}
                    // Keep the cursor in the box, so the list cannot close
                    // underneath the finger that is tapping it.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(donor)}
                    onMouseEnter={() => setHighlight(index)}
                    className={`block min-h-[2.75rem] w-full px-3 py-2 text-left ${
                      index === highlight ? 'bg-surface-pressed' : ''
                    }`}
                  >
                    {/* The address goes underneath rather than alongside: on a
                        phone a shared row truncates the name, which is the
                        part being chosen. */}
                    <span className="block truncate text-[17px]">{donor.name}</span>
                    {donor.email ? (
                      <span className="block truncate text-[13px] text-ink-tertiary">
                        {donor.email}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {found.length > shown.length ? (
            <p className="border-t border-hairline px-3 py-2 text-[13px] text-ink-tertiary">
              {found.length - shown.length} more — keep typing to narrow it.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
