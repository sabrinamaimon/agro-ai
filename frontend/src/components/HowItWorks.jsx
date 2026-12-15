import { useState, useEffect, useRef, useCallback } from 'react';
import { CloudSun, ChevronLeft, ChevronRight } from 'lucide-react';
import howItWorksBg from '../assets/how-it-works-bg.png';

export default function HowItWorks({ language = 'bn', setActiveTab }) {
  const totalSteps = 6;
  const [currentStep, setCurrentStep] = useState(0);
  const touchStartX = useRef(0);
  const autoSlideTimerRef = useRef(null);
  const initialDelayTimerRef = useRef(null);
  const hasStartedAutoSlideRef = useRef(false);
  const INITIAL_SLIDE_DELAY = 5000; // 5s before the first slide after scrolling into view
  const SLIDE_DURATION = 3800; // 3.8s per card ultra-smooth transition

  const stepDescriptions = [
    { 
      stepBn: "ধাপ ০১ / ০৬", 
      stepEn: "Step 01 / 06",
      textBn: "ভয়েস ও এআই প্রম্পট চ্যাট দিয়ে যে কোনো জটিল কৃষি সমস্যার কথা মুখে বলে বা লিখে জানান।",
      textEn: "Voice or text-based conversational plant health diagnostic assistant."
    },
    { 
      stepBn: "ধাপ ০২ / ০৬", 
      stepEn: "Step 02 / 06",
      textBn: "পাতার ছবি তুলে বা আপলোড করে এআই-সহায়ক কম্পিউটার ভিশন রোগ বিশ্লেষণ পান।",
      textEn: "Capture or upload leaf canopy photos for AI-assisted computer vision pathology support."
    },
    { 
      stepBn: "ধাপ ০৩ / ০৬", 
      stepEn: "Step 03 / 06",
      textBn: "বাতাস, বৃষ্টি ও তাপমাত্রার আবহাওয়া পূর্বাভাস অনুযায়ী স্প্রে উপযোগিতা যাচাই করুন।",
      textEn: "Weather-forecast spray suitability advisory calibrated by wind, rain, and temperature."
    },
    { 
      stepBn: "ধাপ ০৪ / ০৬", 
      stepEn: "Step 04 / 06",
      textBn: "সরকারি DAM রেফারেন্স পাইকারি বাজারদরের সাথে আপনার প্রাপ্ত অফার তুলনা ও যাচাই করুন।",
      textEn: "Compare your offers against DAM wholesale reference price benchmarks."
    },
    { 
      stepBn: "ধাপ ০৫ / ০৬", 
      stepEn: "Step 05 / 06",
      textBn: "BARC FRG-2024 অনুসারে জমির মাপ ও মাটির শ্রেণিভেদে ইউরিয়া, টিএসপি ও এমওপি সারের পরিসর হিসাব করুন।",
      textEn: "Calculate BARC FRG-2024 balanced Urea, TSP, and MoP fertilizer dosage ranges for your plot."
    },
    { 
      stepBn: "ধাপ ০৬ / ০৬", 
      stepEn: "Step 06 / 06",
      textBn: "এক ক্লিকে ফসলের স্বাস্থ্য ও পরিচর্যার ডিজিটাল ক্রপ পাসপোর্ট সারাংশ PDF আকারে সংরক্ষণ করুন।",
      textEn: "Export an AI-assisted Digital Crop Health Passport summary in PDF with an offline QR snapshot."
    }
  ];

  const [isSectionVisible, setIsSectionVisible] = useState(() => typeof IntersectionObserver === 'undefined');
  const isSectionVisibleRef = useRef(isSectionVisible);
  const isHoveredRef = useRef(false);
  const stageRef = useRef(null);

  const stopAutoSlide = useCallback(() => {
    if (initialDelayTimerRef.current) {
      clearTimeout(initialDelayTimerRef.current);
      initialDelayTimerRef.current = null;
    }
    if (autoSlideTimerRef.current) {
      clearInterval(autoSlideTimerRef.current);
      autoSlideTimerRef.current = null;
    }
  }, []);

  const startInterval = useCallback(() => {
    if (autoSlideTimerRef.current) clearInterval(autoSlideTimerRef.current);
    autoSlideTimerRef.current = setInterval(() => {
      setCurrentStep((prev) => (prev + 1) % totalSteps);
    }, SLIDE_DURATION);
  }, [totalSteps]);

  const startAutoSlide = useCallback(() => {
    stopAutoSlide();
    if (!hasStartedAutoSlideRef.current) {
      initialDelayTimerRef.current = setTimeout(() => {
        initialDelayTimerRef.current = null;
        if (!isSectionVisibleRef.current || isHoveredRef.current) return;
        hasStartedAutoSlideRef.current = true;
        setCurrentStep((prev) => (prev + 1) % totalSteps);
        startInterval();
      }, INITIAL_SLIDE_DELAY);
    } else {
      startInterval();
    }
  }, [stopAutoSlide, startInterval, totalSteps]);

  const syncAutoSlide = useCallback(() => {
    if (isSectionVisibleRef.current && !isHoveredRef.current) {
      if (!autoSlideTimerRef.current && !initialDelayTimerRef.current) {
        startAutoSlide();
      }
    } else {
      stopAutoSlide();
    }
  }, [startAutoSlide, stopAutoSlide]);

  const resetAutoSlideTimer = useCallback(() => {
    hasStartedAutoSlideRef.current = true;
    stopAutoSlide();
    if (isSectionVisibleRef.current && !isHoveredRef.current) {
      startInterval();
    }
  }, [stopAutoSlide, startInterval]);

  const nextStep = useCallback(() => {
    setCurrentStep((prev) => (prev + 1) % totalSteps);
  }, [totalSteps]);

  const prevStep = useCallback(() => {
    setCurrentStep((prev) => (prev - 1 + totalSteps) % totalSteps);
  }, [totalSteps]);

  const goToStep = (idx) => {
    setCurrentStep(idx);
    resetAutoSlideTimer();
  };

  // Auto-Slide Lifecycle: only advance once the cards scroll into view
  // so it always begins cleanly on Menu 02 instead of advancing while on the Hero.
  useEffect(() => {
    isSectionVisibleRef.current = isSectionVisible;
    syncAutoSlide();
    return () => stopAutoSlide();
  }, [isSectionVisible, syncAutoSlide, stopAutoSlide]);

  // Touch Swipe Handlers
  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {
    const diffX = e.changedTouches[0].clientX - touchStartX.current;
    if (diffX < -40) {
      nextStep();
      resetAutoSlideTimer();
    } else if (diffX > 40) {
      prevStep();
      resetAutoSlideTimer();
    }
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowRight') {
        nextStep();
        resetAutoSlideTimer();
      } else if (e.key === 'ArrowLeft') {
        prevStep();
        resetAutoSlideTimer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [nextStep, prevStep, resetAutoSlideTimer]);

  // IntersectionObserver for soft-focus scroll reveal
  const sectionRef = useRef(null);
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-focus');
        } else if (entry.boundingClientRect.top > window.innerHeight * 0.75) {
          entry.target.classList.remove('in-focus');
        }
      });
    }, { 
      threshold: 0.05,
      rootMargin: '0px 0px -20px 0px' 
    });

    const elements = sectionRef.current?.querySelectorAll('.reveal-focus');
    elements?.forEach((el) => observer.observe(el));

    const stageEl = stageRef.current;
    const visibilityObserver = stageEl && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          ([entry]) => setIsSectionVisible(Boolean(entry?.isIntersecting)),
          { threshold: 0.15 }
        )
      : null;
    if (stageEl && visibilityObserver) {
      visibilityObserver.observe(stageEl);
    }

    return () => {
      observer.disconnect();
      visibilityObserver?.disconnect();
    };
  }, []);

  return (
    <section 
      id="how-it-works" 
      ref={sectionRef} 
      className="how-it-works-section"
    >
      {/* Sleek Visual Sheet Handle Indicating Bottom-to-Top Layer */}
      <div className="hiw-sheet-handle-wrap">
        <div className="hiw-sheet-handle-bar" />
      </div>

      {/* Background Paddy Harvest Image Layer with Backdrop Blur */}
      <div className="hiw-backdrop-layer">
        <img 
          src={howItWorksBg} 
          alt="কৃষকের সোনালী ধান কাটা" 
          className="hiw-backdrop-img"
        />
        <div className="hiw-backdrop-overlay" />
        <div className="hiw-backdrop-fade-top" />
        <div className="hiw-backdrop-fade-bottom" />
      </div>

      <div className="hiw-content-container">
        
        {/* Section Header (Reveals from Below into Focus) */}
        <div className="reveal-focus hiw-header-block">
          <h2 className="hiw-main-heading font-serif-bn">
            {language === 'bn' 
              ? 'কোন সমস্যার জন্য কোথায় ক্লিক করবেন?' 
              : 'Where to Click for Which Problem?'}
          </h2>

          <p className="hiw-sub-desc font-serif-bn">
            {language === 'bn' 
              ? 'কার্ডগুলো স্বয়ংক্রিয়ভাবে ডান থেকে বামে স্লাইড হচ্ছে। মাউস রাখলে থামবে, যেকোনো কার্ডে ক্লিক করে সরাসরি ফিচারটিতে প্রবেশ করুন।'
              : 'Cards automatically slide right to left. Hover to pause, click any card to directly open the feature.'}
          </p>
        </div>

        {/* 3D Coverflow Stage (Reveals from Below into Focus) */}
        <div className="reveal-focus hiw-coverflow-wrapper">
          <div 
            ref={stageRef}
            className="coverflow-stage" 
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onPointerOver={(e) => {
              if (e.pointerType !== 'mouse') return;
              if (e.target instanceof Element && e.target.closest('.coverflow-card')) {
                isHoveredRef.current = true;
                stopAutoSlide();
              }
            }}
            onPointerOut={(e) => {
              if (e.pointerType !== 'mouse') return;
              const related = e.relatedTarget;
              if (!(related instanceof Element) || !related.closest('.coverflow-card')) {
                isHoveredRef.current = false;
                syncAutoSlide();
              }
            }}
          >
            
            {/* ================= CARD 1: Voice & AI Prompt ================= */}
            <div 
              className={`coverflow-card ${getCardPositionClass(0, currentStep, totalSteps)}`} 
              onClick={() => (currentStep === 0 ? setActiveTab('task1') : goToStep(0))}
            >
              <div className="card-top-content">
                <div className="card-header-tag">
                  <span className="card-step-badge font-mono">
                    {language === 'bn' ? 'মেন্যু ০২' : 'Menu 02'}
                  </span>
                  <span className="card-menu-label font-serif-bn">
                    {language === 'bn' ? 'ভয়েস ও এআই চ্যাট' : 'Voice & AI Chat'}
                  </span>
                </div>

                <div className="card-problem-box">
                  <span className="card-problem-title font-serif-bn">
                    ⚠️ {language === 'bn' ? 'কোন সমস্যার জন্য?' : 'For Which Problem?'}
                  </span>
                  <p className="card-problem-text font-serif-bn">
                    {language === 'bn' 
                      ? 'কীটপতঙ্গ, পাতা হলুদ হওয়া বা যে কোনো অজানা রোগ মুখে বলে বা লিখে পরামর্শ নিতে।'
                      : 'Ask questions about pests, yellowing leaves, or unknown symptoms via voice or text.'}
                  </p>
                </div>

                {/* Simulated In-App UI */}
                <div className="mock-ui-box">
                  <div className="mock-ui-header font-mono">
                    <span>AI Prompt Chat</span>
                    <span className="text-emerald-status">● Live Mic</span>
                  </div>
                  <div className="mock-chat-bubble user">
                    <p className="font-serif-bn">
                      {language === 'bn' ? '"ধানের পাতা শুকিয়ে বাদামি চোখা দাগ হচ্ছে, কী স্প্রে করব?"' : '"Brown lesions on paddy leaves, what spray is safe?"'}
                    </p>
                  </div>
                  <div className="mock-chat-bubble bot">
                    <div className="mock-bot-text font-serif-bn">
                      <strong>{language === 'bn' ? 'শনাক্ত: ধানের ব্লাস্ট রোগ' : 'Detected: Rice Blast'}</strong>
                      <span>{language === 'bn' ? 'ট্রাইসাইক্লাজোল ৭৫% ০.৭৫ গ্রাম/লিটারে স্প্রে করুন।' : 'Spray Tricyclazole 75% WP @ 0.75g/L.'}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="card-action-bar">
                <div className="card-click-guide">
                  <strong className="font-serif-bn">
                    {language === 'bn' ? 'কোথায় ক্লিক করবেন?' : 'Where to click?'}
                  </strong>
                  <p className="font-serif-bn">
                    {language === 'bn' 
                      ? 'মেন্যু থেকে "ভয়েস ও এআই চ্যাট" (০২) চাপুন। মাইকে কথা বলুন বা লিখুন।'
                      : 'Open "Voice & AI Chat" (02) in Menu. Speak into mic or type your question.'}
                  </p>
                </div>
                <button 
                  type="button" 
                  className="btn-card-launch"
                  onClick={(e) => { e.stopPropagation(); setActiveTab('task1'); }}
                >
                  <span className="font-serif-bn">{language === 'bn' ? 'এখনই ব্যবহার করুন' : 'Launch Feature'}</span>
                  <span>↗</span>
                </button>
              </div>
            </div>

            {/* ================= CARD 2: Camera Leaf Scanner ================= */}
            <div 
              className={`coverflow-card ${getCardPositionClass(1, currentStep, totalSteps)}`} 
              onClick={() => (currentStep === 1 ? setActiveTab('task2') : goToStep(1))}
            >
              <div className="card-top-content">
                <div className="card-header-tag">
                  <span className="card-step-badge font-mono">
                    {language === 'bn' ? 'মেন্যু ০৩' : 'Menu 03'}
                  </span>
                  <span className="card-menu-label font-serif-bn">
                    {language === 'bn' ? 'এআই রোগ নির্ণয়' : 'Disease Scan'}
                  </span>
                </div>

                <div className="card-problem-box">
                  <span className="card-problem-title font-serif-bn">
                    ⚠️ {language === 'bn' ? 'কোন সমস্যার জন্য?' : 'For Which Problem?'}
                  </span>
                  <p className="card-problem-text font-serif-bn">
                    {language === 'bn' 
                      ? 'পাতার দাগ, পোকার ক্ষতি বা পচনের স্পষ্ট ছবি দিয়ে দ্রুত প্রাথমিক রোগ বিশ্লেষণ পেতে।'
                      : 'Upload leaf lesion, hole, or rot photos for preliminary AI pathology analysis.'}
                  </p>
                </div>

                {/* Simulated In-App Viewfinder */}
                <div className="mock-scanner-box">
                  <img 
                    src="https://images.unsplash.com/photo-1592841200221-a6898f307baa?auto=format&fit=crop&w=600&q=80" 
                    alt="Scanner Preview" 
                    className="mock-scanner-img"
                  />
                  <div className="mock-scanner-header font-mono">
                    <span>SAMPLE VIEW</span>
                    <span className="mock-badge-accuracy">AI Assist</span>
                  </div>
                  <div className="mock-reticle">
                    <span className="font-serif-bn">
                      {language === 'bn' ? 'আক্রান্ত পাতা ফ্রেমে রাখুন' : 'Align Infected Leaf'}
                    </span>
                  </div>
                  <div className="mock-detected-pill font-serif-bn">
                    <span>{language === 'bn' ? 'টমেটো: লিফ কার্ল ভাইরাস' : 'Tomato: Leaf Curl Virus'}</span>
                    <span className="text-emerald-status font-bold">{language === 'bn' ? 'শনাক্ত ✓' : 'Detected ✓'}</span>
                  </div>
                </div>
              </div>

              <div className="card-action-bar">
                <div className="card-click-guide">
                  <strong className="font-serif-bn">
                    {language === 'bn' ? 'কোথায় ক্লিক করবেন?' : 'Where to click?'}
                  </strong>
                  <p className="font-serif-bn">
                    {language === 'bn' 
                      ? 'মেন্যু থেকে "এআই রোগ নির্ণয়" (০৩) ট্যাবে যান। ক্যামেরা দিয়ে সরাসরি ছবি তুলুন।'
                      : 'Open "Disease Scan" (03) in Menu. Tap camera or upload a leaf photo.'}
                  </p>
                </div>
                <button 
                  type="button" 
                  className="btn-card-launch"
                  onClick={(e) => { e.stopPropagation(); setActiveTab('task2'); }}
                >
                  <span className="font-serif-bn">{language === 'bn' ? 'এখনই ব্যবহার করুন' : 'Launch Feature'}</span>
                  <span>↗</span>
                </button>
              </div>
            </div>

            {/* ================= CARD 3: Weather & Advisory ================= */}
            <div 
              className={`coverflow-card ${getCardPositionClass(2, currentStep, totalSteps)}`} 
              onClick={() => (currentStep === 2 ? setActiveTab('task3') : goToStep(2))}
            >
              <div className="card-top-content">
                <div className="card-header-tag">
                  <span className="card-step-badge font-mono">
                    {language === 'bn' ? 'মেন্যু ০৪' : 'Menu 04'}
                  </span>
                  <span className="card-menu-label font-serif-bn">
                    {language === 'bn' ? 'আবহাওয়া ও স্প্রে' : 'Weather & Spray'}
                  </span>
                </div>

                <div className="card-problem-box">
                  <span className="card-problem-title font-serif-bn">
                    ⚠️ {language === 'bn' ? 'কোন সমস্যার জন্য?' : 'For Which Problem?'}
                  </span>
                  <p className="card-problem-text font-serif-bn">
                    {language === 'bn' 
                      ? 'বৃষ্টি, ঝড় বা তীব্র বাতাসে স্প্রে ধুয়ে যাওয়া ও অপচয় বন্ধ করতে সঠিক সময় জানতে।'
                      : 'Prevent pesticide wash-off and chemical waste during rain, heavy fog or high winds.'}
                  </p>
                </div>

                <div className="mock-weather-box">
                  <div className="mock-weather-header font-mono">
                    <span>Bogura Forecast</span>
                    <span className="text-gold">GPS: 24.84° N</span>
                  </div>
                  <div className="mock-spray-dial">
                    <CloudSun size={26} className="text-emerald-status" />
                    <div>
                      <strong className="font-serif-bn text-emerald-status block">
                        {language === 'bn' ? 'আজ স্প্রে করা নিরাপদ (Optimal)' : 'Safe Spray Window (Optimal)'}
                      </strong>
                      <span className="font-serif-bn text-muted-sub">
                        {language === 'bn' ? 'বাতাস: ৭ কিমি/ঘণ্টা • আর্দ্রতা: ৬৫%' : 'Wind: 7 km/h • Humidity: 65%'}
                      </span>
                    </div>
                  </div>
                  <div className="mock-forecast-row font-serif-bn">
                    <div className="mock-forecast-item">{language === 'bn' ? 'আজ: রোদ' : 'Today: Clear'}</div>
                    <div className="mock-forecast-item">{language === 'bn' ? 'কাল: কুয়াশা' : 'Tomorrow: Fog'}</div>
                    <div className="mock-forecast-item alert">{language === 'bn' ? 'পরশু: বৃষ্টি' : 'Day 3: Rain'}</div>
                  </div>
                </div>
              </div>

              <div className="card-action-bar">
                <div className="card-click-guide">
                  <strong className="font-serif-bn">
                    {language === 'bn' ? 'কোথায় ক্লিক করবেন?' : 'Where to click?'}
                  </strong>
                  <p className="font-serif-bn">
                    {language === 'bn' 
                      ? 'মেন্যু থেকে "আবহাওয়া ও স্প্রে" (০৪) ট্যাবে ক্লিক করে স্প্রে সতর্কতা দেখুন।'
                      : 'Open "Weather & Spray" (04) in Menu to review spray suitability guidance.'}
                  </p>
                </div>
                <button 
                  type="button" 
                  className="btn-card-launch"
                  onClick={(e) => { e.stopPropagation(); setActiveTab('task3'); }}
                >
                  <span className="font-serif-bn">{language === 'bn' ? 'এখনই ব্যবহার করুন' : 'Launch Feature'}</span>
                  <span>↗</span>
                </button>
              </div>
            </div>

            {/* ================= CARD 4: Mandi Market Prices ================= */}
            <div 
              className={`coverflow-card ${getCardPositionClass(3, currentStep, totalSteps)}`} 
              onClick={() => (currentStep === 3 ? setActiveTab('task4') : goToStep(3))}
            >
              <div className="card-top-content">
                <div className="card-header-tag">
                  <span className="card-step-badge font-mono">
                    {language === 'bn' ? 'মেন্যু ০৫' : 'Menu 05'}
                  </span>
                  <span className="card-menu-label font-serif-bn">
                    {language === 'bn' ? '৳ শস্যের বাজার দর' : '৳ Market Prices'}
                  </span>
                </div>

                <div className="card-problem-box">
                  <span className="card-problem-title font-serif-bn">
                    ⚠️ {language === 'bn' ? 'কোন সমস্যার জন্য?' : 'For Which Problem?'}
                  </span>
                  <p className="card-problem-text font-serif-bn">
                    {language === 'bn' 
                      ? 'সরকারি DAM রেফারেন্স পাইকারি বেঞ্চমার্কের সাথে আপনার প্রাপ্ত অফারের তুলনা করতে।'
                      : 'Compare buyer offers against DAM wholesale reference price benchmarks.'}
                  </p>
                </div>

                <div className="mock-price-box">
                  <div className="mock-price-header font-serif-bn">
                    <span>{language === 'bn' ? 'বগুড়া রেফারেন্স বেঞ্চমার্ক' : 'Bogura Reference Rate'}</span>
                    <span className="mock-price-badge font-mono">DAM REF</span>
                  </div>
                  <div className="mock-price-highlight">
                    <div>
                      <span className="font-serif-bn text-muted-sub block text-xs">
                        {language === 'bn' ? 'ব্রি-২৮ ধান (প্রতি মণ):' : 'BR-28 Paddy (per maund):'}
                      </span>
                      <strong className="font-mono text-gold text-base">
                        {language === 'bn' ? '৳ ১,৩২০ - ১,৩৭০' : '৳ 1,320 - 1,370'}
                      </strong>
                    </div>
                    <span className="mock-demand-tag font-serif-bn">
                      {language === 'bn' ? 'চাহিদা বেশি ↑' : 'High Demand ↑'}
                    </span>
                  </div>
                  <p className="mock-price-tip font-serif-bn">
                    {language === 'bn' 
                      ? 'পরামর্শ: পাশের মোকামে বিক্রি করলে মণপ্রতি ৫০ টাকা বেশি মুনাফা হবে।'
                      : 'Tip: Selling in Shibganj mandi yields 50 BDT/maund higher return.'}
                  </p>
                </div>
              </div>

              <div className="card-action-bar">
                <div className="card-click-guide">
                  <strong className="font-serif-bn">
                    {language === 'bn' ? 'কোথায় ক্লিক করবেন?' : 'Where to click?'}
                  </strong>
                  <p className="font-serif-bn">
                    {language === 'bn' 
                      ? 'মেন্যু থেকে "শস্যের বাজার দর" (০৫) ট্যাবে গিয়ে আপনার জেলা ও ফসল দেখুন।'
                      : 'Open "Market Prices" (05) in Menu. Select your district and crop.'}
                  </p>
                </div>
                <button 
                  type="button" 
                  className="btn-card-launch"
                  onClick={(e) => { e.stopPropagation(); setActiveTab('task4'); }}
                >
                  <span className="font-serif-bn">{language === 'bn' ? 'এখনই ব্যবহার করুন' : 'Launch Feature'}</span>
                  <span>↗</span>
                </button>
              </div>
            </div>

            {/* ================= CARD 5: Fertilizer Calculator ================= */}
            <div 
              className={`coverflow-card ${getCardPositionClass(4, currentStep, totalSteps)}`} 
              onClick={() => (currentStep === 4 ? setActiveTab('fertilizer') : goToStep(4))}
            >
              <div className="card-top-content">
                <div className="card-header-tag">
                  <span className="card-step-badge font-mono">
                    {language === 'bn' ? 'মেন্যু ০৬' : 'Menu 06'}
                  </span>
                  <span className="card-menu-label font-serif-bn">
                    {language === 'bn' ? 'সার ক্যালকুলেটর' : 'Fertilizer Calc'}
                  </span>
                </div>

                <div className="card-problem-box">
                  <span className="card-problem-title font-serif-bn">
                    ⚠️ {language === 'bn' ? 'কোন সমস্যার জন্য?' : 'For Which Problem?'}
                  </span>
                  <p className="card-problem-text font-serif-bn">
                    {language === 'bn' 
                      ? 'অতিরিক্ত সার দিয়ে মাটির ক্ষতি ও অর্থ অপচয় না করে BARC FRG-2024 টেবিল অনুযায়ী সুষম সারের পরিসর জানতে।'
                      : 'Calculate BARC FRG-2024 table-based fertilizer dosage ranges for your plot size.'}
                  </p>
                </div>

                <div className="mock-fertilizer-box">
                  <div className="mock-fert-header font-serif-bn">
                    <span>{language === 'bn' ? 'ধানের জমি: ৩৩ শতাংশ (১ বিঘা)' : 'Paddy Field: 33 Decimals (1 Bigha)'}</span>
                  </div>
                  <div className="mock-fert-grid font-mono">
                    <div className="mock-fert-col">
                      <span className="font-serif-bn">{language === 'bn' ? 'ইউরিয়া' : 'Urea'}</span>
                      <strong>{language === 'bn' ? '৩৫ কেজি' : '35 kg'}</strong>
                    </div>
                    <div className="mock-fert-col">
                      <span className="font-serif-bn">{language === 'bn' ? 'টিএসপি' : 'TSP'}</span>
                      <strong>{language === 'bn' ? '১৮ কেজি' : '18 kg'}</strong>
                    </div>
                    <div className="mock-fert-col">
                      <span className="font-serif-bn">{language === 'bn' ? 'এমওপি' : 'MoP'}</span>
                      <strong>{language === 'bn' ? '২০ কেজি' : '20 kg'}</strong>
                    </div>
                  </div>
                  <div className="mock-fert-note font-serif-bn text-emerald-status">
                    ✓ {language === 'bn' ? 'পরিমিত ইউরিয়া প্রয়োগে ব্লাস্ট রোগ প্রতিরোধ সহজ হয়।' : 'Calibrated Urea helps suppress blast fungus.'}
                  </div>
                </div>
              </div>

              <div className="card-action-bar">
                <div className="card-click-guide">
                  <strong className="font-serif-bn">
                    {language === 'bn' ? 'কোথায় ক্লিক করবেন?' : 'Where to click?'}
                  </strong>
                  <p className="font-serif-bn">
                    {language === 'bn' 
                      ? '"সার ক্যালকুলেটর" (০৬)-এ গিয়ে জমির শতাংশ লিখে হিসাব বোতাম চাপুন।'
                      : 'Open "Fertilizer Calc" (06), enter decimals, and tap calculate.'}
                  </p>
                </div>
                <button 
                  type="button" 
                  className="btn-card-launch"
                  onClick={(e) => { e.stopPropagation(); setActiveTab('fertilizer'); }}
                >
                  <span className="font-serif-bn">{language === 'bn' ? 'এখনই ব্যবহার করুন' : 'Launch Feature'}</span>
                  <span>↗</span>
                </button>
              </div>
            </div>

            {/* ================= CARD 6: Digital Crop Passport ================= */}
            <div 
              className={`coverflow-card ${getCardPositionClass(5, currentStep, totalSteps)}`} 
              onClick={() => (currentStep === 5 ? setActiveTab('task5') : goToStep(5))}
            >
              <div className="card-top-content">
                <div className="card-header-tag">
                  <span className="card-step-badge font-mono">
                    {language === 'bn' ? 'মেন্যু ০৭' : 'Menu 07'}
                  </span>
                  <span className="card-menu-label font-serif-bn">
                    {language === 'bn' ? 'ডিজিটাল ক্রপ পাসপোর্ট' : 'Crop Passport'}
                  </span>
                </div>

                <div className="card-problem-box">
                  <span className="card-problem-title font-serif-bn">
                    ⚠️ {language === 'bn' ? 'কোন সমস্যার জন্য?' : 'For Which Problem?'}
                  </span>
                  <p className="card-problem-text font-serif-bn">
                    {language === 'bn' 
                      ? 'সব তথ্য এক পাতায় নিয়ে ফসলের স্বাস্থ্য ও পরিচর্যার ডিজিটাল পাসপোর্ট সারাংশ PDF সংরক্ষণ করতে।'
                      : 'Save an AI-assisted crop diagnostic summary and spray record in portable PDF format.'}
                  </p>
                </div>

                <div className="mock-passport-box">
                  <div className="mock-pass-header font-cinzel">
                    <span>CROP PASSPORT #9842</span>
                    <span className="text-emerald-status font-mono">SNAPSHOT</span>
                  </div>
                  <div className="mock-pass-body font-serif-bn">
                    <div className="mock-qr-code">
                      <div className="mock-qr-grid">
                        <div className="b" /><div className="b" /><div className="w" />
                        <div className="w" /><div className="b" /><div className="b" />
                        <div className="b" /><div className="w" /><div className="b" />
                      </div>
                    </div>
                    <div className="mock-pass-meta">
                      <strong>{language === 'bn' ? 'ধান — এআই স্বাস্থ্য রেকর্ড নমুনা' : 'Paddy — AI Health Record Sample'}</strong>
                      <span>{language === 'bn' ? 'আংশিক মাঠ পরিচর্যা সারাংশ' : 'Advisory Summary Snapshot'}</span>
                      <span className="text-gold">{language === 'bn' ? 'সরকারি সনদ নয়' : 'Advisory Record Only'}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="card-action-bar">
                <div className="card-click-guide">
                  <strong className="font-serif-bn">
                    {language === 'bn' ? 'কোথায় ক্লিক করবেন?' : 'Where to click?'}
                  </strong>
                  <p className="font-serif-bn">
                    {language === 'bn' 
                      ? 'মেন্যু থেকে "ডিজিটাল ক্রপ পাসপোর্ট" (০৭) চাপুন। এক ক্লিকেই সারাংশ PDF ডাউনলোড করুন।'
                      : 'Open "Crop Passport" (07) in Menu. Download a summary PDF in 1 click.'}
                  </p>
                </div>
                <button 
                  type="button" 
                  className="btn-card-launch"
                  onClick={(e) => { e.stopPropagation(); setActiveTab('task5'); }}
                >
                  <span className="font-serif-bn">{language === 'bn' ? 'এখনই ব্যবহার করুন' : 'Launch Feature'}</span>
                  <span>↗</span>
                </button>
              </div>
            </div>

          </div>
        </div>

        {/* Navigation Controls: Arrows, Dots, Play/Pause */}
        <div className="reveal-focus hiw-controls-row">
          <button 
            type="button" 
            className="btn-hiw-nav" 
            onClick={() => {
              prevStep();
              resetAutoSlideTimer();
            }}
            aria-label="Previous Feature"
            title={language === 'bn' ? 'পূর্ববর্তী ফিচার' : 'Previous Feature'}
          >
            <ChevronLeft size={18} />
          </button>

          <div className="hiw-indicators-group">
            {stepDescriptions.map((_, idx) => (
              <button
                key={idx}
                type="button"
                className={`hiw-dot-indicator ${idx === currentStep ? 'active' : ''}`}
                onClick={() => goToStep(idx)}
                aria-label={`Go to feature ${idx + 1}`}
                title={language === 'bn' ? `ফিচার ০${idx + 1}` : `Feature 0${idx + 1}`}
              />
            ))}
          </div>

          <button 
            type="button" 
            className="btn-hiw-nav" 
            onClick={() => {
              nextStep();
              resetAutoSlideTimer();
            }}
            aria-label="Next Feature"
            title={language === 'bn' ? 'পরবর্তী ফিচার' : 'Next Feature'}
          >
            <ChevronRight size={18} />
          </button>
        </div>

        {/* Active Step Detail Caption Underneath Stage */}
        <div className="reveal-focus hiw-caption-box font-serif-bn">
          <span className="hiw-caption-number font-mono">
            {language === 'bn' ? stepDescriptions[currentStep].stepBn : stepDescriptions[currentStep].stepEn} :
          </span>
          <span className="hiw-caption-text">
            {language === 'bn' ? stepDescriptions[currentStep].textBn : stepDescriptions[currentStep].textEn}
          </span>
        </div>

      </div>
    </section>
  );
}

// Helper function to calculate 3D Coverflow positioning classes
function getCardPositionClass(cardIndex, currentStep, totalSteps) {
  const diff = (cardIndex - currentStep + totalSteps) % totalSteps;
  let relativePos = diff;
  if (diff > totalSteps / 2) {
    relativePos = diff - totalSteps;
  }

  if (relativePos === 0) return 'is-active';
  if (relativePos === -1) return 'pos-left-1';
  if (relativePos === -2) return 'pos-left-2';
  if (relativePos === 1) return 'pos-right-1';
  if (relativePos === 2) return 'pos-right-2';
  return 'pos-hidden';
}
