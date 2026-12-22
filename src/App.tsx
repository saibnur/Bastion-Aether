/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorldCanvas } from './components/WorldCanvas';
import { TopHud } from './components/TopHud';
import { BottomDock } from './components/BottomDock';
import { BuildingInspector } from './components/BuildingInspector';
import { GameModals } from './components/GameModals';
import { AuthGateOverlay } from './components/AuthGateOverlay';
import { BattleSummaryModal } from './components/BattleSummaryModal';
import { ToastStack } from './components/ToastStack';
import { auth, testFirestoreConnection } from './lib/firebase';
import { useGameStore } from './store/gameStore';

const DevAssetCalibrator = __ENABLE_DEV_TOOLS__
  ? lazy(() => import('./components/AssetCalibrator'))
  : null;

function isCalibratorUrl(): boolean {
  if (!__ENABLE_DEV_TOOLS__ || typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('dev') === 'calibrator' || window.location.pathname === '/dev/asset-calibrator';
}

function GameShell() {
  const setAuthenticatedUser = useGameStore((s) => s.setAuthenticatedUser);

  useEffect(() => {
    testFirestoreConnection().catch(() => {});
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user && useGameStore.getState().userId !== user.uid) {
        setAuthenticatedUser(user.uid, user.displayName || 'Komandan').catch(() => {});
      }
    });
    return () => unsub();
  }, [setAuthenticatedUser]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#2f5823]">
      <WorldCanvas />
      <TopHud />
      <BuildingInspector />
      <BottomDock />
      <GameModals />
      <BattleSummaryModal />
      <AuthGateOverlay />
      <ToastStack />
    </main>
  );
}

export default function App() {
  const [showCalibrator, setShowCalibrator] = useState<boolean>(() => isCalibratorUrl());

  const closeCalibrator = () => {
    setShowCalibrator(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('dev');
      if (url.pathname === '/dev/asset-calibrator') url.pathname = '/';
      window.history.replaceState({}, '', url.toString());
    }
  };

  if (__ENABLE_DEV_TOOLS__ && DevAssetCalibrator && showCalibrator) {
    return (
      <ErrorBoundary>
        <Suspense fallback={<div className="flex h-screen w-screen items-center justify-center bg-slate-950 text-sm text-emerald-300">Memuat Asset Calibrator…</div>}>
          <DevAssetCalibrator onClose={closeCalibrator} />
        </Suspense>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <GameShell />
      {__ENABLE_DEV_TOOLS__ && (
        <button
          onClick={() => setShowCalibrator(true)}
          title="Buka Asset Calibrator (DEV ONLY)"
          className="pointer-events-auto fixed right-2 bottom-2 z-40 rounded border border-emerald-500/40 bg-slate-950/75 px-2 py-0.5 text-[10px] font-bold tracking-wide text-emerald-300 opacity-60 hover:opacity-100"
        >
          DEV: Calibrator
        </button>
      )}
    </ErrorBoundary>
  );
}
