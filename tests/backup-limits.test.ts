import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readCareerDashboard } from '../src/lib/career-bridge';
import { GUIDE_STORAGE_KEY, loadGuideProgress, saveGuideProgress } from '../src/lib/guide';
import { closeLocalDb, saveResumeDoc } from '../src/lib/local-db';
import { loadPath, PATH_STORAGE_KEY, startPath } from '../src/lib/path';
import { fromText } from '../src/lib/resume-doc/model';
import {
  BACKUP_FORMAT,
  BACKUP_SIZE_MESSAGE,
  downloadBackup,
  EXPORT_UNREADABLE_MESSAGE,
  MAX_BACKUP_BYTES,
  parseBackup,
  restoreBackup,
  STUDIO_STORAGE_KEYS,
} from '../src/lib/studio-backup';

const bytes = (text: string) => new TextEncoder().encode(text).byteLength;
/** `room` UTF-8 bytes of Chinese text, topped up with ASCII. */
const fill = (room: number) => '文'.repeat(Math.floor(room / 3)) + 'a'.repeat(room % 3);

let downloads: Blob[] = [];

beforeEach(async () => {
  await closeLocalDb();
  vi.stubGlobal('indexedDB', new IDBFactory());
  localStorage.clear();
  downloads = [];
  Object.assign(URL, {
    createObjectURL: (blob: Blob) => {
      downloads.push(blob);
      return 'blob:backup';
    },
    revokeObjectURL: () => {},
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});

afterEach(async () => {
  await closeLocalDb();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('one size limit for export and import', () => {
  it('exports compactly, and a Chinese backup over five MiB imports back', async () => {
    const text = '我在醫院做志工，幫病人找到診間。'.repeat(140_000);
    localStorage.setItem('networking-practice-draft', JSON.stringify({ text }));
    await downloadBackup();
    expect(downloads).toHaveLength(1);
    const file = await downloads[0].text();
    expect(file).not.toContain('\n');
    expect(bytes(file)).toBeGreaterThan(5 * 1024 * 1024);
    const parsed = parseBackup(file);
    localStorage.clear();
    await restoreBackup(parsed, true);
    expect(JSON.parse(localStorage.getItem('networking-practice-draft') ?? '{}').text).toBe(text);
  });

  it('exports and imports a backup of exactly the limit, and refuses one byte more', async () => {
    localStorage.setItem(
      'networking-practice-draft',
      JSON.stringify({ text: '文'.repeat(3_000_000) })
    );
    const resume = fromText('Experience\n- Led a club fundraiser.');
    await saveResumeDoc(resume);
    await downloadBackup();
    const base = bytes(await downloads[0].text());
    const padded = { ...resume, plainText: resume.plainText + fill(MAX_BACKUP_BYTES - base) };
    await saveResumeDoc(padded);
    downloads = [];

    await downloadBackup();
    const file = await downloads[0].text();
    expect(bytes(file)).toBe(MAX_BACKUP_BYTES);
    const parsed = parseBackup(file);
    expect(await restoreBackup(parsed, true)).toContain('resume-document');

    await saveResumeDoc({ ...padded, plainText: `${padded.plainText}a` });
    downloads = [];
    await expect(downloadBackup()).rejects.toThrow(
      /Nothing was downloaded\. Your work comes to 20\.1 MB, and one backup file holds up to 20 MB\./
    );
    expect(downloads).toHaveLength(0);
  });

  it('the import takes exactly the limit and refuses one byte more', () => {
    const head = `{"format":"${BACKUP_FORMAT}","version":2,"exportedAt":"","stores":{"networking-practice-draft":{"text":"`;
    const tail = '"}}}';
    const body = fill(MAX_BACKUP_BYTES - bytes(head) - bytes(tail));
    expect(bytes(head + body + tail)).toBe(MAX_BACKUP_BYTES);
    expect(parseBackup(head + body + tail).stores['networking-practice-draft']).toBeTruthy();
    expect(() => parseBackup(`${head}${body}a${tail}`)).toThrow(new Error(BACKUP_SIZE_MESSAGE));
  });

  it('states the limit the code uses', () => {
    expect(BACKUP_SIZE_MESSAGE).toContain(`${MAX_BACKUP_BYTES / 1024 / 1024} MB`);
  });
});

describe('saved path and guide progress', () => {
  it('travel in the backup', async () => {
    startPath('offer');
    saveGuideProgress('career', { mode: 'guided', done: ['topic'], finished: false });
    expect(STUDIO_STORAGE_KEYS).toContain(PATH_STORAGE_KEY);
    expect(STUDIO_STORAGE_KEYS).toContain(GUIDE_STORAGE_KEY);
    await downloadBackup();
    const parsed = parseBackup(await downloads[0].text());
    localStorage.clear();
    await restoreBackup(parsed, true);
    expect(loadPath()?.id).toBe('offer');
    expect(loadGuideProgress('career')).toEqual({
      mode: 'guided',
      done: ['topic'],
      finished: false,
    });
  });

  it('a malformed path or guide store is refused', () => {
    const file = (stores: object) =>
      JSON.stringify({ format: BACKUP_FORMAT, version: 2, exportedAt: '', stores });
    expect(() => parseBackup(file({ [PATH_STORAGE_KEY]: { id: 'constructor' } }))).toThrow(
      /invalid data/
    );
    expect(() => parseBackup(file({ [GUIDE_STORAGE_KEY]: { career: { done: 'all' } } }))).toThrow(
      /invalid data/
    );
  });
});

describe('dates and versions', () => {
  const glow = (updatedAt: number) => ({
    roles: [],
    packets: [],
    stories: [{ id: 's', hook: 'Kept work', updatedAt }],
  });

  it('refuses a timestamp outside the range a date can hold', () => {
    const file = JSON.stringify({
      format: BACKUP_FORMAT,
      version: 2,
      stores: { 'interview-glow-up-data': glow(8_640_000_000_000_001) },
    });
    expect(() => parseBackup(file)).toThrow(/invalid data for "interview-glow-up-data"/);
  });

  it('a stored timestamp outside that range does not take the dashboard down', () => {
    localStorage.setItem('interview-glow-up-data', JSON.stringify(glow(8_640_000_000_000_001)));
    const data = readCareerDashboard();
    expect(data.glowup?.storyCount).toBe(1);
  });

  it.each([['100'], [1.5], [0], [-1], [null]])('refuses version %j', (version) => {
    expect(() =>
      parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version, exportedAt: '', stores: {} }))
    ).toThrow(/version/);
  });

  it('still reads a file with no version', () => {
    expect(parseBackup(JSON.stringify({ format: BACKUP_FORMAT, stores: {} })).version).toBe(2);
  });
});

describe('two applications under one id', () => {
  it('export writes what the dashboard shows, and both come back after an import', async () => {
    localStorage.setItem(
      'career-applications',
      JSON.stringify({
        version: 1,
        activeId: 'same',
        applications: [
          { id: 'same', title: 'Barista', company: 'Larkspur', createdAt: 1, updatedAt: 1 },
          { id: 'same', title: 'Tutor', company: 'Library', createdAt: 2, updatedAt: 2 },
        ],
      })
    );
    const shown = readCareerDashboard().applications.map((a) => a.id);
    await downloadBackup();
    expect(downloads).toHaveLength(1);
    const file = await downloads[0].text();
    const exported = JSON.parse(file).stores['career-applications'].applications;
    expect(exported.map((a: { id: string }) => a.id)).toEqual(shown);
    localStorage.clear();
    await restoreBackup(parseBackup(file), true);
    const back = readCareerDashboard().applications;
    expect(back.map((a) => a.title).sort()).toEqual(['Barista', 'Tutor']);
    expect(back.map((a) => a.id)).toEqual(shown);
  });

  it('offers no download the importer would refuse', async () => {
    localStorage.setItem('career-why-history-limit', '7');
    await expect(downloadBackup()).rejects.toThrow(EXPORT_UNREADABLE_MESSAGE);
    expect(downloads).toHaveLength(0);
  });
});

