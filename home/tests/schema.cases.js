// Date math and chore recurrence (js/schema.js).
import {
  dayNum, addDays, weekday, daysInMonth, todayISO, mondayOf, nextDue, completeChore, choreStatus, newId, reopenChore, describeRecurrence, dueDay, upcomingWeek,
} from '../js/schema.js';

const chore = (recurrence, extra = {}) => ({ recurrence, startDate: '2026-12-01', lastCompleted: null, completedFor: null, ...extra });

export default [
  ['upcomingWeek: Monday to Sunday, each the next one to come', (a) => {
    a.deepEqual(upcomingWeek('2026-12-21'), ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'], 'on a Monday: this week');
    a.deepEqual(upcomingWeek('2026-12-23'), ['2026-12-28', '2026-12-29', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'], 'on a Wednesday: next Mon and Tue');
    a.deepEqual(upcomingWeek('2026-12-27'), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2026-12-27'], 'on a Sunday: today is last');
    a.deepEqual(upcomingWeek('2026-12-23', 1)[2], '2026-12-30', 'a week later');
  }],
  ['dueDay reads mid-sentence: "due tomorrow", "due Tuesday", "due Jan 1"', (a) => {
    const today = '2026-12-21'; // a Monday
    a.equal(dueDay(today, today), 'today');
    a.equal(dueDay('2026-12-22', today), 'tomorrow');
    a.equal(dueDay('2026-12-20', today), 'yesterday');
    a.equal(dueDay('2026-12-24', today), 'Thursday');
    a.equal(dueDay('2026-12-31', today), 'Dec 31');
    a.equal(dueDay('2027-01-01', today), 'Jan 1, 2027');
  }],
  ['addDays crosses month, year and DST changes', (a) => {
    a.equal(addDays('2026-12-31', 1), '2027-01-01');
    a.equal(addDays('2028-02-28', 1), '2028-02-29');
    a.equal(addDays('2027-03-14', 1), '2027-03-15'); // US DST starts
    a.equal(addDays('2026-11-01', -1), '2026-10-31'); // US DST ends
    a.equal(dayNum('1970-01-02'), 1);
  }],
  ['weekday is right for known dates', (a) => {
    a.equal(weekday('2026-12-19'), 6); // Saturday
    a.equal(weekday('2026-12-25'), 5); // Friday
    a.equal(weekday('2027-05-31'), 1); // Memorial Day 2027, a Monday
  }],
  ['daysInMonth handles leap years', (a) => {
    a.equal(daysInMonth(2028, 2), 29);
    a.equal(daysInMonth(2027, 2), 28);
    a.equal(daysInMonth(2100, 2), 28);
    a.equal(daysInMonth(2026, 12), 31);
  }],
  ['todayISO uses New York time, not UTC', (a) => {
    // 03:30 UTC on Dec 20 is still 22:30 on Dec 19 in New York.
    a.equal(todayISO(new Date('2026-12-20T03:30:00Z')), '2026-12-19');
    a.equal(todayISO(new Date('2026-12-20T05:30:00Z')), '2026-12-20');
  }],
  ['mondayOf finds the start of the week', (a) => {
    a.equal(mondayOf('2026-12-19'), '2026-12-14');
    a.equal(mondayOf('2026-12-14'), '2026-12-14');
    a.equal(mondayOf('2026-12-20'), '2026-12-14'); // Sunday belongs to the week before
  }],
  ['newId has the file prefix and matches the schema pattern', (a) => {
    const id = newId('groceries');
    a.match(id, /^g_[a-z0-9]{7}$/);
    a.match(newId('meals'), /^ml_/);
    a.match(newId('countdowns'), /^cd_/);
  }],
  ['daily chore: due the day after it was done, or on startDate', (a) => {
    a.equal(nextDue(chore({ type: 'daily' })), '2026-12-01');
    a.equal(nextDue(chore({ type: 'daily' }, { lastCompleted: '2026-12-18', completedFor: '2026-12-18' })), '2026-12-19');
  }],
  ['weekly chore: next listed weekday after the last completion', (a) => {
    const trash = chore({ type: 'weekly', days: ['tue'] }, { lastCompleted: '2026-12-15', completedFor: '2026-12-15' });
    a.equal(nextDue(trash), '2026-12-22');
    a.equal(nextDue(chore({ type: 'weekly', days: ['tue'] })), '2026-12-01'); // Dec 1 2026 is a Tuesday
    a.equal(nextDue(chore({ type: 'weekly', days: ['mon', 'thu'] }, { lastCompleted: '2026-12-14', completedFor: '2026-12-14' })), '2026-12-17');
  }],
  ['weekly chore done a day early is not due again the next day', (a) => {
    const trash = chore({ type: 'weekly', days: ['tue'] }, { lastCompleted: '2026-12-15', completedFor: '2026-12-15' });
    const done = completeChore(trash, '2026-12-21'); // Monday, one day early
    a.equal(done.completedFor, '2026-12-22');
    a.equal(nextDue(done), '2026-12-29');
  }],
  ['overdue chore done late is due again on its next normal day', (a) => {
    const trash = chore({ type: 'weekly', days: ['tue'] }, { lastCompleted: '2026-12-08', completedFor: '2026-12-08' });
    a.equal(choreStatus(trash, '2026-12-19').state, 'overdue');
    a.equal(choreStatus(trash, '2026-12-19').days, 4);
    const done = completeChore(trash, '2026-12-19');
    a.equal(nextDue(done), '2026-12-22');
  }],
  ['interval chore counts from the day it was actually done', (a) => {
    const plants = chore({ type: 'interval', every: 3 }, { lastCompleted: '2026-12-17' });
    a.equal(nextDue(plants), '2026-12-20');
    a.equal(nextDue(completeChore(plants, '2026-12-21')), '2026-12-24');
  }],
  ['every other month: skips a month, and undo puts it back', (a) => {
    const c = chore({ type: 'monthly', day: 1, every: 2 }, { startDate: '2027-01-01' });
    a.equal(nextDue(c), '2027-01-01', 'first due on the start date');
    const done = completeChore(c, '2027-01-01');
    a.equal(nextDue(done), '2027-03-01', 'then two months later');
    const late = completeChore({ ...done }, '2027-03-09');
    a.equal(nextDue(late), '2027-05-01');
    a.equal(nextDue(reopenChore(late, '2027-03-09')), '2027-03-01', 'undo makes it due (overdue) again');
    a.equal(describeRecurrence({ type: 'monthly', day: 1, every: 2 }), 'Every 2 months on the 1st');
  }],
  ['monthly chore on the 31st falls back to the last day of short months', (a) => {
    const c = chore({ type: 'monthly', day: 31 }, { startDate: '2027-01-01', lastCompleted: '2027-01-31', completedFor: '2027-01-31' });
    a.equal(nextDue(c), '2027-02-28');
    const leap = chore({ type: 'monthly', day: 31 }, { startDate: '2028-01-01', lastCompleted: '2028-01-31', completedFor: '2028-01-31' });
    a.equal(nextDue(leap), '2028-02-29');
    const filter = chore({ type: 'monthly', day: 1 });
    a.equal(nextDue(filter), '2026-12-01');
    a.equal(nextDue(completeChore(filter, '2026-12-03')), '2027-01-01');
  }],
  ['chore status: today and upcoming', (a) => {
    const d = chore({ type: 'daily' }, { lastCompleted: '2026-12-18', completedFor: '2026-12-18' });
    a.equal(choreStatus(d, '2026-12-19').state, 'today');
    a.equal(choreStatus(completeChore(d, '2026-12-19'), '2026-12-19').state, 'upcoming');
  }],
];
