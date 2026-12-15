import { Group, Table, UnstyledButton } from '@mantine/core';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { ReactNode } from 'react';

export type SortDirection = 'asc' | 'desc';

type SortableThProps = {
  label: ReactNode;
  columnKey: string;
  sorted: string | null;
  reversed: boolean;
  onSort: (columnKey: string) => void;
  w?: string | number;
};

/** Clickable table header with visible sort chevrons. */
export function SortableTh({ label, columnKey, sorted, reversed, onSort, w }: SortableThProps) {
  const active = sorted === columnKey;
  return (
    <Table.Th w={w}>
      <UnstyledButton
        onClick={() => onSort(columnKey)}
        style={{ width: '100%', display: 'block' }}
        aria-sort={active ? (reversed ? 'descending' : 'ascending') : 'none'}
      >
        <Group gap={4} wrap="nowrap" justify="flex-start">
          <span style={{ fontWeight: 700, fontSize: 'inherit' }}>{label}</span>
          {active ? (
            reversed ? <ChevronDown size={14} /> : <ChevronUp size={14} />
          ) : (
            <ChevronDown size={14} style={{ opacity: 0.35 }} />
          )}
        </Group>
      </UnstyledButton>
    </Table.Th>
  );
}

export function nextSortState(
  currentKey: string | null,
  currentReversed: boolean,
  clickedKey: string,
): { key: string; reversed: boolean } {
  if (currentKey === clickedKey) {
    return { key: clickedKey, reversed: !currentReversed };
  }
  return { key: clickedKey, reversed: false };
}

export function compareSortValues(a: unknown, b: unknown, reversed: boolean): number {
  const av = a == null ? '' : a;
  const bv = b == null ? '' : b;
  let result = 0;
  if (typeof av === 'number' && typeof bv === 'number') {
    result = av - bv;
  } else {
    result = String(av).localeCompare(String(bv), 'en-GB', { sensitivity: 'base', numeric: true });
  }
  return reversed ? -result : result;
}
