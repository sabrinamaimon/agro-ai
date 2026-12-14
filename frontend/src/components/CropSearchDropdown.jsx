import { useState, useMemo, useRef, useEffect } from 'react';
import { Search, X, Check, ChevronDown, Sprout } from 'lucide-react';
import { BANGLADESH_CROPS, CROP_CATEGORIES } from '../data/bangladeshCrops';

export default function CropSearchDropdown({ language, selectedCategory, selectedCrop, onSelectCrop }) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);

  // Close dropdown on click outside or Escape key
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Autofocus search input when dropdown opens
  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      const t = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 60);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [isOpen]);

  const currentCategoryObj = useMemo(() => {
    return CROP_CATEGORIES.find((c) => c.id === selectedCategory);
  }, [selectedCategory]);

  // Resolve selectedCrop (supports canonical crop id OR formatted label)
  const currentCropObj = useMemo(() => {
    if (!selectedCrop) return null;
    const norm = selectedCrop.toLowerCase().trim();
    return BANGLADESH_CROPS.find((c) => {
      const formatted = `${c.nameEn} (${c.nameBn})`;
      return c.id === norm ||
        formatted === selectedCrop ||
        c.nameBn === selectedCrop.trim() ||
        c.nameEn.toLowerCase() === norm;
    }) || null;
  }, [selectedCrop]);

  // Allow searching ALL crops when no category is chosen, or strictly scoped to chosen category
  const availableCrops = useMemo(() => {
    if (!selectedCategory) return BANGLADESH_CROPS;
    return BANGLADESH_CROPS.filter((crop) => crop.category === selectedCategory);
  }, [selectedCategory]);

  const filteredCrops = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return availableCrops;
    return availableCrops.filter((crop) => {
      return crop.nameBn.includes(query) ||
        crop.nameEn.toLowerCase().includes(query) ||
        crop.id.includes(query) ||
        crop.commonDiseases.some((d) => d.toLowerCase().includes(query));
    });
  }, [searchQuery, availableCrops]);

  const handleSelect = (crop) => {
    const formatted = `${crop.nameEn} (${crop.nameBn})`;
    onSelectCrop(formatted, crop);
    setIsOpen(false);
    setSearchQuery('');
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onSelectCrop(null, null);
  };

  return (
    <div className="crop-search-dropdown-container" ref={dropdownRef}>
      {/* Dropdown Trigger Box */}
      <div className="dropdown-trigger-shell">
        <button
          type="button"
          className={`crop-dropdown-trigger ${isOpen ? 'open' : ''} ${currentCropObj ? 'has-value' : 'empty'} ${currentCropObj ? 'with-clear' : ''}`}
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
        >
          <div className="trigger-left">
            {currentCropObj ? (
              <>
                <span className="selected-crop-icon" aria-hidden="true">{currentCropObj.icon}</span>
                <div className="selected-crop-text">
                  <span className="crop-main-name">
                    {language === 'bn' ? currentCropObj.nameBn : currentCropObj.nameEn}
                  </span>
                  <span className="crop-sub-name">
                    ({language === 'bn' ? currentCropObj.nameEn : currentCropObj.nameBn})
                  </span>
                </div>
              </>
            ) : (
              <div className="trigger-placeholder">
                <Sprout size={17} className="placeholder-icon" aria-hidden="true" />
                <span>
                  {selectedCategory
                    ? (language === 'bn'
                      ? `${currentCategoryObj?.nameBn || ''} থেকে ফসল নির্বাচন করুন`
                      : `Select crop from ${currentCategoryObj?.nameEn || 'category'}`)
                    : (language === 'bn'
                      ? 'সব ফসল থেকে খুঁজুন বা নির্বাচন করুন (ঐচ্ছিক)'
                      : 'Search or pick any crop (optional)')}
                </span>
              </div>
            )}
          </div>

          <div className="trigger-right">
            <ChevronDown size={18} className={`trigger-chevron ${isOpen ? 'rotated' : ''}`} aria-hidden="true" />
          </div>
        </button>

        {currentCropObj && (
          <button
            type="button"
            className="trigger-clear-btn floating-clear-btn"
            onClick={handleClear}
            title={language === 'bn' ? 'নির্বাচিত ফসল মুছুন' : 'Clear selected crop'}
            aria-label={language === 'bn' ? 'নির্বাচিত ফসল মুছুন' : 'Clear selected crop'}
          >
            <X size={15} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Floating Search & Selection Menu */}
      {isOpen && (
        <div
          className="crop-dropdown-panel animate-fade-in"
          role="listbox"
          aria-label={language === 'bn' ? 'ফসলের তালিকা' : 'Crop list'}
        >
          <div className="dropdown-search-wrapper">
            <Search size={16} className="dropdown-search-icon" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              className="dropdown-search-input"
              placeholder={selectedCategory
                ? (language === 'bn' ? `খুঁজুন (${currentCategoryObj?.nameBn || ''})...` : `Search in ${currentCategoryObj?.nameEn || 'crops'}...`)
                : (language === 'bn' ? 'যেকোনো ফসলের নাম লিখুন (যেমন: ধান, আলু, আম)...' : 'Type crop name (Rice, Potato, Mango)...')}
              aria-label={language === 'bn' ? 'ফসল খুঁজুন' : 'Search crops'}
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
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="dropdown-category-scope-strip">
            <span className="scope-tag">
              {selectedCategory
                ? `${currentCategoryObj?.icon || ''} ${language === 'bn' ? currentCategoryObj?.nameBn : currentCategoryObj?.nameEn}`
                : (language === 'bn' ? 'সব ক্যাটাগরির ফসল' : 'All Crop Categories')}
            </span>
            <span className="scope-count">
              {language === 'bn'
                ? `${filteredCrops.length} টি ফসল`
                : `${filteredCrops.length} crops`}
            </span>
          </div>

          <div className="dropdown-crops-list">
            {filteredCrops.length === 0 ? (
              <div className="dropdown-empty-state">
                <p>
                  {language === 'bn'
                    ? `"${searchQuery}" নামে কোনো ফসল পাওয়া যায়নি।`
                    : `No crops found matching "${searchQuery}".`}
                </p>
              </div>
            ) : (
              filteredCrops.map((crop) => {
                const isSelected = Boolean(currentCropObj && currentCropObj.id === crop.id);
                return (
                  <button
                    key={crop.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`dropdown-crop-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => handleSelect(crop)}
                  >
                    <span className="crop-item-icon" aria-hidden="true">{crop.icon}</span>
                    <div className="crop-item-labels">
                      <strong className="crop-item-bn">{language === 'bn' ? crop.nameBn : crop.nameEn}</strong>
                      <span className="crop-item-en">{language === 'bn' ? crop.nameEn : crop.nameBn}</span>
                    </div>
                    {isSelected && (
                      <span className="crop-item-check" aria-hidden="true">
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
