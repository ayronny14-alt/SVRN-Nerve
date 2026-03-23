// ─── React Native Hooks for @svrn/nerve ──────────────────────────────
// Same API as react.js but auto-configures React Native sensor adapters.

let React;
try { React = await import('react'); } catch { /* not available */ }

const { useState, useEffect, useCallback, useRef } = React || {};

export function useNerveNative(opts = {}) {
  const [signals, setSignals] = useState({});
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState(null);
  const nerveRef = useRef(null);

  const start = useCallback(async () => {
    try {
      const { Nerve } = await import('../index.js');
      const nerve = new Nerve({ ...opts, platform: 'react-native' });
      nerveRef.current = nerve;

      nerve.on('context:change', (s) => setSignals(prev => ({ ...prev, context: s })));
      nerve.on('environment:change', (s) => setSignals(prev => ({ ...prev, environment: s })));
      nerve.on('attention:change', (s) => setSignals(prev => ({ ...prev, attention: s })));
      nerve.on('arousal:change', (s) => setSignals(prev => ({ ...prev, arousal: s })));
      nerve.on('error', (e) => setError(e));

      await nerve.start();
      setIsRunning(true);
    } catch (e) {
      setError(e);
    }
  }, []);

  const stop = useCallback(() => {
    if (nerveRef.current) {
      nerveRef.current.stop();
      nerveRef.current = null;
      setIsRunning(false);
    }
  }, []);

  useEffect(() => {
    if (opts.autoRun) start();
    return () => stop();
  }, []);

  return { signals, isRunning, error, start, stop };
}
