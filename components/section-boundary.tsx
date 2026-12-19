"use client";

import { Component, type ReactNode } from "react";

// A broken optional section (look suggestion, save-cart box, one
// product card, footer) must never crash the whole cart/favorites
// page. Renders the fallback (default: nothing) and logs name/digest.
export default class SectionBoundary extends Component<
  { children: ReactNode; fallback?: ReactNode; scope?: string },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error & { digest?: string }) {
    console.error(`[SECTION:${this.props.scope ?? "unknown"}]`, {
      name: error?.name ?? "Error",
      ...(error?.digest ? { digest: error.digest } : {}),
    });
  }

  render() {
    return this.state.failed
      ? this.props.fallback ?? null
      : this.props.children;
  }
}
