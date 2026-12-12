/** Test double for vite-plugin-pwa's virtual registration module. */

export const pwaRegisterState = {
  needRefresh: false,
  updateServiceWorkerCalls: [] as boolean[],
};

export function resetPwaRegisterState(): void {
  pwaRegisterState.needRefresh = false;
  pwaRegisterState.updateServiceWorkerCalls.length = 0;
}

export function useRegisterSW() {
  return {
    needRefresh: [
      pwaRegisterState.needRefresh,
      (value: boolean) => {
        pwaRegisterState.needRefresh = value;
      },
    ] as const,
    updateServiceWorker: async (reload?: boolean) => {
      pwaRegisterState.updateServiceWorkerCalls.push(Boolean(reload));
      pwaRegisterState.needRefresh = false;
    },
  };
}
