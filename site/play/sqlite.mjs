import init from 'sql.js';
import wasm from 'sql.js/dist/sql-wasm.wasm?url';

export async function sqlite(schema) {
  const SQL = await init({ locateFile: () => wasm });
  const db = new SQL.Database();
  db.exec(schema);
  db.exec('PRAGMA foreign_keys = ON');
  return {
    exec: sql => db.exec(sql),
    prepare(sql) {
      const read = args => {
        const statement = db.prepare(sql);
        try {
          statement.bind(args);
          const rows = [];
          while (statement.step()) rows.push(statement.getAsObject());
          return rows;
        } finally { statement.free(); }
      };
      return {
        all: (...args) => read(args),
        get: (...args) => read(args)[0],
        run(...args) {
          read(args);
          return { changes: db.getRowsModified(), lastInsertRowid: db.exec('SELECT last_insert_rowid()')[0].values[0][0] };
        },
      };
    },
  };
}
