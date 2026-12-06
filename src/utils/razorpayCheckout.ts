// Opens Razorpay Checkout (their hosted payment window) for an order the server created. The card, UPI or netbanking details are
// typed into Razorpay's window and never reach this app; we only get back the ids and the signature the server then verifies.

interface RazorpaySuccess { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }
interface RazorpayInstance { open: () => void; on: (event: string, cb: (r: { error?: { description?: string } }) => void) => void }
declare global {
  interface Window { Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance }
}

const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";

function loadScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`);
    const el = existing ?? document.createElement("script");
    el.addEventListener("load", () => resolve(true), { once: true });
    el.addEventListener("error", () => resolve(false), { once: true });
    if (!existing) { el.src = SCRIPT; el.async = true; document.body.appendChild(el); }
  });
}

export type CheckoutResult =
  | { status: "paid"; providerOrderId: string; providerPaymentId: string; signature: string }
  | { status: "cancelled" }
  | { status: "failed"; message: string };

export async function openRazorpayCheckout(opts: {
  keyId: string; orderId: string; amount: number; currency: string; name: string; description: string;
  prefill?: { name?: string; email?: string; contact?: string };
  /** the logo in the payment window; defaults to the EventQRapp mark served by this site */
  image?: string;
}): Promise<CheckoutResult> {
  if (!(await loadScript()) || !window.Razorpay) return { status: "failed", message: "The payment window could not be loaded. Check your connection and try again." };
  return new Promise((resolve) => {
    let settled = false;
    // Razorpay's window lets the person try again after a failed attempt, so a failure is only remembered here: the answer is given when
    // a later attempt succeeds, or when the window is closed (a failed attempt followed by a close is reported as the failure)
    let lastFailure: string | null = null;
    const done = (r: CheckoutResult) => { if (!settled) { settled = true; resolve(r); } };
    const rzp = new window.Razorpay!({
      key: opts.keyId,
      order_id: opts.orderId,
      amount: opts.amount,
      currency: opts.currency,
      name: opts.name,
      description: opts.description,
      // Razorpay fetches the logo itself, so it must be a public https address (a local address cannot be reached)
      image: opts.image ?? `${window.location.origin}/images/branding/eventqrapp-mark-256.png`,
      prefill: opts.prefill,
      theme: { color: "#1F65FF" },
      handler: (r: RazorpaySuccess) => done({ status: "paid", providerOrderId: r.razorpay_order_id, providerPaymentId: r.razorpay_payment_id, signature: r.razorpay_signature }),
      modal: { ondismiss: () => done(lastFailure ? { status: "failed", message: lastFailure } : { status: "cancelled" }) },
    });
    rzp.on("payment.failed", (r) => { lastFailure = r.error?.description || "The payment did not go through."; });
    rzp.open();
  });
}
