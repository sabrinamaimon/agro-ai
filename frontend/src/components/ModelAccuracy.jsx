import { useEffect, useState } from 'react';
import { BarChart3, Database, ShieldCheck, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import { fetchLeafModelInfo } from '../services/api';

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const toBn = (v) => String(v).replace(/[0-9]/g, (d) => BN_DIGITS[d]);

// How well ONKUR's own leaf model does on photos it never saw in training, and whose data it learned from.
export default function ModelAccuracy({ language }) {
  const bn = language === 'bn';
  const num = (v) => (bn ? toBn(v) : String(v));
  const pct = (v) => `${num((v * 100).toFixed(1))}%`;
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [openCrop, setOpenCrop] = useState(null);

  useEffect(() => {
    fetchLeafModelInfo().then(setData).catch(() => setError(true));
  }, []);

  if (error) {
    return <div className="accuracy-page"><p>{bn ? 'তথ্য আনা যায়নি। পরে আবার চেষ্টা করুন।' : 'Could not load. Please try again later.'}</p></div>;
  }
  if (!data) {
    return <div className="accuracy-page"><p>{bn ? 'লোড হচ্ছে...' : 'Loading...'}</p></div>;
  }

  const r = data.report;
  const crops = r ? Object.entries(r.per_crop).sort((a, b) => b[1].acc - a[1].acc) : [];
  const classesOf = (crop) => Object.entries(r.per_class)
    .filter(([, v]) => v.crop === crop)
    .sort((a, b) => a[1].acc - b[1].acc);
  const totalImages = r ? r.images.train + r.images.val + r.images.test : 0;

  return (
    <div className="accuracy-page">
      <header className="accuracy-head">
        <BarChart3 size={26} />
        <div>
          <h2>{bn ? 'অঙ্কুরের নিজস্ব রোগ-শনাক্তকরণ মডেল: নির্ভুলতা' : "ONKUR's own disease model: accuracy"}</h2>
          <p>
            {bn
              ? 'মূলত বাংলাদেশের মাঠে তোলা পাতার ছবিতে প্রশিক্ষিত। নিচের সংখ্যাগুলো এমন ছবিতে মাপা, যা মডেল প্রশিক্ষণের সময় কখনো দেখেনি।'
              : 'Trained mainly on leaf photos taken in Bangladeshi fields. The figures below are measured on photos the model never saw during training.'}
          </p>
        </div>
      </header>

      {r && (
        <>
          <div className="accuracy-stats">
            <div className="stat"><span className="stat-value">{pct(r.test_overall)}</span><span className="stat-label">{bn ? 'পরীক্ষার ছবিতে সঠিক' : 'correct on test photos'}</span></div>
            <div className="stat"><span className="stat-value">{num(r.crops)}</span><span className="stat-label">{bn ? 'ফসল' : 'crops'}</span></div>
            <div className="stat"><span className="stat-value">{num(r.problems)}</span><span className="stat-label">{bn ? 'রোগ ও পোকা' : 'diseases & pests'}</span></div>
            <div className="stat"><span className="stat-value">{num(totalImages.toLocaleString('en-US'))}</span><span className="stat-label">{bn ? 'মাঠের ছবি' : 'field photos'}</span></div>
            <div className="stat"><span className="stat-value">{num(data.datasets.length)}</span><span className="stat-label">{bn ? 'উন্মুক্ত ডেটাসেট' : 'open datasets'}</span></div>
          </div>

          <div className="accuracy-note">
            <ShieldCheck size={18} />
            <span>
              {bn
                ? `সৎ পরীক্ষা: একই গাছের বা একই ছবির ঘোরানো/কাটা কপিগুলো একসাথে রাখা হয়েছে, যাতে পরীক্ষার ছবির কোনো "যমজ" প্রশিক্ষণে না থাকে। ${num(r.images.test.toLocaleString('en-US'))}টি পরীক্ষার ছবি। কৃষক কোন ফসলের ছবি দিচ্ছেন তা বেছে নেন, তাই মডেল শুধু সেই ফসলের রোগগুলোর মধ্যে থেকেই উত্তর দেয়।`
                : `Fair test: copies of the same plant or photo (rotated, cropped) were kept together, so no "twin" of a test photo was in training. ${r.images.test.toLocaleString('en-US')} test photos. The farmer picks the crop, so the model only chooses among that crop's diseases.`}
              {r.field_test && (bn
                ? ` অন্য উৎসের (PlantDoc) মাঠের ছবিতে: ${pct(r.field_test.acc)} (${num(r.field_test.images)}টি ছবি)।`
                : ` On field photos from another source (PlantDoc): ${pct(r.field_test.acc)} (${r.field_test.images} photos).`)}
            </span>
          </div>

          <h3 className="accuracy-sub">{bn ? 'ফসল অনুযায়ী নির্ভুলতা' : 'Accuracy by crop'}</h3>
          <div className="accuracy-table" role="table">
            {crops.map(([crop, v]) => (
              <div key={crop} className="accuracy-row-wrap">
                <button type="button" className="accuracy-row" onClick={() => setOpenCrop(openCrop === crop ? null : crop)}
                  aria-expanded={openCrop === crop}>
                  <span className="acc-crop">{bn ? v.crop_bn : v.crop_en}</span>
                  <span className="acc-bar"><span style={{ width: `${v.acc * 100}%` }} /></span>
                  <span className="acc-val">{pct(v.acc)}</span>
                  <span className="acc-meta">{bn ? `${num(v.classes)} শ্রেণী · ${num(v.test_images)} ছবি` : `${v.classes} classes · ${v.test_images} photos`}</span>
                  {openCrop === crop ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
                {openCrop === crop && (
                  <ul className="accuracy-classes">
                    {classesOf(crop).map(([id, c]) => (
                      <li key={id}>
                        <span>{bn ? c.name_bn : c.name_en}</span>
                        <span className="acc-val">{pct(c.acc)}</span>
                        <span className="acc-meta">{bn ? `${num(c.test_images)} ছবি` : `${c.test_images} photos`}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
          <p className="accuracy-small">
            {bn
              ? 'যে ফসল এই মডেলে নেই, সেগুলোতে ছবি-বোঝার এআই (vision model) রোগ শনাক্ত করে। ওষুধ সবসময় আমাদের যাচাই করা তালিকা থেকে আসে।'
              : 'For crops not in this model, a vision AI identifies the disease. Medicines always come from our verified list.'}
          </p>
        </>
      )}

      {data.organ_report && (
        <>
          <h3 className="accuracy-sub">{bn ? 'ফল, কাণ্ড ও কন্দের মডেল' : 'Fruit, stem and tuber model'}</h3>
          <p className="accuracy-small">
            {bn
              ? `পাতা ছাড়া অন্য অংশের ছবির জন্য আলাদা মডেল: ${num(data.organ_report.crops)}টি ফসল, ${num(data.organ_report.problems)}টি রোগ ও সমস্যা। পরীক্ষার ছবিতে ${pct(data.organ_report.test_overall)} সঠিক (${num(data.organ_report.images.test.toLocaleString('en-US'))}টি ছবি)। এই মডেল পাতার মডেলের চেয়ে কম ছবিতে শিখেছে; মডেল নিশ্চিত না হলে ছবি-বোঝার এআই আবার যাচাই করে।`
              : `A separate model for photos of other parts: ${data.organ_report.crops} crops, ${data.organ_report.problems} diseases and problems. ${pct(data.organ_report.test_overall)} correct on test photos (${data.organ_report.images.test.toLocaleString('en-US')} photos). It learned from fewer photos than the leaf model; when it is unsure, the vision AI checks again.`}
          </p>
          <div className="accuracy-table" role="table">
            {Object.entries(data.organ_report.per_crop).sort((x, y) => y[1].acc - x[1].acc).map(([crop, v]) => {
              const part = Object.values(data.organ_report.per_class).find((c) => c.crop === crop && c.part !== 'stem')?.part
                || Object.values(data.organ_report.per_class).find((c) => c.crop === crop)?.part;
              const partName = { fruit: bn ? 'ফল' : 'fruit', tuber: bn ? 'কন্দ' : 'tuber', stem: bn ? 'কাণ্ড' : 'stem' }[part] || '';
              return (
                <div key={crop} className="accuracy-row-wrap">
                  <div className="accuracy-row">
                    <span className="acc-crop">{bn ? `${v.crop_bn} (${partName})` : `${v.crop_en} (${partName})`}</span>
                    <span className="acc-bar"><span style={{ width: `${v.acc * 100}%` }} /></span>
                    <span className="acc-val">{pct(v.acc)}</span>
                    <span className="acc-meta">{bn ? `${num(v.classes)} শ্রেণী · ${num(v.test_images)} ছবি` : `${v.classes} classes · ${v.test_images} photos`}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <h3 className="accuracy-sub"><Database size={18} /> {bn ? 'যাদের ডেটা থেকে মডেল শিখেছে' : 'Whose data the model learned from'}</h3>
      <p className="accuracy-small">
        {bn
          ? 'পাতার মডেলে বাংলাদেশের গবেষকদের ১৭টি উন্মুক্ত ডেটাসেট আর মাঠের অগোছালো ছবিতে ভালো করার জন্য PlantDoc-এর ছবি; ফল, কাণ্ড ও কন্দের মডেলে বাংলাদেশের আরও ৮টি ডেটাসেট। শুধু আসল ছবি ব্যবহার করা হয়েছে, কৃত্রিমভাবে বাড়ানো কপি নয়। সব ডেটাসেটের লেখক ও প্রতিষ্ঠানের প্রতি কৃতজ্ঞতা।'
          : 'Leaf model: 17 open datasets by researchers in Bangladesh, plus PlantDoc photos for busy field scenes; fruit, stem and tuber model: 8 more Bangladeshi datasets. Only original photos were used, not augmented copies. With thanks to every author and institution.'}
      </p>
      <ul className="credits-list">
        {data.datasets.map((d) => (
          <li key={d.key}>
            <a href={d.url} target="_blank" rel="noopener noreferrer">{d.name} <ExternalLink size={12} /></a>
            {d.model === 'organ' && <span className="acc-meta">{bn ? ' (ফল, কাণ্ড ও কন্দের মডেল)' : ' (fruit, stem and tuber model)'}</span>}
            <span className="acc-meta">
              {d.authors}{d.institutions.length ? ` · ${d.institutions.join(', ')}` : ''} · {d.licence} · {bn ? `${num(d.images_used)}টি ছবি` : `${d.images_used} photos`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
