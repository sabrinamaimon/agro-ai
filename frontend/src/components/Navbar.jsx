import { useState, useEffect, useRef } from 'react';
import {
  Home,
  Camera,
  CloudRain,
  TrendingUp,
  FileText,
  Calculator,
  MessageSquare,
  MapPin,
  X,
  ArrowLeft,
  ChevronDown,
  Globe,
  PhoneCall
} from 'lucide-react';
import onkurLogo from '../assets/onkur-logo.png';
import { findNearestDistrict } from '../data/bangladeshDistricts';

export default function Navbar({
  language,
  setLanguage,
  activeTab,
  setActiveTab,
  gpsLocation,
  onOpenGpsModal
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreContainerRef = useRef(null);
  const menuTriggerRef = useRef(null);
  const drawerCloseRef = useRef(null);
  const wasMenuOpenRef = useRef(false);

  const navItems = [
    { id: 'home', labelBn: 'হোম ও মাঠ পরিচিতি', labelEn: 'Home & Estate', icon: Home },
    { id: 'aichat', labelBn: 'ভয়েস ও এআই চ্যাট', labelEn: 'Voice & AI Chat', icon: MessageSquare },
    { id: 'task2', labelBn: 'এআই রোগ নির্ণয়', labelEn: 'Disease Scan', icon: Camera },
    { id: 'task3', labelBn: 'আবহাওয়া ও স্প্রে', labelEn: 'Weather & Spray', icon: CloudRain },
    { id: 'task4', labelBn: '৳ শস্যের বাজার দর', labelEn: '৳ Market Prices', icon: TrendingUp },
    { id: 'fertilizer', labelBn: 'সার ও সেচ ক্যালকুলেটর', labelEn: 'Fertilizer Calc', icon: Calculator },
    { id: 'task5', labelBn: 'ডিজিটাল ক্রপ পাসপোর্ট', labelEn: 'Crop Passport', icon: FileText }
  ];

  const isItemActive = (itemId) =>
    activeTab === itemId || (itemId === 'aichat' && activeTab === 'task1');

  const isMoreActive = navItems.slice(3).some((item) => isItemActive(item.id));
  const isTabletMoreActive = navItems.slice(4).some((item) => isItemActive(item.id));

  const getLocationDisplay = (gps, lang) => {
    if (!gps) return lang === 'bn' ? 'মাঠের লোকেশন নির্বাচন' : 'Set Field Location';
    const localized = lang === 'en' ? (gps.areaNameEn || gps.areaName || '') : (gps.areaName || gps.areaNameEn || '');
    if (localized && !localized.includes('জিপিএস') && !localized.includes('GPS') && !localized.includes('°')) {
      return localized;
    }
    if (gps.lat && gps.lon) {
      const nearest = findNearestDistrict(gps.lat, gps.lon);
      return lang === 'bn' ? `${nearest.nameBn} অঞ্চল` : `${nearest.nameEn} Hub`;
    }
    if (gps.district && !gps.district.includes('°') && !gps.district.includes('জিপিএস')) {
      return lang === 'bn' ? `${gps.district} অঞ্চল` : `${gps.district} Hub`;
    }
    return lang === 'bn' ? 'মাঠের লোকেশন নির্বাচন' : 'Set Field Location';
  };

  const locationDisplay = getLocationDisplay(gpsLocation, language);
  const isHome = activeTab === 'home';

  const canGoBack = typeof window !== 'undefined' &&
    window.history.state &&
    typeof window.history.state.index === 'number' &&
    window.history.state.index > 0;

  const handleNavBack = () => {
    if (canGoBack) {
      window.history.back();
    } else {
      setActiveTab('home');
    }
  };

  // Close drawer or More dropdown on Escape; close More dropdown on outside click
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (menuOpen) setMenuOpen(false);
        if (moreOpen) setMoreOpen(false);
      }
    };
    const handlePointerDown = (e) => {
      if (moreOpen && moreContainerRef.current && !moreContainerRef.current.contains(e.target)) {
        setMoreOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [menuOpen, moreOpen]);

  // Manage focus cleanly when opening/closing the navigation drawer
  useEffect(() => {
    if (menuOpen) {
      wasMenuOpenRef.current = true;
      const t = setTimeout(() => drawerCloseRef.current?.focus(), 40);
      return () => clearTimeout(t);
    } else if (wasMenuOpenRef.current) {
      wasMenuOpenRef.current = false;
      menuTriggerRef.current?.focus();
    }
  }, [menuOpen]);

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    setMoreOpen(false);
  };

  const drawerTabIndex = menuOpen ? 0 : -1;

  // Render Navigation Header + Unified Drawer (Always accessible across Home & inner tabs)
  return (
    <>
      {!isHome ? (
        <header className="navbar">
          <div className="navbar-top">
            <div className="navbar-left-cluster">
              <button
                type="button"
                className="navbar-back-btn font-serif-bn"
                onClick={handleNavBack}
                title={canGoBack
                  ? (language === 'bn' ? 'পূর্ববর্তী পাতায় ফিরে যান' : 'Go back to previous page')
                  : (language === 'bn' ? 'হোমে ফিরে যান' : 'Back to Home')}
                aria-label={canGoBack
                  ? (language === 'bn' ? 'পূর্ববর্তী পাতায় ফিরে যান' : 'Go back to previous page')
                  : (language === 'bn' ? 'হোমে ফিরে যান' : 'Back to Home')}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span className="navbar-back-label">
                  {canGoBack
                    ? (language === 'bn' ? 'পেছনে' : 'Back')
                    : (language === 'bn' ? 'হোম' : 'Home')}
                </span>
              </button>

              <button
                type="button"
                className="navbar-brand-wrapper"
                onClick={() => handleSelectTab('home')}
                aria-label={language === 'bn' ? 'অঙ্কুর হোমপেজে যান' : 'Go to Onkur homepage'}
              >
                <div className="onkur-nav-logo-box">
                  <img src={onkurLogo} alt="অঙ্কুর" className="onkur-nav-logo-img" />
                </div>
                <div className="brand-text-block">
                  <div className="brand-title-row">
                    <span className="logo-title font-serif-bn">অঙ্কুর</span>
                    <span className="logo-badge-en font-cinzel">ONKUR</span>
                  </div>
                  <p className="logo-subtitle">
                    {language === 'bn' ? 'সার্বভৌম কৃষি বুদ্ধিমত্তা প্ল্যাটফর্ম' : 'Sovereign Precision Agri-Estate'}
                  </p>
                </div>
              </button>
            </div>

            <div className="navbar-center-actions">
              <button
                type="button"
                className="navbar-location-btn"
                onClick={onOpenGpsModal}
                title={locationDisplay}
                aria-label={language === 'bn'
                  ? `মাঠের অবস্থান: ${locationDisplay}। পরিবর্তন করতে ক্লিক করুন`
                  : `Field location: ${locationDisplay}. Click to update`}
              >
                <MapPin size={14} className="text-emerald location-pin-icon" aria-hidden="true" />
                <span className="navbar-location-text">{locationDisplay}</span>
                <span className="location-edit-pill">
                  {gpsLocation ? (language === 'bn' ? 'পরিবর্তন' : 'Edit') : (language === 'bn' ? 'যুক্ত করুন' : 'Add')}
                </span>
              </button>
            </div>

            <div className="navbar-right-actions">
              <div
                className="lang-toggle-pill"
                role="group"
                aria-label={language === 'bn' ? 'ভাষা নির্বাচন করুন' : 'Select language'}
              >
                <button
                  type="button"
                  className={`lang-pill-btn ${language === 'bn' ? 'active' : ''}`}
                  onClick={() => setLanguage('bn')}
                  aria-pressed={language === 'bn'}
                >
                  বাং
                </button>
                <button
                  type="button"
                  className={`lang-pill-btn ${language === 'en' ? 'active' : ''}`}
                  onClick={() => setLanguage('en')}
                  aria-pressed={language === 'en'}
                >
                  EN
                </button>
              </div>

              {/* Menu Trigger Button in Non-Home View */}
              <button
                ref={menuTriggerRef}
                type="button"
                className="proto-menu-trigger-btn navbar-menu-btn"
                onClick={() => setMenuOpen(true)}
                aria-label={language === 'bn' ? 'ন্যাভিগেশন মেনু খুলুন' : 'Open Navigation Menu'}
                aria-expanded={menuOpen}
              >
                <div className="proto-burger-lines" aria-hidden="true">
                  <span className="line line-1"></span>
                  <span className="line line-2"></span>
                  <span className="line line-3"></span>
                </div>
                <span className="proto-menu-label font-serif-bn font-bold">
                  {language === 'bn' ? 'মেনু' : 'MENU'}
                </span>
              </button>
            </div>
          </div>

          <nav
            className="navbar-tabs animate-fade-in"
            aria-label={language === 'bn' ? 'মূল অ্যাপ্লিকেশন ন্যাভিগেশন' : 'Primary workspace navigation'}
          >
            {navItems.map((item, idx) => {
              const Icon = item.icon;
              const isActive = isItemActive(item.id);
              const tierClass = idx >= 4
                ? 'nav-tab-tier-overflow'
                : idx === 3
                  ? 'nav-tab-tier-tablet'
                  : 'nav-tab-tier-core';
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-tab-btn ${tierClass} ${isActive ? 'active' : ''}`}
                  onClick={() => handleSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{language === 'bn' ? item.labelBn : item.labelEn}</span>
                </button>
              );
            })}

            {/* Tablet & Mobile Accessible More Menu */}
            <div className="nav-more-wrap" ref={moreContainerRef}>
              <button
                type="button"
                className={`nav-tab-btn nav-more-trigger ${isTabletMoreActive ? 'active-tablet' : ''} ${isMoreActive ? 'active-mobile' : ''}`}
                onClick={() => setMoreOpen((prev) => !prev)}
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                aria-label={language === 'bn' ? 'অন্যান্য সেবা মেনু' : 'More services menu'}
              >
                <span>{language === 'bn' ? 'আরও সেবা' : 'More'}</span>
                <ChevronDown
                  size={15}
                  className={`nav-more-chevron ${moreOpen ? 'open' : ''}`}
                  aria-hidden="true"
                />
              </button>

              {moreOpen && (
                <div
                  className="nav-more-dropdown"
                  role="menu"
                  aria-label={language === 'bn' ? 'অতিরিক্ত ফিচার তালিকা' : 'Additional features'}
                >
                  {navItems.slice(3).map((item, idx) => {
                    const Icon = item.icon;
                    const isActive = isItemActive(item.id);
                    const onlyMobileClass = idx === 0 ? 'nav-more-mobile-only' : '';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        className={`nav-more-item ${onlyMobileClass} ${isActive ? 'active' : ''}`}
                        onClick={() => handleSelectTab(item.id)}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        <Icon size={15} aria-hidden="true" />
                        <span>{language === 'bn' ? item.labelBn : item.labelEn}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>
        </header>
      ) : (
        <header className="onkur-proto-navbar">
          {/* Top-Left Corner: Framed Monogram + ONKUR ESTATE 2026 */}
          <button
            type="button"
            className="proto-corner-left"
            onClick={() => setActiveTab('home')}
            title={language === 'bn' ? 'হোমে ফিরে যান' : 'Go to Home'}
            aria-label={language === 'bn' ? 'অঙ্কুর হোমপেজ' : 'Onkur Homepage'}
          >
            <div className="proto-logo-box">
              <img src={onkurLogo} alt="অঙ্কুর" className="proto-logo-img" />
            </div>
            <div className="proto-brand-col">
              <div className="proto-brand-title-row">
                <span className="proto-brand-title font-cinzel">ONKUR</span>
                <span className="proto-brand-bn font-serif-bn">অঙ্কুর</span>
              </div>
              <span className="proto-brand-meta font-mono">ESTATE • 2026</span>
            </div>
          </button>

          {/* Top-Right Corner: Location Pill + Language Toggle + Menu Pill */}
          <div className="proto-corner-right">
            {/* Pill 1: Location */}
            <button
              type="button"
              className="proto-pill-btn"
              onClick={onOpenGpsModal}
              title={locationDisplay}
              aria-label={language === 'bn' ? `মাঠের অবস্থান: ${locationDisplay}` : `Field location: ${locationDisplay}`}
            >
              <span className="proto-loc-text font-serif-bn">{locationDisplay}</span>
            </button>

            {/* Pill 2: Language */}
            <div className="proto-lang-pill font-mono" role="group" aria-label={language === 'bn' ? 'ভাষা' : 'Language'}>
              <button
                type="button"
                className={`proto-lang-opt ${language === 'bn' ? 'active' : ''}`}
                onClick={() => setLanguage('bn')}
                aria-pressed={language === 'bn'}
              >
                বাং
              </button>
              <span className="proto-lang-sep" aria-hidden="true">/</span>
              <button
                type="button"
                className={`proto-lang-opt ${language === 'en' ? 'active' : ''}`}
                onClick={() => setLanguage('en')}
                aria-pressed={language === 'en'}
              >
                EN
              </button>
            </div>

            {/* Pill 3: Corner Menu Trigger Button */}
            <button
              ref={menuTriggerRef}
              type="button"
              className="proto-menu-trigger-btn"
              onClick={() => setMenuOpen(true)}
              aria-label={language === 'bn' ? 'ন্যাভিগেশন মেনু খুলুন' : 'Open Navigation Menu'}
              aria-expanded={menuOpen}
            >
              <div className="proto-burger-lines" aria-hidden="true">
                <span className="line line-1"></span>
                <span className="line line-2"></span>
                <span className="line line-3"></span>
              </div>
              <span className="proto-menu-label font-serif-bn font-bold">
                {language === 'bn' ? 'মেনু' : 'MENU'}
              </span>
            </button>
          </div>
        </header>
      )}

      {/* Slide-In Corner Drawer Overlay & Luxury Sidebar */}
      {menuOpen && (
        <div
          className="proto-drawer-backdrop"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`proto-corner-drawer ${menuOpen ? 'open' : ''}`}
        role="dialog"
        aria-modal={menuOpen ? 'true' : undefined}
        aria-hidden={!menuOpen}
        aria-label={language === 'bn' ? 'ন্যাভিগেশন মেনু' : 'Navigation Menu'}
      >
        {/* Drawer Header */}
        <div className="drawer-header">
          <div className="drawer-brand-block">
            <div className="drawer-logo-chip">
              <img src={onkurLogo} alt="অঙ্কুর" className="drawer-logo-img" />
            </div>
            <div className="drawer-brand-text">
              <span className="drawer-brand-title font-cinzel">ONKUR ESTATE</span>
              <span className="drawer-brand-sub font-serif-bn">
                {language === 'bn' ? 'ন্যাভিগেশন মেনু' : 'Navigation Menu'}
              </span>
            </div>
          </div>
          <button
            ref={drawerCloseRef}
            type="button"
            className="drawer-close-btn"
            onClick={() => setMenuOpen(false)}
            aria-label={language === 'bn' ? 'মেনু বন্ধ করুন' : 'Close Menu'}
            tabIndex={drawerTabIndex}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Location Info Pill */}
        <button
          type="button"
          className="drawer-location-badge"
          onClick={() => { onOpenGpsModal(); setMenuOpen(false); }}
          title={locationDisplay}
          aria-label={language === 'bn'
            ? `মাঠের অবস্থান: ${locationDisplay}। পরিবর্তন করুন`
            : `Field location: ${locationDisplay}. Change location`}
          tabIndex={drawerTabIndex}
        >
          <div className="drawer-loc-inner">
            <span className="live-ping-dot" aria-hidden="true"></span>
            <span className="drawer-loc-label font-serif-bn text-xs text-slate-200">{locationDisplay}</span>
          </div>
          <span className="drawer-loc-action font-mono text-xs text-gold">
            {language === 'bn' ? 'পরিবর্তন' : 'GPS'}
          </span>
        </button>

        {/* Language Controls inside Drawer */}
        <div className="drawer-lang-row" role="group" aria-label={language === 'bn' ? 'ভাষা নির্বাচন' : 'Language Selection'}>
          <span className="drawer-lang-heading font-serif-bn">
            <Globe size={14} aria-hidden="true" />
            <span>{language === 'bn' ? 'ভাষা' : 'Language'}</span>
          </span>
          <div className="drawer-lang-pills">
            <button
              type="button"
              className={`drawer-lang-btn ${language === 'bn' ? 'active' : ''}`}
              onClick={() => setLanguage('bn')}
              aria-pressed={language === 'bn'}
              tabIndex={drawerTabIndex}
            >
              বাংলা
            </button>
            <button
              type="button"
              className={`drawer-lang-btn ${language === 'en' ? 'active' : ''}`}
              onClick={() => setLanguage('en')}
              aria-pressed={language === 'en'}
              tabIndex={drawerTabIndex}
            >
              English
            </button>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="drawer-nav-list" aria-label={language === 'bn' ? 'ড্রয়ার ন্যাভিগেশন' : 'Drawer navigation'}>
          {navItems.map((item, idx) => {
            const Icon = item.icon;
            const isActive = isItemActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                className={`drawer-nav-item ${isActive ? 'active' : ''}`}
                onClick={() => {
                  handleSelectTab(item.id);
                  setMenuOpen(false);
                }}
                aria-current={isActive ? 'page' : undefined}
                tabIndex={drawerTabIndex}
              >
                <div className="drawer-item-left">
                  <span className="drawer-item-idx font-mono">0{idx + 1}</span>
                  <div className="drawer-icon-wrap" aria-hidden="true">
                    <Icon size={17} />
                  </div>
                  <span className="drawer-item-label font-serif-bn">
                    {language === 'bn' ? item.labelBn : item.labelEn}
                  </span>
                </div>
                {isActive && <span className="drawer-active-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </nav>

        {/* Drawer Footer */}
        <div className="drawer-footer">
          <a
            href="tel:16123"
            className="drawer-helpline-box"
            tabIndex={drawerTabIndex}
            aria-label={language === 'bn' ? 'জরুরি কৃষক হেল্পলাইন ১৬১২৩' : 'Farmer Emergency Line 16123'}
          >
            <span className="drawer-helpline-label font-serif-bn text-xs text-muted-sub">
              <PhoneCall size={12} aria-hidden="true" />
              <span>{language === 'bn' ? 'জরুরি কৃষক হেল্পলাইন:' : 'Farmer Emergency Line:'}</span>
            </span>
            <strong className="font-mono text-gold text-sm tracking-wider">
              16123 ({language === 'bn' ? 'টোল-ফ্রি' : 'Toll-Free'})
            </strong>
          </a>
          <div className="drawer-copyright font-mono">
            <span>© 2026 ONKUR</span>
          </div>
        </div>
      </aside>
    </>
  );
}
