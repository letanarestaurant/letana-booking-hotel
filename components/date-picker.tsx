"use client";

import {
  type KeyboardEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  dateValue,
  dayInMilliseconds,
  shiftCalendarMonth,
} from "@/lib/calendar-dates";
import styles from "./date-picker.module.css";

type DatePickerProps = {
  label: string;
  name: string;
  value: string;
  onChange: (date: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  isDateUnavailable?: (date: string) => boolean;
  marker?: { label: string; dates: readonly string[] };
};

const thaiDate = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
  dateStyle: "long",
  timeZone: "UTC",
});
const thaiMonth = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const weekdays = [
  ["อา", "อาทิตย์"],
  ["จ", "จันทร์"],
  ["อ", "อังคาร"],
  ["พ", "พุธ"],
  ["พฤ", "พฤหัสบดี"],
  ["ศ", "ศุกร์"],
  ["ส", "เสาร์"],
];
const daySteps: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

function monthStart(value: number) {
  const date = new Date(value);
  date.setUTCDate(1);
  return date.getTime();
}

function positionCalendar(
  dialog: HTMLDialogElement,
  button: HTMLButtonElement,
) {
  const gutter = 12;
  const gap = 8;
  const anchor = button.getBoundingClientRect();
  const { width, height } = dialog.getBoundingClientRect();
  const below = anchor.bottom + gap;
  const above = anchor.top - gap - height;
  const bottomLimit = Math.max(gutter, window.innerHeight - height - gutter);
  const leftLimit = Math.max(gutter, window.innerWidth - width - gutter);
  const top =
    below <= bottomLimit ? below : above >= gutter ? above : bottomLimit;

  dialog.style.left = `${Math.min(Math.max(gutter, anchor.left), leftLimit)}px`;
  dialog.style.top = `${top}px`;
}

