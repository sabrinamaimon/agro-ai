import { useState, useEffect, useCallback } from 'react';
import { Camera, FileText, ChevronLeft, ChevronRight } from 'lucide-react';
import onkurCalligraphy from '../assets/onkur-calligraphy-gold.png';

export default function Hero({ language, setActiveTab }) {
  const [currentSlide, setCurrentSlide] = useState(0);

  const cropsData = [
    {
      nameBn: 'ধান (Rice)',
      nameEn: 'Rice',
      seasonBn: 'বোরো ধান মৌসুম',
      seasonEn: 'Boro Rice Season',
      diseaseBn: 'ব্লাস্ট ও শিথ ব্লাইট শনাক্ত',
      diseaseEn: 'Blast & Sheath Blight Detection',
      accuracyBn: 'এআই রোগ সহায়তা',
      accuracyEn: 'AI Disease Assist',
      bgImg: 'https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&w=2200&q=85',
      headlineBn: 'মাটি থেকে মুঠোয়,<br /><span class="italic text-champagne">ফসলের বিশ্বস্ত অঙ্কুর।</span>',
      headlineEn: 'From Living Soil to Hand,<br /><span class="italic text-champagne">The Trusted Sprout.</span>',
      sublineBn: 'পদ্মা-যমুনার উর্বর পলিমাটির ঐতিহ্য আর আধুনিক কৃত্রিম বুদ্ধিমত্তার সহায়তায় ফসলের রোগ ও পরিচর্যা দিকনির্দেশনা।',
      sublineEn: 'Empowering Bangladeshi farmers with AI plant pathology support, weather spray guidance, and evidence-based crop care across the Bengal delta.',
      scanBtnBn: 'ধানের রোগ স্ক্যান',
      scanBtnEn: 'Scan Rice Pathology'
    },
    {
      nameBn: 'আলু (Potato)',
      nameEn: 'Potato',
      seasonBn: 'রবি আলু চাষাবাদ',
      seasonEn: 'Rabi Potato Harvest',
      diseaseBn: 'লেইট ব্লাইট ও দাদ রোগ স্ক্যান',
      diseaseEn: 'Late Blight & Scab Detection',
      accuracyBn: 'এআই ব্লাইট স্ক্যান',
      accuracyEn: 'AI Blight Scan',
      bgImg: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=2200&q=85',
      headlineBn: 'কুয়াশায় আলুর ব্লাইট রোধে,<br /><span class="italic text-champagne">আধুনিক প্যাথোলজি ভিশন।</span>',
      headlineEn: 'Combating Potato Blight,<br /><span class="italic text-champagne">With Modern Pathology AI.</span>',
      sublineBn: 'কুয়াশায় আলু গাছের আগাম ও নাবি ধসা রোগ প্রাথমিক পর্যায়ে শনাক্ত করে ছত্রাকনাশকের সঠিক মাত্রা নির্ধারণ।',
      sublineEn: 'Detect early and late blight in potato canopies during dense winter fog with precise fungicide guidance.',
      scanBtnBn: 'আলুর রোগ স্ক্যান',
      scanBtnEn: 'Scan Potato Pathology'
    },
    {
      nameBn: 'মরিচ (Chilli)',
      nameEn: 'Chilli',
      seasonBn: 'শীতকালীন সবজি সুরক্ষা',
      seasonEn: 'Winter Vegetable Shield',
      diseaseBn: 'পাতা কোঁকড়ানো ভাইরাস ও পাতায় দাগ',
      diseaseEn: 'Leaf Curl Virus & Leaf Spot',
      accuracyBn: 'এআই লক্ষণ বিশ্লেষণ',
      accuracyEn: 'AI Symptom Scan',
      bgImg: 'https://images.unsplash.com/photo-1518725750399-7a73d335dd8d?auto=format&fit=crop&w=2200&q=85',
      headlineBn: 'মরিচের পাতা কোঁকড়ানো রোধে,<br /><span class="italic text-champagne">সঠিক সময়ে সুরক্ষা।</span>',
      headlineEn: 'Guarding Chilli Fields,<br /><span class="italic text-champagne">Timely Crop Defense.</span>',
      sublineBn: 'সাদা মাছি বাহিত পাতা কোঁকড়ানো ভাইরাস আর পাতার দাগ রোগ পাতার ছবি থেকে শনাক্ত করে মাঠ পর্যায়ের বাস্তবসম্মত পরামর্শ।',
      sublineEn: 'Spot whitefly-borne leaf curl virus and leaf spot from a photo of the leaf, with practical field advice.',
      scanBtnBn: 'মরিচের রোগ স্ক্যান',
      scanBtnEn: 'Scan Chilli Pathology'
    },
    {
      nameBn: 'গম (Wheat)',
      nameEn: 'Wheat',
      seasonBn: 'রবি গম উৎপাদন',
      seasonEn: 'Rabi Wheat Production',
      diseaseBn: 'গমের ব্লাস্ট ও পাতা ঝলসানো',
      diseaseEn: 'Wheat Blast & Leaf Blight',
      accuracyBn: 'এআই ফসল পরীক্ষা',
      accuracyEn: 'AI Crop Check',
      bgImg: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=2200&q=85',
      headlineBn: 'সোনার গমের শিষ,<br /><span class="italic text-champagne">সার্বভৌম খাদ্য নিরাপত্তা।</span>',
      headlineEn: 'Golden Grain Canopies,<br /><span class="italic text-champagne">Sovereign Food Security.</span>',
      sublineBn: 'গমের ব্লাস্ট ও পাতা ঝলসানো রোগ আগেভাগে শনাক্ত করে সঠিক সময়ে ব্যবস্থা নিয়ে সর্বোচ্চ ফলন রক্ষা।',
      sublineEn: 'Catch wheat blast and leaf blight early and act in time to protect the grain yield.',
      scanBtnBn: 'গমের রোগ স্ক্যান',
      scanBtnEn: 'Scan Wheat Pathology'
    },
    {
      nameBn: 'আম (Mango)',
      nameEn: 'Mango',
      seasonBn: 'আমের বাগান সুরক্ষা',
      seasonEn: 'Mango Orchard Care',
      diseaseBn: 'অ্যানথ্রাকনোজ ও পাউডারি মিলডিউ',
      diseaseEn: 'Anthracnose & Powdery Mildew',
      accuracyBn: 'এআই বাগান স্ক্যান',
      accuracyEn: 'AI Orchard Scan',
      bgImg: 'https://images.unsplash.com/photo-1788371844806-6dbff0696caa?auto=format&fit=crop&w=2200&q=85',
      headlineBn: 'আমের মুকুল ও ফল রক্ষায়,<br /><span class="italic text-champagne">সময়মতো রোগ নির্ণয়।</span>',
      headlineEn: 'Protecting Mango Orchards,<br /><span class="italic text-champagne">Timely Disease Detection.</span>',
      sublineBn: 'অ্যানথ্রাকনোজ, পাউডারি মিলডিউসহ আমের ৭টি রোগ ও পোকার আক্রমণ পাতার ছবি থেকে শনাক্ত করে সঠিক স্প্রে পরামর্শ।',
      sublineEn: 'Identify anthracnose, powdery mildew and five more mango diseases and pests from a leaf photo, with the right spray advice.',
      scanBtnBn: 'আমের রোগ স্ক্যান',
      scanBtnEn: 'Scan Mango Pathology'
    }
  ];

  const totalSlides = cropsData.length;

  const nextSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  const prevSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  useEffect(() => {
    const timer = setInterval(() => {
      nextSlide();
    }, 4000);
    return () => clearInterval(timer);
  }, [nextSlide]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowRight') nextSlide();
      if (e.key === 'ArrowLeft') prevSlide();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [nextSlide, prevSlide]);

  const activeCrop = cropsData[currentSlide];

  return (
    <div className="onkur-fullscreen-hero">
      {/* Fullscreen Sliding Track */}
      <div 
        className="hero-slide-track"
        style={{ transform: `translateX(-${currentSlide * 20}%)` }}
      >
        {cropsData.map((crop, idx) => (
          <div 
            key={idx} 
            className={`hero-slide-pane ${idx === currentSlide ? 'active' : ''}`}
          >
            <img 
              src={crop.bgImg} 
              alt={crop.nameEn} 
              className="hero-slide-img" 
            />
            {/* Cinematic Gradient Overlays */}
            <div className="hero-slide-overlay-top" />
            <div className="hero-slide-overlay-left" />
            <div className="hero-slide-overlay-bottom" />
          </div>
        ))}
      </div>

      

      {/* Main Spacious Hero Stage */}
      <div className="hero-stage-content">
        <div className="hero-stage-left">
          {/* Grand Handcrafted Calligraphy */}
          <div className="hero-calligraphy-wrap">
            <img 
              src={onkurCalligraphy} 
              alt="অঙ্কুর ক্যালিগ্রাফি" 
              className="hero-calligraphy-img" 
            />
          </div>

          {/* Dynamic Headline */}
          <div className="hero-headline-block">
            <h1 
              className="hero-main-title font-serif-bn"
              dangerouslySetInnerHTML={{ __html: language === 'bn' ? activeCrop.headlineBn : activeCrop.headlineEn }}
            />
            <p className="hero-main-desc font-serif-bn">
              {language === 'bn' ? activeCrop.sublineBn : activeCrop.sublineEn}
            </p>
          </div>
        </div>

        {/* Bottom Row: Action Capsule + Right Crop Focus Stamp */}
        <div className="hero-stage-bottom-row">
          <div className="hero-action-buttons">
            <button 
              type="button" 
              className="btn-hero-primary"
              onClick={() => setActiveTab('task2')}
            >
              <Camera size={16} />
              <span>{language === 'bn' ? activeCrop.scanBtnBn : activeCrop.scanBtnEn}</span>
            </button>

            <button 
              type="button" 
              className="btn-hero-secondary"
              onClick={() => setActiveTab('task5')}
            >
              <FileText size={15} />
              <span>{language === 'bn' ? 'ডিজিটাল ক্রপ পাসপোর্ট ↗' : 'Digital Crop Passport ↗'}</span>
            </button>
          </div>

          <div className="hero-stage-right-stamp">
            <div className="corner-crop-chip">
              <button 
                type="button" 
                onClick={prevSlide} 
                className="corner-chip-arrow prev" 
                aria-label="Previous Crop"
                title={language === 'bn' ? 'পূর্ববর্তী ফসল' : 'Previous Crop'}
              >
                <ChevronLeft size={16} />
              </button>

              <div className="corner-chip-content">
                <div className="corner-crop-title font-serif-bn">
                  {language === 'bn' ? activeCrop.nameBn : activeCrop.nameEn} • {language === 'bn' ? activeCrop.accuracyBn : activeCrop.accuracyEn}
                </div>
                <div className="corner-crop-pathology">
                  {language === 'bn' ? activeCrop.diseaseBn : activeCrop.diseaseEn}
                </div>
              </div>

              <button 
                type="button" 
                onClick={nextSlide} 
                className="corner-chip-arrow next" 
                aria-label="Next Crop"
                title={language === 'bn' ? 'পরবর্তী ফসল' : 'Next Crop'}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

