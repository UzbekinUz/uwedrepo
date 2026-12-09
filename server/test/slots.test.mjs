// Slot hisoblashning sof funksiyalari (bazasiz)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lockChunks, occupiedMin, staffSlotStarts, workWindows } from '../src/slots.js';
import { addDays, dayOfWeek, fmtDateTime, fromLocal, local, todayStr } from '../src/time.js';

const D = '2026-12-10'; // payshanba
const staff = (over = {}) => ({ workingHours: [{ day: 4, from: '09:00', to: '18:00', breaks: [{ from: '13:00', to: '14:00' }] }], timeOff: [], ...over });
const hm = (ms) => local(ms).minutes;
const fmt = (ms) => `${String(Math.floor(hm(ms) / 60)).padStart(2, '0')}:${String(hm(ms) % 60).padStart(2, '0')}`;

test('Toshkent vaqti: UTC+5', () => {
  assert.equal(fromLocal(D, 9 * 60).toISOString(), '2026-12-10T04:00:00.000Z');
  assert.equal(local(new Date('2026-12-10T19:30:00Z')).date, '2026-12-11'); // Toshkentda yarim tundan keyin
  assert.equal(dayOfWeek(D), 4);
  assert.equal(dayOfWeek('2026-12-13'), 7);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(todayStr(new Date('2026-12-09T20:00:00Z')), '2026-12-10');
  assert.equal(fmtDateTime(fromLocal(D, 14 * 60 + 30), 'uz'), '10-dekabr, payshanba, 14:30');
  assert.equal(fmtDateTime(fromLocal(D, 14 * 60 + 30), 'ru'), '10 декабря, четверг, 14:30');
});

test("ish oraliqlari: tanaffus, dam olish kuni va ta'til", () => {
  assert.deepEqual(workWindows(staff(), D), [[540, 780], [840, 1080]]);
  assert.deepEqual(workWindows(staff(), '2026-12-11'), []); // juma grafikda yo'q
  assert.deepEqual(workWindows(staff({ timeOff: [{ from: '2026-12-09', to: '2026-12-10' }] }), D), []);
});

test('band vaqt 15 daqiqaga yaxlitlanadi, qulflar bo\'laklarga bo\'linadi', () => {
  assert.equal(occupiedMin({ durationMin: 30, bufferMin: 10 }), 45);
  assert.equal(occupiedMin({ durationMin: 45, bufferMin: 15 }), 60);
  assert.equal(occupiedMin({ durationMin: 5 }), 15);
  const s = fromLocal(D, 600);
  assert.deepEqual(lockChunks(s, new Date(s.getTime() + 45 * 60e3)).map((d) => fmt(d)), ['10:00', '10:15', '10:30']);
});

test("slotlar: davomiylik+bufer ish vaqti tugashidan oldin sig'adi, mavjud bron va tanaffus bilan kesishmaydi", () => {
  const busy = [[fromLocal(D, 600).getTime(), fromLocal(D, 660).getTime()]]; // 10:00–11:00 band
  const starts = staffSlotStarts({ staff: staff(), dateStr: D, occupied: 45, step: 15, busy, notBefore: 0 }).map(fmt);
  assert.ok(starts.includes('09:00') && starts.includes('09:15'));
  assert.ok(!starts.includes('09:30') && !starts.includes('10:45')); // 10:00–11:00 bilan kesishadi
  assert.ok(starts.includes('11:00'));
  assert.ok(starts.includes('12:15') && !starts.includes('12:30')); // 12:30+45 tushlikka kiradi
  assert.ok(!starts.includes('13:00') && starts.includes('14:00'));
  assert.equal(starts.at(-1), '17:15'); // 17:15 + 45 = 18:00
});

test('slot qadami 30 daqiqa va minimal oldindan vaqt', () => {
  const notBefore = fromLocal(D, 11 * 60 + 10).getTime();
  const starts = staffSlotStarts({ staff: staff(), dateStr: D, occupied: 60, step: 30, busy: [], notBefore }).map(fmt);
  assert.equal(starts[0], '11:30');
  assert.ok(starts.every((x) => x.endsWith(':00') || x.endsWith(':30')));
  assert.ok(!starts.includes('12:30')); // 12:30–13:30 tushlik bilan kesishadi
});
