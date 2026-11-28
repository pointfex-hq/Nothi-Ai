'use client';

import React from 'react';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  render: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  empty,
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  empty?: React.ReactNode;
}) {
  if (rows.length === 0 && empty) {
    return <>{empty}</>;
  }

  return (
    <div className="w-full overflow-x-auto rounded-xl border border-border bg-paper-light">
      <table className="w-full text-left text-xs font-sans border-collapse">
        <thead>
          <tr className="border-b border-border bg-paper-dark/40 text-ink-muted font-semibold">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`py-3 px-4 whitespace-nowrap ${col.align === 'right' ? 'text-right' : 'text-left'}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/70">
          {rows.map((row) => (
            <tr key={rowKey(row)} className="hover:bg-paper/60 transition-colors duration-150">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`py-3 px-4 align-middle ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                >
                  {col.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
