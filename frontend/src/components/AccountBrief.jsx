import { useEffect, useState } from 'react';
import { dataSource } from '../data/dataSource';

export default function AccountBrief({ account }) {
  const [available, setAvailable] = useState(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState('');
  const [statusAttempt, setStatusAttempt] = useState(0);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [brief, setBrief] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    setStatusLoading(true);
    setStatusError('');
    dataSource.getAiBriefStatus()
      .then(result => { if (current) setAvailable(Boolean(result.available)); })
      .catch(() => {
        if (current) {
          setAvailable(null);
          setStatusError('AI availability could not be checked. Check your connection and try again.');
        }
      })
      .finally(() => { if (current) setStatusLoading(false); });
    return () => { current = false; };
  }, [statusAttempt]);

  function retryStatus() {
    setStatusError('');
    setStatusLoading(true);
    setAvailable(null);
    setStatusAttempt(attempt => attempt + 1);
  }

  async function generate() {
    if (!consent || loading || !available) return;
    setLoading(true); setError(''); setBrief(null); setConsent(false);
    try { setBrief(await dataSource.generateAccountBrief(account.id)); }
    catch (requestError) { setError(requestError.message || 'The account brief could not be generated.'); }
    finally { setLoading(false); }
  }

  return <section className="panel detail-card ai-brief-panel" aria-labelledby="ai-brief-title">
    <div className="panel-heading"><div><h2 id="ai-brief-title">AI account brief</h2><p>Generate an on-demand summary for this active Account</p></div></div>
    {statusError ? <div className="ai-brief-error" role="alert"><p>{statusError}</p><button className="button button-secondary" type="button" onClick={retryStatus} disabled={statusLoading}>Retry status check</button></div>
      : statusLoading ? <p className="ai-brief-note" role="status">Checking AI availability…</p>
        : available === false ? <p className="ai-brief-note" role="status">AI briefs are not enabled on this server.</p> : <>
      <div className="ai-disclosure"><strong>Before you generate</strong><p>This sends the Account name, industry, company size, lifecycle status, and up to 8 recent activity types, dates, and summaries to OpenAI. Email addresses, phone-like strings, HTTP/HTTPS URLs, www-prefixed domains, and bare domains ending in common suffixes are redacted from summaries before truncation. Other identifying context may remain, and this does not guarantee anonymization. Account IDs, descriptions, owner data, Contact fields, and activity details are not sent. Nothing is saved.</p></div>
      <label className="ai-consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} disabled={loading || available === null}/><span>I understand this data will be sent to OpenAI for this generation.</span></label>
      <button className="button button-secondary" type="button" onClick={generate} disabled={!consent || loading || available === null}>{loading ? 'Generating…' : 'Generate account brief'}</button>
      {error && <p className="ai-brief-error" role="alert">{error}</p>}
      {brief && <div className="ai-brief-result" aria-live="polite"><p className="ai-generated-label">AI-generated content · Verify against CRM records</p><h3>Summary</h3><p>{brief.summary}</p>
        {brief.evidence?.length > 0 && <><h3>Generated references to CRM context</h3><ul>{brief.evidence.map((item, index) => <li key={`${item.source}-${item.activityIndex}-${index}`}>{item.claim}</li>)}</ul></>}
        {brief.suggestions?.length > 0 && <><h3>Suggestions</h3><ul>{brief.suggestions.map((item, index) => <li key={index}>{item}</li>)}</ul></>}
      </div>}
    </>}
  </section>;
}
