"use client";

import { createContext, useContext } from "react";

import { themeCopy, type StoreTheme, type ThemeCopy } from "@/lib/kids-theme";

// Kids-fixes phase: client components need the store theme for
// mother-first (feminine) copy, the kids search placeholder, the
// always-on «مقاس طفلي» fit tab, etc. The routes layout already reads
// store_theme on the server for data-theme; it hands the same value
// here. Default street = unchanged behavior anywhere the provider is
// absent (admin, auth).
const StoreThemeContext = createContext<StoreTheme>("street");

export function StoreThemeProvider({
  theme,
  children,
}: {
  theme: StoreTheme;
  children: React.ReactNode;
}) {
  return (
    <StoreThemeContext.Provider value={theme}>
      {children}
    </StoreThemeContext.Provider>
  );
}

export function useStoreTheme(): StoreTheme {
  return useContext(StoreThemeContext);
}

export function useThemeCopy(): ThemeCopy {
  return themeCopy(useContext(StoreThemeContext));
}
