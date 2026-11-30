'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import ThemeToggle from '@/components/shell/ThemeToggle';
import Splash from '@/components/shell/Splash';
import { useAutoSync, useHydrated } from '@/lib/hooks';
import { useStore } from '@/lib/store';
import IpadFrame from './IpadFrame';
import StatusBar from './StatusBar';
import SummaryScreen from './SummaryScreen';
import TaskListScreen from './TaskListScreen';
import TaskScreen from './TaskScreen';

/** The picker iPad / phone app. Pickers sign in separately at /picker/login with their PIN. */
export default function PickerApp() {
  const hydrated = useHydrated();
  const user = useStore((s) => s.user);
  const screen = useStore((s) => s.screen);
  const deviceId = useStore((s) => s.deviceId);
  const router = useRouter();
  useAutoSync();

  useEffect(() => {
    if (hydrated && !user) router.replace('/picker/login');
  }, [hydrated, user, router]);

  if (!hydrated || !user) return <Splash />;
  const view = screen === 'login' ? 'tasks' : screen;
  return (
    <div className="picker-page">
      <div className="picker-top">
        <span className="brand">
          <span className="brand-mark" aria-hidden>P</span>
          <span className="brand-name">PickFlow</span>
        </span>
        <span className="chip hide-sm" data-tip="Each iPad has its own ID. Tasks are locked to one device at a time.">{deviceId}</span>
        <span className="spacer" />
        <ThemeToggle />
      </div>
      <IpadFrame>
        <StatusBar />
        {view === 'tasks' && <TaskListScreen />}
        {view === 'task' && <TaskScreen />}
        {view === 'summary' && <SummaryScreen />}
      </IpadFrame>
    </div>
  );
}
