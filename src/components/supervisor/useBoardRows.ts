'use client';

import { useMemo } from 'react';
import { boardStatus, taskNeedsUbd, taskOrders, taskPicked, taskRequired } from '@/lib/logic';
import { useStore } from '@/lib/store';
import type { BoardTask } from '@/lib/types';

/** Priya's live task for the current method + the static board, urgent rows first. */
export function useBoardRows(): BoardTask[] {
  const method = useStore((s) => s.method);
  const tasks = useStore((s) => s.tasks);
  const board = useStore((s) => s.board);
  const order = useStore((s) => s.boardOrder);
  const urgent = useStore((s) => s.urgent);
  const customers = useStore((s) => s.customers);
  return useMemo(() => {
    const live: BoardTask[] = tasks
      .filter((t) => t.method === method)
      .map((t) => ({
        id: t.id,
        label: t.title,
        method: t.method,
        run: t.run,
        picker: t.assignee,
        cartons: taskRequired(t),
        orders: taskOrders(t),
        picked: taskPicked(t),
        status: boardStatus(t),
        live: true,
        ubd: taskNeedsUbd(t, customers),
      }));
    const rows = [...live, ...order.map((id) => board[id])];
    return rows.map((r, i) => ({ r, i })).sort((a, b) => Number(!!urgent[b.r.id]) - Number(!!urgent[a.r.id]) || a.i - b.i).map((x) => x.r);
  }, [method, tasks, board, order, urgent, customers]);
}
