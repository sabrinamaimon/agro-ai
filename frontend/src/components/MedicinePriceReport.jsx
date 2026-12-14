import { useState } from 'react';
import { reportMedicinePrice } from '../services/api';

const toBn = (v) => String(v).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const fromBn = (v) => String(v).replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d));

// Shows where a medicine price came from, and lets a farmer say what they actually paid.
// Three or more such reports in 30 days give a price for brands no shop lists online.
export default function MedicinePriceReport({ med, language, district }) {
  const bn = language === 'bn';
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState('');
  const [state, setState] = useState('idle'); // idle | sending | done | error

  const source = med.price_is_live
    ? (med.price_source === 'farmers'
      ? (bn ? 'কৃষকদের জানানো দাম' : 'reported by farmers')
      : med.price_source)
    : (bn ? 'আনুমানিক দাম' : 'estimate');
  const checked = med.price_is_live && med.price_checked_at
    ? new Date(med.price_checked_at).toLocaleDateString(bn ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short' })
    : null;

  const submit = async (e) => {
    e.preventDefault();
    const value = Number(fromBn(price));
    if (!value || value <= 0) return;
    setState('sending');
    try {
      await reportMedicinePrice({ brand: med.brand_name, pack: med.pack_size || null, price: value, district: district || null });
      setState('done');
    } catch {
      setState('error');
    }
  };

  return (
    <div className="price-report text-xs mt-1.5" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 10px' }}>
      <span className="text-gray-600">
        {med.price_is_live || med.approx_price_bdt
          ? <>{bn ? 'দামের উৎস: ' : 'Price source: '}{source}{checked ? ` · ${checked}` : ''}</>
          : (bn ? 'দাম এখনো জানা নেই' : 'Price not known yet')}
      </span>
      {state === 'done' ? (
        <span className="text-green-700 font-semibold">
          {bn ? 'ধন্যবাদ! আপনার জানানো দাম অন্য কৃষকদের কাজে লাগবে।' : 'Thank you! Your price helps other farmers.'}
        </span>
      ) : !open ? (
        <button type="button" className="price-report-link" onClick={() => setOpen(true)}>
          {bn ? 'আপনি কত দামে কিনলেন?' : 'What did you pay?'}
        </button>
      ) : (
        <form className="price-report-form mt-1.5" onSubmit={submit}>
          <label>
            {bn ? `${med.pack_size ? `${med.pack_size} প্যাকেটের ` : ''}দাম (টাকা): ` : `Price${med.pack_size ? ` for ${med.pack_size}` : ''} (৳): `}
            <input
              type="text"
              inputMode="numeric"
              value={price}
              onChange={(e) => setPrice(e.target.value.replace(/[^0-9০-৯.]/g, ''))}
              placeholder={bn ? toBn(med.approx_price_bdt || '') : String(med.approx_price_bdt || '')}
              aria-label={bn ? 'দাম টাকায়' : 'Price in taka'}
            />
          </label>
          <button type="submit" disabled={state === 'sending' || !price}>
            {state === 'sending' ? (bn ? 'পাঠানো হচ্ছে...' : 'Sending...') : (bn ? 'জানান' : 'Send')}
          </button>
          {state === 'error' && (
            <span className="text-red-700 ml-2">{bn ? 'পাঠানো যায়নি, আবার চেষ্টা করুন।' : 'Could not send, try again.'}</span>
          )}
        </form>
      )}
    </div>
  );
}
