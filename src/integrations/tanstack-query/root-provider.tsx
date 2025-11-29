import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createIsomorphicFn } from '@tanstack/react-start';

let cachedQueryClient: QueryClient | undefined;
const createQueryClient = createIsomorphicFn()
  .server(() => new QueryClient())
  .client(() => {
    if (!cachedQueryClient) {
      cachedQueryClient = new QueryClient();
    }
    return cachedQueryClient;
  });

export function getContext() {
  const queryClient = createQueryClient();
  return {
    queryClient,
  };
}

export function Provider({
  children,
  queryClient,
}: {
  children: React.ReactNode;
  queryClient: QueryClient;
}) {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
