import { createContext, useContext, useState } from 'react';

const FiltersContext = createContext();

export const FiltersProvider = ({ children }) => {
  const [filters, setFilters] = useState({
    classification: null,
    sortBy: 'newest',
    
    // 2. ARAMA: Arama çubuğu için gerekli alan
    search: ''
  });

  // Filtre güncelleme fonksiyonu
  const updateFilters = (type, value) => {
    setFilters(prev => ({
      ...prev,
      [type]: value,
    }));
  };

  return (
    <FiltersContext.Provider value={{ filters, updateFilters }}>
      {children}
    </FiltersContext.Provider>
  );
};

// Sağlayıcı dışında da güvenle çağrılabilir; yoksa null döner
export const useOptionalFilters = () => useContext(FiltersContext) || null;

export const useFilters = () => {
  const context = useContext(FiltersContext);
  if (!context) {
    throw new Error("useFilters must be used within a FiltersProvider");
  }
  return context;
};
