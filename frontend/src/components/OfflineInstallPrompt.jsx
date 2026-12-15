import { useEffect, useState } from 'react';
import { Download, CheckCircle2, WifiOff, Loader2, X, Smartphone } from 'lucide-react';

const DISMISS_KEY = 'onkur_offline_prompt_dismissed';

/**
 * First-visit banner inviting the farmer to save the offline AI models
 * and install Onkur directly as a standalone phone app.
 */
export default function OfflineInstallPrompt({ language }) {
  const bn = language === 'bn';
  const [visible, setVisible] = useState(false);
  const [isOfflineReady, setIsOfflineReady] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(() => window.__onkurDeferredInstallPrompt || null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [installHint, setInstallHint] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    const dismissed = localStorage.getItem(DISMISS_KEY) === '1';

    let alive = true;
    const evaluate = async () => {
      const cached = await import('../services/offlineScan')
        .then(({ offlineReady }) => offlineReady())
        .catch(() => false);
      if (!alive) return;
      setIsOfflineReady(cached);
      const hasInstall = Boolean(window.__onkurDeferredInstallPrompt);
      if (hasInstall) setDeferredPrompt(window.__onkurDeferredInstallPrompt);
      if (!dismissed && !isStandalone && (!cached || hasInstall)) {
        setVisible(true);
      }
    };

    const timer = setTimeout(evaluate, 900);

    const handleInstallAvailable = () => {
      setDeferredPrompt(window.__onkurDeferredInstallPrompt);
      if (!isStandalone && localStorage.getItem(DISMISS_KEY) !== '1') {
        setVisible(true);
      }
    };

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      window.__onkurDeferredInstallPrompt = e;
      setDeferredPrompt(e);
      if (!isStandalone && localStorage.getItem(DISMISS_KEY) !== '1') {
        setVisible(true);
      }
    };

    const handleOfflineReady = () => {
      setIsOfflineReady(true);
      setError('');
    };

    const handleInstalled = () => {
      setDeferredPrompt(null);
      setDone(true);
      setError('');
      setInstallHint(false);
      localStorage.setItem(DISMISS_KEY, '1');
    };

    window.addEventListener('onkur-install-available', handleInstallAvailable);
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('onkur-offline-ready', handleOfflineReady);
    window.addEventListener('onkur-app-installed', handleInstalled);
    return () => {
      alive = false;
      clearTimeout(timer);
      window.removeEventListener('onkur-install-available', handleInstallAvailable);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('onkur-offline-ready', handleOfflineReady);
      window.removeEventListener('onkur-app-installed', handleInstalled);
    };
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, '1');
    setVisible(false);
  };

  const handleDownloadAndInstall = async () => {
    setError('');
    const promptEvent = deferredPrompt || window.__onkurDeferredInstallPrompt;

    // Must call prompt() synchronously on user click before any async download expires user activation
    const promptPromise = promptEvent
      ? (async () => {
          try {
            await promptEvent.prompt();
            const choice = await promptEvent.userChoice.catch(() => null);
            window.__onkurDeferredInstallPrompt = null;
            setDeferredPrompt(null);
            return choice?.outcome === 'accepted';
          } catch {
            return false;
          }
        })()
      : Promise.resolve(false);

    setBusy(true);
    try {
      const { prepareOffline } = await import('../services/offlineScan');
      const [installed, ok] = await Promise.all([
        promptPromise,
        isOfflineReady ? Promise.resolve(true) : prepareOffline({ force: true }),
      ]);
      if (ok) {
        setIsOfflineReady(true);
        window.dispatchEvent(new Event('onkur-offline-ready'));
      }
      if (!installed && !promptEvent) {
        setInstallHint(true);
      }
      setDone(true);
      setError('');
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      const stillReady = await import('../services/offlineScan')
        .then(({ offlineReady }) => offlineReady())
        .catch(() => false);
      if (stillReady) {
        setIsOfflineReady(true);
        setDone(true);
        setError('');
        window.dispatchEvent(new Event('onkur-offline-ready'));
      } else {
        setError(
          !navigator.onLine
            ? (bn ? 'ইন্টারনেট সংযোগ বন্ধ রয়েছে। নেট অন করে ডাউনলোড করুন।' : 'No internet connection. Please reconnect to download.')
            : (bn ? 'অফলাইন মডেল সেভ করতে সমস্যা হয়েছে। পেজটি রিলোড দিয়ে আবার চেষ্টা করুন।' : 'Could not save offline models. Please reload and try again.')
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const hasDirectInstall = Boolean(deferredPrompt || window.__onkurDeferredInstallPrompt);
  const showDone = done || (isOfflineReady && !hasDirectInstall);

  return (
    <div className="offline-install-toast" role="dialog" aria-live="polite">
      <div className="offline-install-icon">
        {showDone ? <CheckCircle2 size={20} /> : <WifiOff size={20} />}
      </div>

      <div className="offline-install-body">
        <div className="offline-install-header">
          <strong>
            {showDone
              ? (bn ? 'অফলাইনে ব্যবহারের জন্য প্রস্তুত!' : 'Ready for offline use!')
              : (bn ? 'ইন্টারনেট ছাড়াই রোগ নির্ণয় করুন' : 'Diagnose diseases without internet')}
          </strong>
          <button
            type="button"
            className="disease-toast-close"
            onClick={dismiss}
            aria-label={bn ? 'বন্ধ করুন' : 'Close'}
          >
            <X size={16} />
          </button>
        </div>

        <p className="offline-install-desc">
          {showDone
            ? (bn
                ? 'অফলাইন মডেল সেভ হয়েছে। এখন ইন্টারনেট বন্ধ থাকলেও স্ক্যানার কাজ করবে।'
                : 'Offline AI models saved. You can now scan crops even with zero internet.')
            : hasDirectInstall
              ? (bn
                  ? 'নেট ছাড়া পরবর্তীতে রোগ নির্ণয় করতে চাইলে এখনই অ্যাপটি ফোনে ইনস্টল ও অফলাইন মডেল ডাউনলোড করুন।'
                  : 'Install Onkur on your phone and download the offline AI models to diagnose diseases later without internet.')
              : (bn
                  ? 'ইন্টারনেট ছাড়া পরবর্তীতে রোগ নির্ণয় করতে চাইলে অফলাইন মডেল ডাউনলোড করে রাখুন।'
                  : 'Want to diagnose crop diseases later without internet? Download the offline models now.')}
        </p>

        {(installHint || (isOfflineReady && !hasDirectInstall)) && showDone && (
          <p className="offline-install-hint">
            <Smartphone size={13} />
            <span>
              {bn
                ? 'সরাসরি অ্যাপের মতো খুলতে Chrome মেনু (⋮) → "Install app" অথবা iPhone-এ Share → "Add to Home Screen" দিন।'
                : 'To open like an app: Chrome menu (⋮) → "Install app" or Safari Share → "Add to Home Screen".'}
            </span>
          </p>
        )}

        {error && !showDone && <p className="offline-install-error">{error}</p>}

        <div className="offline-install-actions">
          {!showDone ? (
            <>
              <button
                type="button"
                className="offline-install-btn-primary"
                disabled={busy}
                onClick={handleDownloadAndInstall}
              >
                {busy ? <Loader2 size={15} className="spin" /> : <Download size={15} />}
                <span>
                  {busy
                    ? (bn ? 'ডাউনলোড হচ্ছে...' : 'Downloading...')
                    : hasDirectInstall
                      ? (bn ? 'অ্যাপ ইনস্টল করুন' : 'Install App')
                      : (bn ? 'ডাউনলোড করুন' : 'Download Offline')}
                </span>
              </button>
              <button
                type="button"
                className="offline-install-btn-secondary"
                disabled={busy}
                onClick={dismiss}
              >
                {bn ? 'পরে' : 'Later'}
              </button>
            </>
          ) : (
            <button type="button" className="offline-install-btn-primary" onClick={dismiss}>
              {bn ? 'ঠিক আছে' : 'Got it'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
