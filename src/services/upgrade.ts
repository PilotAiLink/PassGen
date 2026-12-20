// Single Premium plan, sold through Polar checkout.
export const UPGRADE_CHECKOUT_URL = 'https://buy.polar.sh/polar_cl_Mx8gK1hRBp7XjCNUW73gpIGOreTLVOn5qDGl92ZuTEh'
/** Wrapped in direction marks so it also reads "$40" inside Arabic text. */
export const UPGRADE_PRICE_LABEL = '\u2066$40\u2069'
/** Polar customer portal: buyers sign in with their purchase email to see their license key. */
export const CUSTOMER_PORTAL_URL = 'https://polar.sh/pilot-link/portal'

async function openInBrowser(url: string): Promise<void> {
  const api = (window as any).nativeBridgeAPI
  if (api?.openExternal) {
    await api.openExternal(url)
  } else {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}

/** Opens the Polar checkout page in the user's default browser. */
export const openUpgradeCheckout = (): Promise<void> => openInBrowser(UPGRADE_CHECKOUT_URL)

/** Opens the page where a buyer can find a license key again. */
export const openCustomerPortal = (): Promise<void> => openInBrowser(CUSTOMER_PORTAL_URL)
