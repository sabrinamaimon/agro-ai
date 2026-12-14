import { useEffect, useState } from 'react';
import { Download, CheckCircle2, WifiOff, Loader2, X, Smartphone } from 'lucide-react';
import { offlineReady, prepareOffline } from '../services/offlineScan';

const DISMISS_KEY = 'onkur_offline_prompt_dismissed';

/**
 * First-visit banner inviting the farmer to save the offline AI models
 * (and install Onkur as a standalone web app) for zero-internet scanning later.
 */
export default function OfflineInstallPrompt({ language }) {
  const bn = language === 'bn';
  const [visible, setVisible] = useState(false);
  const [isOfflineReady, setIsOfflineReady] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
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
      const cached = await offlineReady().catch(() => false);
      if (!alive) return;
      setIsOfflineReady(cached);
      if (!dismissed && !isStandalone && !cached) {
        setVisible(true);
      }
    };

    const timer = setTimeout(evaluate, 1200);

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      if (localStorage.getItem(DISMISS_KEY) !== '1') {
        setVisible(true);
      }
    };

    const handleOfflineReady = () => {
      setIsOfflineReady(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('onkur-offline-ready', handleOfflineReady);
    return () => {
      alive = false;
      clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('onkur-offline-ready', handleOfflineReady);
    };
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, '1');
    setVisible(false);
  };

  const handleDownloadAndInstall = async () => {
    setBusy(true);
    setError('');
    try {
      const ok = await prepareOffline({ force: true });
      if (ok) {
        setIsOfflineReady(true);
        window.dispatchEvent(new Event('onkur-offline-ready'));
      }
      if (deferredPrompt) {
        deferredPrompt.prompt();
        await deferredPrompt.userChoice.catch(() => null);
        setDeferredPrompt(null);
      } else {
        setInstallHint(true);
      }
      setDone(true);
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      setError(
        bn
          ? 'ডাউনলোড সম্পূর্ণ করা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
          : 'Could not complete offline download. Please check your internet connection.'
      );
    } finally {
      setBusy(false);
    }
  };

  const showDone = done || (isOfflineReady && !deferredPrompt);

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
            : isOfflineReady && deferredPrompt
              ? (bn
                  ? 'অফলাইন মডেল সেভ আছে। অ্যাপের মতো সরাসরি ওপেন করতে ইনস্টল করে রাখুন।'
                  : 'Offline models are cached. Install Onkur to open it like a mobile app.')
              : (bn
                  ? 'ইন্টারনেট ছাড়া পরবর্তীতে রোগ নির্ণয় করতে চাইলে অফলাইন মডেল ডাউনলোড ও অ্যাপ হিসেবে সেভ করে রাখুন।'
                  : 'Want to diagnose crop diseases later without internet? Download the offline models and install as an app.')}
        </p>

        {(installHint || (isOfflineReady && !deferredPrompt)) && showDone && (
          <p className="offline-install-hint">
            <Smartphone size={13} />
            <span>
              {bn
                ? 'অ্যাপ হিসেবে রাখতে ব্রাউজার মেনু থেকে "Install app / Add to Home screen" দিন।'
                : 'Tip: Use your browser menu → "Install app / Add to Home screen" for 1-tap access.'}
            </span>
          </p>
        )}

        {error && <p className="offline-install-error">{error}</p>}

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
                    : isOfflineReady && deferredPrompt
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
