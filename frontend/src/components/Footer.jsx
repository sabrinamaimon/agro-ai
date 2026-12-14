import { Sprout, MapPin, Mail, Compass, ArrowUpRight, PhoneCall } from 'lucide-react';

export default function Footer({ language = 'bn', activeTab = 'home', setActiveTab }) {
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
      labelBn: 'রোগ-শনাক্তকরণ মডেলের নির্ভুলতা ও ডেটাসেট',
      labelEn: 'Disease Model Accuracy & Datasets',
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

          {/* Left Column: Organization Identity, Description, Address & Official Contact */}
          <div className="footer-col-identity">
            <div className="footer-brand-header">
              <div className="footer-brand-logo-icon" aria-hidden="true">
                <Sprout size={20} color="#35A875" />
              </div>
              <div>
                <h3 className="footer-brand-title font-serif-bn">
                  {language === 'bn' ? 'অঙ্কুর (Onkur Agro AI)' : 'Onkur Agro AI'}
                </h3>
                <p className="footer-brand-tagline font-cinzel">
                  SOVEREIGN AGRI-INTELLIGENCE
                </p>
              </div>
            </div>

            <p className="footer-about-text font-serif-bn">
              {language === 'bn'
                ? 'বাংলাদেশের ক্ষুদ্র ও প্রান্তিক কৃষকদের জন্য ডেডিকেটেড কৃত্রিম বুদ্ধিমত্তা চালিত শস্য স্বাস্থ্য সুরক্ষা ও সিদ্ধান্ত সহায়তাকারী প্ল্যাটফর্ম।'
                : 'Sovereign precision agri-intelligence platform dedicated to smallholder growers across Bangladesh.'}
            </p>

            <div className="footer-contact-details font-serif-bn">
              <div className="footer-contact-row">
                <MapPin size={16} className="contact-icon-svg" aria-hidden="true" />
                <span>
                  {language === 'bn'
                    ? 'কৃষি গবেষণা ও সম্প্রসারণ কেন্দ্র, খামারবাড়ি, ফার্মগেট, ঢাকা-১২১৫'
                    : 'Agri Research & Extension Center, Khamarbari, Farmgate, Dhaka-1215'}
                </span>
              </div>
              <div className="footer-contact-row">
                <Mail size={16} className="contact-icon-svg" aria-hidden="true" />
                <a
                  href="mailto:support@onkur.ag"
                  className="footer-email-link font-mono"
                >
                  support@onkur.ag
                </a>
              </div>
            </div>
          </div>

          {/* Right Column: Agricultural Services & Internal Navigation Links */}
          <div className="footer-col-links">
            <h4 className="footer-section-title font-serif-bn">
              <Compass size={16} className="footer-section-icon" aria-hidden="true" />
              <span>{language === 'bn' ? 'প্রয়োজনীয় কৃষি সেবা ও লিংক' : 'Agricultural Services & Links'}</span>
            </h4>

            <ul className="footer-links-list footer-links-two-col font-serif-bn">
              {serviceLinks.map((item) => (
                <li key={item.labelEn}>
                  <button
                    type="button"
                    onClick={item.action}
                    className="footer-nav-link"
                  >
                    <span>{language === 'bn' ? item.labelBn : item.labelEn}</span>
                    <ArrowUpRight size={14} className="link-arrow" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>

        </div>

        {/* Bottom Section: Verified Farmer Helpline Strip + Copyright + Bangladesh Statement */}
        <div className="footer-bottom-section">
          <div className="footer-helpline-card">
            <div className="helpline-card-left">
              <div className="helpline-card-header">
                <span className="helpline-title-inline font-serif-bn">
                  <PhoneCall size={14} aria-hidden="true" />
                  <span>{language === 'bn' ? 'সরকারি কৃষি ও জরুরি সহায়তা লাইন:' : 'Verified Farmer & Emergency Helplines:'}</span>
                </span>
                <span className="badge-toll-free font-serif-bn">
                  {language === 'bn' ? 'টোল-ফ্রি' : 'Toll-Free'}
                </span>
              </div>
              <span className="helpline-timings font-serif-bn">
                {language === 'bn'
                  ? 'সার্বক্ষণিক এআই সমাধান ও কৃষি কল সেন্টার: সকাল ৯টা - বিকাল ৫টা'
                  : '24/7 AI diagnosis & Call Center: 9:00 AM - 5:00 PM'}
              </span>
            </div>

            <div className="helpline-numbers-row font-mono">
              <a href="tel:16123" className="helpline-pill">
                {language === 'bn' ? '16123 (কৃষি)' : '16123 (Agri)'}
              </a>
              <a href="tel:1090" className="helpline-pill">
                {language === 'bn' ? '1090 (দুর্যোগ)' : '1090 (Disaster)'}
              </a>
              <a href="tel:333" className="helpline-pill">
                {language === 'bn' ? '333 (নাগরিক সেবা)' : '333 (Citizen)'}
              </a>
            </div>
          </div>

          <div className="footer-bottom-bar font-serif-bn">
            <p>
              &copy; {new Date().getFullYear()} অঙ্কুর (Onkur Agro AI).{' '}
              <span className="text-muted-sub">
                {language === 'bn'
                  ? 'সার্বভৌম নির্ভুল কৃষি বুদ্ধিমত্তা — সর্বস্বত্ব সংরক্ষিত।'
                  : 'Sovereign precision agri-intelligence — All rights reserved.'}
              </span>
            </p>
            <p className="footer-country-tag">
              <span className="bd-emblem-dot" aria-hidden="true" />
              <span>{language === 'bn' ? 'বাংলাদেশের কৃষকদের জন্য নিবেদিত' : 'Dedicated to Bangladesh Agriculture'}</span>
            </p>
          </div>
        </div>

      </div>
    </footer>
  );
}
