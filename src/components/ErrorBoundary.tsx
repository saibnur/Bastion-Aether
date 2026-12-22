import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Terjadi kesalahan pada aplikasi.' };
  }

  componentDidCatch(error: Error) {
    console.error('ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#2f5823] p-6">
          <div className="hud-panel max-w-md rounded-2xl p-6 text-center">
            <h1 className="font-display text-2xl font-bold text-[#f5c542]">Gangguan Sistem</h1>
            <p className="mt-3 text-sm text-[#fff6df]/90 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="hud-btn-gold mt-5 cursor-pointer rounded-xl px-5 py-2.5 text-sm font-bold"
            >
              Muat Ulang Permainan
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
