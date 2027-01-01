import { useEffect, useState } from 'react';
import { parsePlan, updatePlan, type Plan, type PlanEntry } from './planner';
import type { SchemeInfo } from './shared';

const KEY = 'sethu_planner_v1';

function load() {
  try {
    return { plan: parsePlan(localStorage.getItem(KEY)), storageError: false };
  } catch {
    return { plan: [], storageError: true };
  }
}

export function usePlanner() {
  const [{ plan, storageError }, setState] = useState(load);

  useEffect(() => {
    function synchronize(event: StorageEvent) {
      if (event.key === KEY || event.key === null) setState(load());
    }
    window.addEventListener('storage', synchronize);
    return () => window.removeEventListener('storage', synchronize);
  }, []);

  function persist(next: Plan) {
    try {
      if (next.length) localStorage.setItem(KEY, JSON.stringify(next));
      else localStorage.removeItem(KEY);
      setState({ plan: next, storageError: false });
      return true;
    } catch {
      setState({ plan: next, storageError: true });
      return false;
    }
  }

  function update(entry: PlanEntry) {
    persist(updatePlan(plan, entry));
  }

  function toggleSaved({ id }: SchemeInfo) {
    const entry = plan.find(item => item.id === id);
    update({ id, saved: !entry?.saved, checked: entry?.checked ?? [] });
  }

  const savedIds = new Set(plan.filter(item => item.saved).map(item => item.id));
  return { plan, savedIds, storageError, update, toggleSaved, clear: () => persist([]) };
}

export type Planner = ReturnType<typeof usePlanner>;
