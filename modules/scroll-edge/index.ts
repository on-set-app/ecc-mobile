import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ComponentType, ReactNode } from 'react';
import type { ViewProps } from 'react-native';

// JS side of the local `OnSetScrollEdge` module (iOS only; see
// ios/ScrollEdgeModule.swift): a view that holds controls floating over the
// bottom of a page and asks the page's scroll view to draw its bottom scroll
// edge effect behind them (iOS 26+). Optional on purpose: Android, web and
// binaries built before this module get null, and the floating controls
// draw their own soft fade instead (FloatingActionBar).

const NATIVE_MODULE_NAME = 'OnSetScrollEdge';

export interface ScrollEdgeElementsViewProps extends ViewProps {
  children: ReactNode;
}

function loadView(): ComponentType<ScrollEdgeElementsViewProps> | null {
  if (requireOptionalNativeModule(NATIVE_MODULE_NAME) === null) return null;
  try {
    return requireNativeView<ScrollEdgeElementsViewProps>(NATIVE_MODULE_NAME);
  } catch {
    return null;
  }
}

/** The native view, or null where this binary does not ship it. */
export const NativeScrollEdgeElementsView = loadView();
