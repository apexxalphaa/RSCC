import { Component } from "react";

/** Last line of defence: a render error shows a recoverable message, not a white screen. */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    // Surfaced in the console for support; nothing is sent anywhere.
    console.error("UI error:", error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="grid min-h-screen place-items-center bg-slate-50 p-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <h1 className="text-xl font-black text-slate-900">Something went wrong</h1>
          <p className="mt-2 text-sm text-slate-500">
            This page hit an unexpected error. Anything you scored offline is safe on this device and will sync automatically.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button onClick={() => window.location.reload()} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white">Reload</button>
            <a href="/dashboard" className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold">Dashboard</a>
          </div>
        </div>
      </div>
    );
  }
}
