// ─── React Hooks for @svrn/nerve ─────────────────────────────────────
// useNerve — full engine hook
// useContext, useAttention, useEnvironment, useArousal — individual signal hooks

let React;
try { React = await import('react'); } catch { /* not available */ }

const { useState, useEffect, useCallback, useRef } = React || {};

export function useNerve(opts = {}) {
  const [signals, setSignals] = useState({});
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState(null);
  const nerveRef = useRef(null);

  const start = useCallback(async () => {
    try {
      const { Nerve } = await import('../index.js');
      const nerve = new Nerve(opts);
      nerveRef.current = nerve;

      nerve.on('context:change', (s) => setSignals(prev => ({ ...prev, context: s })));
      nerve.on('environment:change', (s) => setSignals(prev => ({ ...prev, environment: s })));
      nerve.on('attention:change', (s) => setSignals(prev => ({ ...prev, attention: s })));
      nerve.on('arousal:change', (s) => setSignals(prev => ({ ...prev, arousal: s })));
      nerve.on('spatial:peer', (s) => setSignals(prev => ({ ...prev, spatial: s })));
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

  return { signals, isRunning, error, start, stop, nerve: nerveRef.current };
}

export function useContext(opts = {}) {
  const [activity, setActivity] = useState(null);
  const [confidence, setConfidence] = useState(0);
  const nerveRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const { Nerve } = await import('../index.js');
      const nerve = new Nerve({ ...opts, environment: false, spatial: false, attention: false, arousal: false });
      nerveRef.current = nerve;
      nerve.on('context:change', (s) => {
        if (mounted) { setActivity(s.activity); setConfidence(s.confidence); }
      });
      await nerve.start();
    })();
    return () => { mounted = false; nerveRef.current?.stop(); };
  }, []);

  return { activity, confidence };
}

export function useAttention(opts = {}) {
  const [attending, setAttending] = useState(false);
  const [confidence, setConfidence] = useState(0);
  const [lookAwayDuration, setLookAwayDuration] = useState(0);
  const nerveRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const { Nerve } = await import('../index.js');
      const nerve = new Nerve({ ...opts, context: false, environment: false, spatial: false, arousal: false });
      nerveRef.current = nerve;
      nerve.on('attention:change', (s) => {
        if (mounted) { setAttending(s.attending); setConfidence(s.confidence); setLookAwayDuration(s.lookAwayDuration); }
      });
      await nerve.start();
    })();
    return () => { mounted = false; nerveRef.current?.stop(); };
  }, []);

  return { attending, confidence, lookAwayDuration };
}

export function useEnvironment(opts = {}) {
  const [location, setLocation] = useState(null);
  const [roomSize, setRoomSize] = useState(null);
  const [floorLevel, setFloorLevel] = useState(null);
  const nerveRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const { Nerve } = await import('../index.js');
      const nerve = new Nerve({ ...opts, context: false, spatial: false, attention: false, arousal: false });
      nerveRef.current = nerve;
      nerve.on('environment:change', (s) => {
        if (mounted) { setLocation(s.location); setRoomSize(s.roomSize); setFloorLevel(s.floorLevel); }
      });
      await nerve.start();
    })();
    return () => { mounted = false; nerveRef.current?.stop(); };
  }, []);

  return { location, roomSize, floorLevel };
}

export function useArousal(opts = {}) {
  const [arousal, setArousal] = useState(0);
  const [confidence, setConfidence] = useState(0);
  const [components, setComponents] = useState({ touchPressure: 0, scrollVelocity: 0, typingRhythm: 0 });
  const nerveRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const { Nerve } = await import('../index.js');
      const nerve = new Nerve({ ...opts, context: false, environment: false, spatial: false, attention: false });
      nerveRef.current = nerve;
      nerve.on('arousal:change', (s) => {
        if (mounted) { setArousal(s.arousal); setConfidence(s.confidence); setComponents(s.components); }
      });
      await nerve.start();
    })();
    return () => { mounted = false; nerveRef.current?.stop(); };
  }, []);

  return { arousal, confidence, components };
}
