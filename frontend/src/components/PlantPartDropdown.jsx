import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Layers, Search, X } from 'lucide-react';

const PLANT_PARTS = [
  { id: 'leaf', nameBn: 'পাতা (Leaf / Foliage)', nameEn: 'Leaf / Foliage', icon: '🍃' },
  { id: 'fruit', nameBn: 'ফল ও কন্দ (Fruit / Tuber)', nameEn: 'Fruit / Tuber', icon: '🍎' },
  { id: 'stem', nameBn: 'গাছের কাণ্ড ও ডাল (Stem & Trunk)', nameEn: 'Stem & Trunk', icon: '🪵' },
  { id: 'root', nameBn: 'গোড়া ও মূল (Root & Collar)', nameEn: 'Root & Collar', icon: '🌱' },
  { id: 'auto', nameBn: 'স্বয়ংক্রিয় শনাক্তকরণ (Auto-Detect)', nameEn: 'Auto-Detect', icon: '🔍' }
];

export default function PlantPartDropdown({ language, selectedPart, onSelectPart }) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      const t = setTimeout(() => searchInputRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [isOpen]);

  const currentPart = PLANT_PARTS.find((p) => p.id === selectedPart);

  const filteredParts = PLANT_PARTS.filter((p) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return p.nameBn.toLowerCase().includes(q) ||
      p.nameEn.toLowerCase().includes(q);
  });

  const handleSelect = (partId) => {
    onSelectPart(partId);
    setIsOpen(false);
    setSearchQuery('');
  };

  return (
    <div className="plant-part-dropdown-container" ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        type="button"
        className={`part-dropdown-trigger ${isOpen ? 'open' : ''} ${selectedPart ? 'has-value' : 'empty'}`}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        <div className="trigger-left">
          {currentPart ? (
            <>
              <span className="part-trigger-icon" aria-hidden="true">{currentPart.icon}</span>
              <div className="part-trigger-labels">
                <span className="part-main-name">
                  {language === 'bn' ? currentPart.nameBn : currentPart.nameEn}
                </span>
              </div>
            </>
          ) : (
            <div className="trigger-placeholder">
              <Layers size={17} className="placeholder-icon" aria-hidden="true" />
              <span>
                {language === 'bn'
                  ? 'আক্রান্ত উদ্ভিদাংশ বেছে নিন (পাতা, ফল, কাণ্ড বা গোড়া)'
                  : 'Select infected plant part (Leaf, Fruit, Stem, or Root)'}
              </span>
            </div>
          )}
        </div>

        <div className="trigger-right">
          <ChevronDown size={18} className={`trigger-chevron ${isOpen ? 'rotated' : ''}`} aria-hidden="true" />
        </div>
      </button>

      {/* Floating Dropdown Menu */}
      {isOpen && (
        <div
          className="part-dropdown-panel animate-fade-in"
          role="listbox"
          aria-label={language === 'bn' ? 'আক্রান্ত উদ্ভিদাংশ তালিকা' : 'Plant parts'}
        >
          <div className="dropdown-search-wrapper">
            <Search size={16} className="dropdown-search-icon" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              className="dropdown-search-input"
              placeholder={language === 'bn' ? 'অংশ খুঁজুন (পাতা, ফল, কাণ্ড, গোড়া)...' : 'Search part (Leaf, Fruit, Stem, Root)...'}
              aria-label={language === 'bn' ? 'উদ্ভিদাংশ খুঁজুন' : 'Search plant part'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setSearchQuery('')}
                aria-label={language === 'bn' ? 'অনুসন্ধান মুছুন' : 'Clear search'}
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="part-options-list">
            {filteredParts.length > 0 ? (
              filteredParts.map((part) => {
                const isSelected = selectedPart === part.id;
                return (
                  <button
                    key={part.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`part-option-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => handleSelect(part.id)}
                  >
                    <span className="part-item-icon" aria-hidden="true">{part.icon}</span>
                    <div className="part-item-info">
                      <strong className="part-item-title">{language === 'bn' ? part.nameBn : part.nameEn}</strong>
                    </div>
                    {isSelected && (
                      <span className="part-item-check" aria-hidden="true">
                        <Check size={16} />
                      </span>
                    )}
                  </button>
                );
              })
            ) : (
              <div className="dropdown-empty-state">
                <span>{language === 'bn' ? 'কোনো উদ্ভিদাংশ খুঁজে পাওয়া যায়নি' : 'No plant parts found'}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

