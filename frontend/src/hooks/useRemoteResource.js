import { useCallback, useEffect, useState } from 'react';

export function useRemoteResource(loader, params = {}) {
  const [value, setValue] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const paramsKey = JSON.stringify(params);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    setError('');
    loader(JSON.parse(paramsKey)).then(result => {
      if (active) { setValue(result); setStatus('ready'); }
    }).catch(reason => {
      if (active) { setError(reason.message || 'Unable to load this information.'); setStatus('error'); }
    });
    return () => { active = false; };
  }, [loader, paramsKey, revision]);

  const retry = useCallback(() => setRevision(current => current + 1), []);
  return { value, status, error, retry };
}

export function useReload() {
  const [revision, setRevision] = useState(0);
  return [revision, useCallback(() => setRevision(current => current + 1), [])];
}
