import { getMetadataArgsStorage } from 'typeorm';
import { SecurityEventEntity } from './security-event.entity.js';

describe('SecurityEventEntity', () => {
  const metadata = getMetadataArgsStorage();
  const column = (propertyName: string) =>
    metadata.columns.find(
      (entry) =>
        entry.target === SecurityEventEntity &&
        entry.propertyName === propertyName,
    );

  it('maps to the security_events table', () => {
    const table = metadata.tables.find(
      (entry) => entry.target === SecurityEventEntity,
    );

    expect(table?.name).toBe('security_events');
  });

  it('uses a uuidv7 primary key', () => {
    const id = column('id')!;

    expect(id.options.type).toBe('uuid');
    expect(id.options.primary).toBe(true);
    expect(id.options.default).toEqual(expect.any(Function));
    expect((id.options.default as () => string)()).toBe('uuidv7()');
  });

  it('names an account when the event has one', () => {
    expect(column('userId')?.options.name).toBe('user_id');
    expect(column('userId')?.options.type).toBe('uuid');
    expect(column('userId')?.options.nullable).toBe(true);
  });

  it('stores the event type, the client and the details', () => {
    expect(column('type')?.options.type).toBe('text');
    expect(column('ip')?.options.type).toBe('inet');
    expect(column('ip')?.options.nullable).toBe(true);
    expect(column('userAgent')?.options.name).toBe('user_agent');
    expect(column('userAgent')?.options.type).toBe('text');
    expect(column('metadata')?.options.type).toBe('jsonb');
    expect(column('metadata')?.options.nullable).toBe(true);
  });

  it('stamps the row with its creation time', () => {
    const createdAt = column('createdAt');

    expect(createdAt?.options.name).toBe('created_at');
    expect(createdAt?.options.type).toBe('timestamptz');
    expect(createdAt?.mode).toBe('createDate');
  });

  it('indexes the per-user history and the retention scan', () => {
    const indexes = metadata.indices.filter(
      (entry) => entry.target === SecurityEventEntity,
    );

    expect(indexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'security_events_user_id_created_at_idx',
          columns: ['userId', 'createdAt'],
        }),
        expect.objectContaining({
          name: 'security_events_created_at_idx',
          columns: ['createdAt'],
        }),
      ]),
    );
  });
});
