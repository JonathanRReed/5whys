import { beforeEach, expect, it } from 'vitest';
import { loadApplications, updateApplication } from '../src/lib/applications';
import { loadData, STORAGE_KEY } from '../src/lib/glowup-store';
import { BACKUP_FORMAT, parseBackup } from '../src/lib/studio-backup';

beforeEach(() => localStorage.clear());

const story = { id: 'kept', primarySkillId: 'teamwork', hook: 'Ran the food drive' };

it('one malformed story does not hide the valid ones, and storage is not rewritten', () => {
  const stored = JSON.stringify({
    version: 1,
    roles: [null, { id: 'r', jobTitle: 'Intern', bullets: [null, { id: 'b', text: 'SQL' }] }],
    stories: [story, null, 'x', ['y']],
    packets: [null, { id: 'p', roleId: 'r' }],
    currentRoleId: null,
    currentPacketId: null,
  });
  localStorage.setItem(STORAGE_KEY, stored);
  const data = loadData();
  expect(data.stories.map((s) => s.id)).toEqual(['kept']);
  expect(data.stories[0].hook).toBe('Ran the food drive');
  expect(data.roles.map((r) => r.id)).toEqual(['r']);
  expect(data.roles[0].bullets.map((b) => b.id)).toEqual(['b']);
  expect(data.packets.map((p) => p.id)).toEqual(['p']);
  expect(localStorage.getItem(STORAGE_KEY)).toBe(stored);
});

const twins = {
  version: 1,
  activeId: 'same',
  applications: [
    { id: 'same', title: 'Barista', company: 'Larkspur', createdAt: 1, updatedAt: 1 },
    { id: 'same', title: 'Tutor', company: 'Library', createdAt: 2, updatedAt: 2 },
  ],
};

it('two applications with one id are told apart on load, so one edit changes one', () => {
  const stored = JSON.stringify(twins);
  localStorage.setItem('career-applications', stored);
  const data = loadApplications();
  const ids = data.applications.map((a) => a.id);
  expect(new Set(ids).size).toBe(2);
  expect(ids[0]).toBe('same');
  expect(loadApplications().applications.map((a) => a.id)).toEqual(ids);
  const changed = updateApplication(data, 'same', { title: 'Changed one' });
  expect(changed.applications.map((a) => a.title)).toEqual(['Changed one', 'Tutor']);
  expect(localStorage.getItem('career-applications')).toBe(stored);
});

it('an import with two applications under one id tells them apart as the reader does', () => {
  const parsed = parseBackup(
    JSON.stringify({
      format: BACKUP_FORMAT,
      version: 1,
      stores: { 'career-applications': twins },
    })
  );
  localStorage.setItem('career-applications', JSON.stringify(twins));
  const read = loadApplications().applications.map((a) => a.id);
  const stored = parsed.stores['career-applications'] as { applications: { id: string }[] };
  expect(stored.applications.map((a) => a.id)).toEqual(read);
  expect(new Set(read).size).toBe(2);
});
