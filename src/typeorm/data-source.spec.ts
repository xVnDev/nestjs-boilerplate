import { migrationFiles } from '../config/typeorm.config.js';
import { AppDataSource, dataSourceOptions } from './data-source.js';

describe('data source', () => {
  it('lists every entity for the CLI to generate against', () => {
    expect(dataSourceOptions().entities).toHaveLength(5);
  });

  it('loads the migrations from the shared directory', () => {
    expect(dataSourceOptions().migrations).toEqual([migrationFiles]);
  });

  it('never synchronizes or migrates on its own', () => {
    expect(dataSourceOptions()).toMatchObject({
      synchronize: false,
      migrationsRun: false,
    });
  });

  it('drops the Nest-only options TypeORM does not take', () => {
    const options = dataSourceOptions();

    expect(options).not.toHaveProperty('autoLoadEntities');
    expect(options).not.toHaveProperty('retryAttempts');
    expect(options).not.toHaveProperty('retryDelay');
  });

  it('exposes the connected data source the CLI loads', () => {
    expect(AppDataSource.options.entities).toHaveLength(5);
  });
});
