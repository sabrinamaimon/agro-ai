import { Sprout, Compass, ArrowUpRight, PhoneCall, Info } from 'lucide-react';

export default function Footer({ language = 'bn', activeTab = 'home', setActiveTab }) {
  const isBn = language === 'bn';

  const scrollToHomeSection = (sectionId) => {
    const doScroll = () => {
      const el = document.getElementById(sectionId);
      if (el) {
        const headerOffset = 70;
        const elementPosition = el.getBoundingClientRect().top;
        const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
        window.scrollTo({
          top: offsetPosition,
          behavior: 'smooth'
        });
      }
    };

    if (activeTab !== 'home') {
      if (setActiveTab) {
        setActiveTab('home');
      }
      setTimeout(doScroll, 120);
      setTimeout(doScroll, 320);
    } else {
      doScroll();
    }
  };

  const serviceLinks = [
    {
      labelBn: 'হোম ও মাঠ পরিচিতি',
      labelEn: 'Home & Estate Overview',
      action: () => {
        if (activeTab !== 'home' && setActiveTab) {
          setActiveTab('home');
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    {
      labelBn: 'ভয়েস ও এআই কৃষি পরামর্শ',
      labelEn: 'AI Agricultural Chat',
      action: () => setActiveTab && setActiveTab('aichat')
    },
    {
      labelBn: 'ফসলের রোগ স্ক্যান নির্দেশিকা',
      labelEn: 'Crop Disease Scanner',
      action: () => setActiveTab && setActiveTab('task2')
    },
    {
      labelBn: 'আবহাওয়া ও স্প্রে পরামর্শ',
      labelEn: 'Weather & Spray Radar',
      action: () => setActiveTab && setActiveTab('task3')
    },
    {
      labelBn: 'মোকাম ও পাইকারি বাজার দর',
      labelEn: 'Mandi Market Prices',
      action: () => setActiveTab && setActiveTab('task4')
    },
    {
      labelBn: 'সার ও পুষ্টি পরিমাপক ক্যালকুলেটর',
      labelEn: 'Fertilizer Calculator',
      action: () => setActiveTab && setActiveTab('fertilizer')
    },
    {
      labelBn: 'ডিজিটাল ক্রপ পাসপোর্ট',
      labelEn: 'Digital Crop Passport',
      action: () => setActiveTab && setActiveTab('task5')
    },
    {
      labelBn: 'মডেলের নির্ভুলতা ও ডেটাসেট',
      labelEn: 'Model Accuracy & Datasets',
      action: () => setActiveTab && setActiveTab('accuracy')
    },
    {
      labelBn: 'অ্যাপ ব্যবহারের নির্দেশিকা',
      labelEn: 'App Usage Guide',
      action: () => scrollToHomeSection('how-it-works')
    },
    {
      labelBn: 'আমাদের উদ্দেশ্য ও রূপকল্প',
      labelEn: 'Our Mission & Vision',
      action: () => scrollToHomeSection('our-vision')
    }
  ];

  return (
    <footer id="footer-section" className="app-main-footer">
      <div className="footer-inner-container">
        {/* Top Grid: Balanced Two-Column Editorial Layout */}
        <div className="footer-columns-grid">
          {/* Left Column: Organization Identity, Mission & Honest Platform Note */}
          <div className="footer-col-identity">
            <div className="footer-brand-header">
              <div className="footer-brand-logo-icon" aria-hidden="true">
                <Sprout size={20} color="#35A875" />
              </div>
              <div>
                <h3 className="footer-brand-title font-serif-bn">
                  {isBn ? 'অঙ্কুর (Onkur Agro AI)' : 'Onkur Agro AI'}
                </h3>
                <p className="footer-brand-tagline font-cinzel">
                  SOVEREIGN AGRI-INTELLIGENCE
                </p>
              </div>
            </div>

            <p className="footer-about-text font-serif-bn">
              {isBn
                ? 'বাংলাদেশের ক্ষুদ্র ও প্রান্তিক কৃষকদের জন্য এআই-সহায়তাপ্রাপ্ত ফসল স্বাস্থ্য সুরক্ষা, আবহাওয়া-ভিত্তিক স্প্রে পরামর্শ এবং রেফারেন্স বাজার দর সহায়তা প্ল্যাটফর্ম।'
                : 'An AI-assisted agricultural advisory platform supporting Bangladeshi smallholder farmers with crop diagnostics, spray weather guidance, and reference market rates.'}
            </p>

            <div className="footer-scope-note font-serif-bn">
              <Info size={15} className="footer-scope-icon" aria-hidden="true" />
              <span>
                {isBn
                  ? 'তথ্য নোট: এটি একটি এআই-সহায়ক সিদ্ধান্ত সহায়তা প্ল্যাটফর্ম। জটিল বা জরুরি মাঠ সমস্যার ক্ষেত্রে নিকটস্থ উপসহকারী কৃষি কর্মকর্তার পরামর্শ নিন।'
                  : 'Advisory Note: Provides preliminary AI-assisted agronomic support. Consult local agricultural extension officers for critical field decisions.'}
              </span>
            </div>
          </div>

          {/* Right Column: Agricultural Services & Internal Navigation Links */}
          <div className="footer-col-links">
            <h4 className="footer-section-title font-serif-bn">
              <Compass size={16} className="footer-section-icon" aria-hidden="true" />
              <span>{isBn ? 'প্রয়োজনীয় কৃষি সেবা ও লিংক' : 'Agricultural Services & Links'}</span>
            </h4>

            <ul className="footer-links-list footer-links-two-col font-serif-bn">
              {serviceLinks.map((item) => (
                <li key={item.labelEn}>
                  <button
                    type="button"
                    onClick={item.action}
                    className="footer-nav-link"
                  >
                    <span>{isBn ? item.labelBn : item.labelEn}</span>
                    <ArrowUpRight size={14} className="link-arrow" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom Section: Bangladesh Public National Helplines + Copyright */}
        <div className="footer-bottom-section">
          <div className="footer-helpline-card">
            <div className="helpline-card-left">
              <div className="helpline-card-header">
                <span className="helpline-title-inline font-serif-bn">
                  <PhoneCall size={14} aria-hidden="true" />
                  <span>
                    {isBn
                      ? 'বাংলাদেশের সরকারি কৃষি ও জরুরি তথ্যসেবা:'
                      : 'Bangladesh Public Agriculture & Emergency Helplines:'}
                  </span>
                </span>
                <span className="badge-toll-free font-serif-bn">
                  {isBn ? 'জাতীয় হেল্পলাইন' : 'Public Shortcodes'}
                </span>
              </div>
              <span className="helpline-timings font-serif-bn">
                {isBn
                  ? 'সরকারি জাতীয় হেল্পলাইন শর্টকোডসমূহ (অঙ্কুরের নিজস্ব কল সেন্টার বা অফিস ঠিকানা নেই)'
                  : 'Official Bangladesh public helpline shortcodes (Onkur does not operate an office or call center)'}
              </span>
            </div>

            <div className="helpline-numbers-row font-mono">
              <a href="tel:16123" className="helpline-pill">
                {isBn ? '16123 (কৃষি)' : '16123 (Agri)'}
              </a>
              <a href="tel:1090" className="helpline-pill">
                {isBn ? '1090 (দুর্যোগ)' : '1090 (Disaster)'}
              </a>
              <a href="tel:333" className="helpline-pill">
                {isBn ? '333 (নাগরিক সেবা)' : '333 (Citizen)'}
              </a>
            </div>
          </div>

          <div className="footer-bottom-bar font-serif-bn">
            <p>
              &copy; {new Date().getFullYear()} অঙ্কুর (Onkur Agro AI).{' '}
              <span className="text-muted-sub">
                {isBn
                  ? 'সার্বভৌম নির্ভুল কৃষি বুদ্ধিমত্তা — সর্বস্বত্ব সংরক্ষিত।'
                  : 'Sovereign precision agri-intelligence — All rights reserved.'}
              </span>
            </p>
            <p className="footer-country-tag">
              <span className="bd-emblem-dot" aria-hidden="true" />
              <span>{isBn ? 'বাংলাদেশের কৃষকদের জন্য নিবেদিত' : 'Dedicated to Bangladesh Agriculture'}</span>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
