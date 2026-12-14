import { useEffect, useState } from 'react';
import { AlertTriangle, ShieldCheck, Bell, BellOff, BellRing, Volume2, Square, Loader2, X, ChevronRight } from 'lucide-react';
import {
  fetchFieldAlerts, fieldCoords, pushState, enablePush, disablePush, sendTestAlert, refreshPushSubscription,
} from '../services/alerts';
import { speak, stopSpeaking } from '../services/speech';

const BN = '০১২৩৪৫৬৭৮৯';
const digits = (v, language) => (language === 'bn' ? String(v).replace(/[0-9]/g, (d) => BN[d]) : String(v));

/**
 * Disease alert for the farmer's field, worked out from the weather forecast.
 * variant "full": the card on the weather tab, with notifications on/off and Listen.
 * variant "toast": a small card on the home page, only when there is a risk.
 */
export default function DiseaseAlert({ language, gpsLocation, variant = 'full', onOpenDetails }) {
  const bn = language === 'bn';
  const coords = fieldCoords(gpsLocation);
  const [report, setReport] = useState(null);
  const [failed, setFailed] = useState(false);
  const [push, setPush] = useState('unsupported');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [voice, setVoice] = useState('idle');
  const [hidden, setHidden] = useState(() => sessionStorage.getItem('onkur_alert_hidden') === '1');

  const lat = coords?.lat;
  const lon = coords?.lon;
  useEffect(() => {
    if (lat == null) return undefined;
    let live = true;
    fetchFieldAlerts(lat, lon, language)
      .then((r) => { if (live) { setReport(r); setFailed(false); } })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [lat, lon, language]);

  useEffect(() => {
    if (variant !== 'full') return undefined;
    let live = true;
    pushState().then((s) => { if (live) setPush(s); });
    refreshPushSubscription(gpsLocation, language);
    return () => { live = false; stopSpeaking(); };
  }, [variant, gpsLocation, language]);

  if (!coords || failed || !report) return null;
  const risk = report.alerts[0] || report.risks[0];
  if (!risk) return null;
  const warn = risk.level === 'high' || risk.level === 'medium';
  const area = bn ? gpsLocation.areaName : (gpsLocation.areaNameEn || gpsLocation.areaName);

  if (variant === 'toast') {
    if (!warn || hidden) return null;
    return (
      <div className={`disease-toast level-${risk.level}`} role="alert">
        <AlertTriangle size={20} className="disease-toast-icon" />
        <div className="disease-toast-text">
          <strong>{risk.title}</strong>
          <span>{area}</span>
        </div>
        <button type="button" className="disease-toast-open" onClick={onOpenDetails}>
          {bn ? 'বিস্তারিত' : 'Details'} <ChevronRight size={14} />
        </button>
        <button
          type="button"
          className="disease-toast-close"
          aria-label={bn ? 'বন্ধ করুন' : 'Close'}
          onClick={() => { sessionStorage.setItem('onkur_alert_hidden', '1'); setHidden(true); }}
        >
          <X size={16} />
        </button>
      </div>
    );
  }

  const listen = async () => {
    if (voice !== 'idle') { stopSpeaking(); setVoice('idle'); return; }
    setVoice('loading');
    const text = [risk.title + '।', risk.message, ...risk.actions].join(' ');
    try {
      const started = await speak(text, language, { onEnd: () => setVoice('idle') });
      setVoice(started ? 'playing' : 'idle');
    } catch {
      setVoice('idle');
      setNote(bn ? 'এখন পড়ে শোনানো যাচ্ছে না।' : 'Cannot read it aloud right now.');
    }
  };

  const togglePush = async () => {
    setBusy(true);
    setNote('');
    try {
      if (push === 'on') {
        setPush(await disablePush());
      } else {
        const s = await enablePush(gpsLocation, language);
        setPush(s);
        if (s === 'on') setNote(bn ? 'চালু হয়েছে। ঝুঁকি দেখা দিলে ফোনে বার্তা আসবে।' : 'On. Your phone will be told when a risk appears.');
      }
    } catch (e) {
      setNote(e.status === 503
        ? (bn ? 'সতর্কবার্তা পাঠানোর ব্যবস্থা এখনো চালু হয়নি।' : 'Alerts are not set up on the server yet.')
        : (bn ? 'চালু করা যায়নি, আবার চেষ্টা করুন।' : 'Could not turn on alerts. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    setBusy(true);
    setNote('');
    try {
      await sendTestAlert();
      setNote(bn ? 'পরীক্ষামূলক বার্তা পাঠানো হয়েছে, কয়েক সেকেন্ডে ফোনে আসবে।' : 'Test alert sent; it will arrive in a few seconds.');
    } catch {
      setNote(bn ? 'পরীক্ষামূলক বার্তা পাঠানো যায়নি।' : 'Could not send the test alert.');
    } finally {
      setBusy(false);
    }
  };

  const day = (iso) => {
    const d = new Date(`${iso}T00:00:00`);
    return bn ? `${digits(d.getDate(), language)}/${digits(d.getMonth() + 1, language)}` : `${d.getDate()}/${d.getMonth() + 1}`;
  };

  return (
    <section className={`disease-alert-card level-${risk.level} mt-3`} aria-live="polite">
      <div className="disease-alert-head">
        {warn ? <AlertTriangle size={26} /> : <ShieldCheck size={26} />}
        <div>
          <h3>{risk.title}</h3>
          <p className="disease-alert-area">{area}{bn ? ' • আবহাওয়ার পূর্বাভাস দেখে হিসাব' : ' • from the weather forecast'}</p>
        </div>
        <button type="button" className="disease-alert-listen" onClick={listen}>
          {voice === 'loading' ? <Loader2 size={16} className="spin" /> : voice === 'playing' ? <Square size={14} /> : <Volume2 size={16} />}
          <span>{voice === 'playing' ? (bn ? 'থামান' : 'Stop') : (bn ? 'শুনুন' : 'Listen')}</span>
        </button>
      </div>

      <p className="disease-alert-message">{risk.message}</p>

      {risk.actions.length > 0 && (
        <ul className="disease-alert-actions">
          {risk.actions.map((a) => <li key={a}>{a}</li>)}
        </ul>
      )}

      {risk.inSeason && risk.days.length > 0 && (
        <div className="disease-alert-days">
          {risk.days.map((d) => (
            <div key={d.date} className={`disease-day ${d.favourable ? 'is-risky' : ''}`}>
              <span className="disease-day-date">{day(d.date)}</span>
              <span>{bn ? 'আর্দ্র' : 'Humid'} {digits(d.wetHours, language)}{bn ? ' ঘণ্টা' : ' h'}</span>
              <span>{bn ? 'সর্বনিম্ন' : 'Min'} {digits(d.minTemp.toFixed(1), language)}°</span>
            </div>
          ))}
        </div>
      )}

      {Array.isArray(report.risks) && report.risks.length > 1 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '0.65rem', paddingTop: '0.6rem', borderTop: '1px dashed rgba(24, 61, 43, 0.16)' }}>
          {report.risks.map((item) => {
            const lvlText = item.level === 'high'
              ? (bn ? 'বেশি ঝুঁকি' : 'High')
              : item.level === 'medium'
                ? (bn ? 'মাঝারি ঝুঁকি' : 'Moderate')
                : (bn ? 'কম ঝুঁকি' : 'Low');
            const bg = item.level === 'high' ? '#FEF2F2' : item.level === 'medium' ? '#FEF3C7' : '#ECFDF5';
            const fg = item.level === 'high' ? '#991B1B' : item.level === 'medium' ? '#92400E' : '#166534';
            return (
              <span
                key={item.id}
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  padding: '3px 9px',
                  borderRadius: '999px',
                  backgroundColor: bg,
                  color: fg,
                  border: `1px solid ${fg}30`,
                }}
              >
                {item.shortName || item.title}: {lvlText}
              </span>
            );
          })}
        </div>
      )}

      <div className="disease-alert-push">
        {push === 'ios-install' && (
          <p>{bn
            ? 'iPhone-এ সতর্কবার্তা পেতে Safari-র Share বোতাম থেকে "Add to Home Screen" করে অঙ্কুর খুলুন।'
            : 'On iPhone, tap Share, then "Add to Home Screen", and open Onkur from there to get alerts.'}</p>
        )}
        {push === 'unsupported' && (
          <p>{bn ? 'এই ব্রাউজারে ফোনে সতর্কবার্তা পাঠানো যায় না। Chrome ব্যবহার করুন।' : 'This browser cannot receive alerts. Use Chrome.'}</p>
        )}
        {push === 'denied' && (
          <p>{bn ? 'এই সাইটের নোটিফিকেশন বন্ধ করা আছে। ব্রাউজারের সেটিংস থেকে চালু করুন।' : 'Notifications are blocked for this site. Allow them in the browser settings.'}</p>
        )}
        {(push === 'off' || push === 'on') && (
          <div className="disease-alert-buttons">
            <button type="button" className={`btn ${push === 'on' ? 'btn-outline' : 'btn-primary'}`} onClick={togglePush} disabled={busy}>
              {push === 'on' ? <BellOff size={16} /> : <Bell size={16} />}
              {push === 'on'
                ? (bn ? 'সতর্কবার্তা বন্ধ করুন' : 'Turn off alerts')
                : (bn ? 'ফোনে সতর্কবার্তা চালু করুন' : 'Get alerts on this phone')}
            </button>
            {push === 'on' && (
              <button type="button" className="btn btn-outline" onClick={test} disabled={busy}>
                <BellRing size={16} /> {bn ? 'পরীক্ষামূলক বার্তা পাঠান' : 'Send a test alert'}
              </button>
            )}
          </div>
        )}
        {note && <p className="disease-alert-note">{note}</p>}
      </div>
    </section>
  );
}
