import { useState } from 'react';
import { Cloud, Play, Shield } from 'lucide-react';
import { signInWithGooglePopup } from '../lib/firebase';
import { useGameStore } from '../store/gameStore';

export function AuthGateOverlay() {
  const authMode = useGameStore((s) => s.authMode);
  const hasSeenIntro = useGameStore((s) => s.hasSeenIntro);
  const enterGuestMode = useGameStore((s) => s.enterGuestMode);
  const setAuthenticatedUser = useGameStore((s) => s.setAuthenticatedUser);
  const pushToast = useGameStore((s) => s.pushToast);

  const [signingIn, setSigningIn] = useState(false);

  if (authMode !== 'gate' || hasSeenIntro) return null;

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      const cred = await signInWithGooglePopup();
      if (useGameStore.getState().userId !== cred.user.uid) {
        await setAuthenticatedUser(cred.user.uid, cred.user.displayName || 'Komandan');
      }
    } catch {
      pushToast('Login Google dibatalkan. Anda dapat masuk lagi kapan saja.', 'warning');
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#1c140f]/45 p-4 backdrop-blur-[1.5px]">
      <div className="hud-panel flex w-full max-w-md flex-col items-center rounded-2xl p-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-[#f5c542] bg-[#1e3a8a] shadow-lg">
          <Shield className="h-8 w-8 text-[#fde047]" />
        </div>
        <h1 className="font-display mt-4 text-3xl font-extrabold tracking-wide text-[#fde047] text-stroke-ink">
          Aether Bastion
        </h1>
        <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#fff6df]/90">
          Bangun Citadel, kelola Gold dan Aether, panggil hero di Astral Altar, dan pertahankan markas isometrik Anda.
        </p>

        <div className="mt-6 flex w-full flex-col gap-2.5">
          <button
            type="button"
            disabled={signingIn}
            onClick={handleGoogleSignIn}
            className="hud-btn-gold flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl py-3 text-sm font-extrabold disabled:opacity-60"
          >
            <Cloud className="h-4 w-4" />
            <span>{signingIn ? 'Menghubungkan Cloud...' : 'Masuk Google (Cloud Save)'}</span>
          </button>
          <button
            type="button"
            onClick={enterGuestMode}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#d9a441]/60 bg-[#2b1b17]/75 py-2.5 text-xs font-bold text-[#fff6df] hover:bg-[#3b2419]"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Jelajahi Markas Sementara</span>
          </button>
        </div>
      </div>
    </div>
  );
}
