"use client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Admin-speed: tables keep last data 20s so back-navigation feels
// instant; mutations invalidate their queries explicitly, and
// window-focus refetch storms are off.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
    },
  },
});

export const ReactQueryProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};
