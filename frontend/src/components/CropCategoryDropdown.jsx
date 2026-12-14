import { useState, useRef, useEffect } from 'react';
import { ChevronDown, Check, Layers, Search, X } from 'lucide-react';
import { CROP_CATEGORIES } from '../data/bangladeshCrops';

export default function CropCategoryDropdown({ language, selectedCategory, onSelectCategory }) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);

  // Close on click outside or Escape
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

  // Autofocus on open
  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      const t = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 60);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [isOpen]);

  const currentCategory = CROP_CATEGORIES.find((c) => c.id === selectedCategory);

  const filteredCategories = CROP_CATEGORIES.filter((c) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return c.nameBn.toLowerCase().includes(q) ||
      c.nameEn.toLowerCase().includes(q) ||
      c.sampleBn.toLowerCase().includes(q) ||
      c.sampleEn.toLowerCase().includes(q);
  });

  const handleSelect = (catId) => {
    onSelectCategory(catId);
    setIsOpen(false);
    setSearchQuery('');
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onSelectCategory(null);
  };

  return (
    <div className="crop-category-dropdown-container" ref={dropdownRef}>
      {/* Dropdown Trigger Box */}
      <div className="dropdown-trigger-shell">
        <button
          type="button"
          className={`category-dropdown-trigger ${isOpen ? 'open' : ''} ${selectedCategory ? 'has-value' : 'empty'} ${selectedCategory ? 'with-clear' : ''}`}
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
        >
          <div className="trigger-left">
            {currentCategory ? (
              <>
                <span className="selected-category-icon" aria-hidden="true">{currentCategory.icon}</span>
                <div className="selected-category-text">
                  <span className="category-main-name">
                    {language === 'bn' ? currentCategory.nameBn : currentCategory.nameEn}
                  </span>
                  <span className="category-sub-sample">
                    {language === 'bn' ? `অন্তর্ভুক্ত: ${currentCategory.sampleBn}` : `Includes: ${currentCategory.sampleEn}`}
                  </span>
                </div>
              </>
            ) : (
              <div className="trigger-placeholder">
                <Layers size={17} className="placeholder-icon" aria-hidden="true" />
                <span>
                  {language === 'bn'
                    ? 'ফসলের ধরন নির্বাচন করুন (শস্য, সবজি, ফল...)'
                    : 'Select crop category (Cereals, Vegetables, Fruits...)'}
                </span>
              </div>
            )}
          </div>

          <div className="trigger-right">
            <ChevronDown size={18} className={`trigger-chevron ${isOpen ? 'rotated' : ''}`} aria-hidden="true" />
          </div>
        </button>

        {selectedCategory && (
          <button
            type="button"
            className="trigger-clear-btn floating-clear-btn"
            onClick={handleClear}
            title={language === 'bn' ? 'ফসলের ধরন মুছে ফেলুন' : 'Clear crop category'}
            aria-label={language === 'bn' ? 'ফসলের ধরন মুছে ফেলুন' : 'Clear crop category'}
          >
            <X size={15} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Floating Dropdown Panel */}
      {isOpen && (
        <div
          className="category-dropdown-panel animate-fade-in"
          role="listbox"
          aria-label={language === 'bn' ? 'ফসলের ধরন তালিকা' : 'Crop categories'}
        >
          <div className="dropdown-search-wrapper">
            <Search size={16} className="dropdown-search-icon" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              className="dropdown-search-input"
              placeholder={language === 'bn' ? 'ফসলের ধরন খুঁজুন (শস্য, সবজি, ফল, মসলা)...' : 'Search category...'}
              aria-label={language === 'bn' ? 'ফসলের ধরন খুঁজুন' : 'Search crop category'}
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

          <div className="dropdown-count-strip">
            <span>
              {language === 'bn'
                ? 'তালিকা থেকে ফসলের ক্যাটাগরি নির্বাচন করুন:'
                : 'Select your crop category from the list:'}
            </span>
          </div>

          <div className="category-options-list">
            {filteredCategories.length === 0 ? (
              <div className="dropdown-empty-state">
                <p>
                  {language === 'bn'
                    ? `"${searchQuery}" নামে কোনো ক্যাটাগরি পাওয়া যায়নি।`
                    : `No category found matching "${searchQuery}".`}
                </p>
              </div>
            ) : (
              filteredCategories.map((cat) => {
                const isSelected = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`category-option-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => handleSelect(cat.id)}
                  >
                    <span className="cat-item-icon" aria-hidden="true">{cat.icon}</span>
                    <div className="cat-item-info">
                      <div className="cat-item-title-row">
                        <strong className="cat-item-title">{language === 'bn' ? cat.nameBn : cat.nameEn}</strong>
                        <span className="cat-item-subtitle-en">({language === 'bn' ? cat.nameEn : cat.nameBn})</span>
                      </div>
                      <span className="cat-item-sample">
                        {language === 'bn' ? cat.sampleBn : cat.sampleEn}
                      </span>
                    </div>
                    {isSelected && (
                      <span className="cat-item-check" aria-hidden="true">
                        <Check size={16} />
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