export function DatePicker({
  label,
  name,
  value,
  onChange,
  min,
  max,
  disabled,
  isDateUnavailable,
  marker,
}: DatePickerProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const calendar = useRef<HTMLDialogElement>(null);
  const cursorButton = useRef<HTMLButtonElement>(null);
  const focusDay = useRef(false);
  const [cursor, setCursor] = useState<number | null>(null);
  const open = cursor !== null;
  const minValue = dateValue(min ?? "");
  const maxValue = dateValue(max ?? "");
  const lower = Number.isFinite(minValue) ? minValue : dateValue("0001-01-01");
  const upper = Number.isFinite(maxValue) ? maxValue : dateValue("9999-12-31");
  const selected = dateValue(value);

  useLayoutEffect(() => {
    const dialog = calendar.current;
    const button = trigger.current;
    if (!open || !dialog || !button) return;

    if (!dialog.open) dialog.showModal();
    const place = () => positionCalendar(dialog, button);
    place();
    const observer = new ResizeObserver(place);
    observer.observe(dialog);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (cursor !== null && focusDay.current) {
      cursorButton.current?.focus();
      focusDay.current = false;
    }
  }, [cursor]);

  function openCalendar() {
    const today = new Date().setUTCHours(0, 0, 0, 0);
    focusDay.current = true;
    setCursor(
      Math.min(
        upper,
        Math.max(lower, Number.isFinite(selected) ? selected : today),
      ),
    );
  }

  function canShowMonth(day: number) {
    const month = monthStart(day);
    return month <= upper && shiftCalendarMonth(month, 1) > lower;
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, day: number) {
    const weekday = new Date(day).getUTCDay();
    let target = day;
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowRight":
      case "ArrowUp":
      case "ArrowDown":
        target += daySteps[event.key] * dayInMilliseconds;
        break;
      case "Home":
        target -= weekday * dayInMilliseconds;
        break;
      case "End":
        target += (6 - weekday) * dayInMilliseconds;
        break;
      case "PageUp":
      case "PageDown":
        target = shiftCalendarMonth(
          day,
          (event.key === "PageUp" ? -1 : 1) * (event.shiftKey ? 12 : 1),
        );
        break;
      default:
        return;
    }
    event.preventDefault();
    if (target !== cursor && canShowMonth(target)) {
      focusDay.current = true;
      setCursor(target);
    }
  }

  const month = monthStart(cursor ?? 0);
  const firstWeekday = new Date(month).getUTCDay();
  const followingMonth = shiftCalendarMonth(month, 1);
  const daysInMonth = (followingMonth - month) / dayInMilliseconds;
  const weekCount = Math.ceil((firstWeekday + daysInMonth) / 7);
  const weeks = Array.from(
    { length: weekCount },
    (_, index) => month + (index * 7 - firstWeekday) * dayInMilliseconds,
  );
  const previous = shiftCalendarMonth(cursor ?? 0, -1);
  const next = shiftCalendarMonth(cursor ?? 0, 1);
  const hasMin = Number.isFinite(minValue);
  const hasMax = Number.isFinite(maxValue);

  return (
    <div className="field">
      <span id={`${id}-label`}>{label}</span>
      <input type="hidden" name={name} value={value} disabled={disabled} />
      <button
        type="button"
        className={styles.trigger}
        ref={trigger}
        disabled={disabled || lower > upper}
        aria-labelledby={`${id}-label ${id}-value`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        onClick={openCalendar}
      >
        <span id={`${id}-value`}>
          {Number.isFinite(selected) ? thaiDate.format(selected) : "เลือกวันที่"}
        </span>
        <span className={styles.calendarIcon} aria-hidden="true" />
      </button>

      <dialog
        id={id}
        ref={calendar}
        className={styles.dialog}
        aria-labelledby={`${id}-label`}
        closedby="any"
        onClose={() => {
          setCursor(null);
          trigger.current?.focus({ preventScroll: true });
        }}
      >
        {open && (
          <>
            <header className={styles.header}>
              <button
                type="button"
                className={styles.control}
                aria-label="เดือนก่อนหน้า"
                aria-disabled={!canShowMonth(previous)}
                onClick={() => {
                  if (canShowMonth(previous)) setCursor(previous);
                }}
              >
                <span className={styles.previousIcon} aria-hidden="true" />
              </button>
              <h2
                id={`${id}-month`}
                className={styles.month}
                aria-live="polite"
              >
                {thaiMonth.format(month)}
              </h2>
              <button
                type="button"
                className={styles.control}
                aria-label="เดือนถัดไป"
                aria-disabled={!canShowMonth(next)}
                onClick={() => {
                  if (canShowMonth(next)) setCursor(next);
                }}
              >
                <span className={styles.nextIcon} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={styles.control}
                aria-label="ปิดปฏิทิน"
                onClick={() => calendar.current?.close()}
              >
                <span className={styles.closeIcon} aria-hidden="true" />
              </button>
            </header>
            <table
              className={styles.grid}
              // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: The calendar is a keyboard-navigable date grid.
              role="grid"
              aria-labelledby={`${id}-month`}
            >
              <thead>
                <tr>
                  {weekdays.map(([short, full]) => (
                    <th scope="col" abbr={full} key={short}>
                      {short}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {weeks.map((week) => (
                  <tr key={week}>
                    {weekdays.map(([short], weekday) => {
                      const date = week + weekday * dayInMilliseconds;
                      if (date < month || date >= followingMonth)
                        return <td key={short} />;

                      const iso = new Date(date).toISOString().slice(0, 10);
                      const unavailable =
                        date < lower ||
                        date > upper ||
                        Boolean(isDateUnavailable?.(iso));
                      const marked = marker?.dates.includes(iso);
                      const active = date === cursor;
                      return (
                        // biome-ignore lint/a11y/useAriaPropsSupportedByRole: The cell inherits the gridcell role from the calendar grid.
                        <td
                          aria-selected={date === selected || undefined}
                          key={short}
                        >
                          <button
                            type="button"
                            ref={active ? cursorButton : undefined}
                            className={styles.day}
                            tabIndex={active ? 0 : -1}
                            aria-disabled={unavailable}
                            aria-label={
                              marked
                                ? `${thaiDate.format(date)}, ${marker?.label}`
                                : thaiDate.format(date)
                            }
                            onKeyDown={(event) => moveFocus(event, date)}
                            onClick={() => {
                              if (!unavailable) {
                                onChange(iso);
                                calendar.current?.close();
                              }
                            }}
                          >
                            {new Date(date).getUTCDate()}
                            {marked && (
                              <span
                                className={styles.marker}
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {marker && <p className={styles.legend}>{marker.label}</p>}
            {(hasMin || hasMax) && (
              <p className={styles.note}>
                {hasMin ? `เลือกได้ตั้งแต่ ${thaiDate.format(minValue)}` : "เลือกได้"}
                {hasMax && ` ถึง ${thaiDate.format(maxValue)}`}
              </p>
            )}
          </>
        )}
      </dialog>
    </div>
  );
}
