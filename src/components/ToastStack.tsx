import { useGameStore } from '../store/gameStore';

export function ToastStack() {
  const toasts = useGameStore((s) => s.toasts);
  const dismissToast = useGameStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed left-1/2 top-24 z-50 flex w-[92vw] max-w-sm -translate-x-1/2 flex-col items-center gap-2 sm:top-20">
      {toasts.map((t) => {
        const bg =
          t.tone === 'success'
            ? 'border-[#4ade80] bg-[#14532d]/95 text-[#dcfce7]'
            : t.tone === 'error'
              ? 'border-[#f87171] bg-[#7f1d1d]/95 text-[#fee2e2]'
              : t.tone === 'warning'
                ? 'border-[#facc15] bg-[#713f12]/95 text-[#fef9c3]'
                : 'border-[#d9a441] bg-[#3b2419]/95 text-[#fff6df]';
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => dismissToast(t.id)}
            className={`pointer-events-auto cursor-pointer rounded-xl border-2 px-4 py-2 text-center text-xs font-bold shadow-lg ${bg}`}
          >
            {t.text}
          </button>
        );
      })}
    </div>
  );
}
